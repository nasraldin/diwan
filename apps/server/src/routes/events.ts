import {
  type EventPage,
  EventStreamFrame,
  StreamCloseCode,
  eventStream,
  listEvents,
} from "@diwan/contracts";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import type { WebSocket } from "ws";

import type { RequestAuth } from "../auth/hook.js";
import type { SessionService } from "../auth/sessions.js";
import type { StreamRegistry } from "../auth/streams.js";
import type { EventLog } from "../events/log.js";
import type { EventNotifier } from "../events/notifier.js";
import { sendError } from "../http/errors.js";
import { registerRoute } from "../http/route.js";

/** Events read from the log per query while a stream catches up. */
const STREAM_PAGE = 500;
/**
 * A client that misses one ping interval is dropped (it reconnects with its cursor). Each
 * ping also rechecks the stream's session.
 */
const PING_INTERVAL_MS = 30_000;

/** WebSocket close code (RFC 6455 §7.4). Shutdown closes with 1001 in app.ts. */
const CLOSE_INTERNAL_ERROR = 1011;

export interface EventRouteOptions {
  eventLog: EventLog;
  notifier: EventNotifier;
  /** Aborted when the server shuts down; every stream stops reading with it. */
  shutdown: AbortSignal;
  sessions: SessionService;
  /** Where open streams are registered, so ending a session closes them. */
  streams: StreamRegistry;
  /** How often streams are pinged and their session rechecked; 30 s by default. */
  pingIntervalMs?: number;
}

export function registerEventRoutes(app: FastifyInstance, options: EventRouteOptions): void {
  // Polling the log (iOS in the background) must not hold off the idle lock.
  registerRoute(
    app,
    listEvents,
    async ({ query }) => {
      const page = await options.eventLog.list(query.after, query.limit);
      if (page.events.length === 0 && (await isAhead(options.eventLog, query.after))) {
        return { status: 409, body: { code: "cursor_ahead", issues: [] } };
      }
      return { status: 200, body: page };
    },
    { activity: false },
  );

  app.get(
    eventStream.path,
    {
      websocket: true,
      schema: { querystring: eventStream.query },
      // The auth hook runs before the upgrade: no valid, unlocked session, no stream. An open
      // stream does not count as activity.
      config: { auth: "owner", activity: false },
      // Runs before the upgrade, so the client gets an HTTP answer it can act on.
      preHandler: async (request, reply) => {
        const { after } = request.query as { after: number };
        if (await isAhead(options.eventLog, after)) {
          return sendError(reply, 409, "cursor_ahead");
        }
        return undefined;
      },
    },
    (socket, request) => {
      const { after } = request.query as { after: number };
      const auth = request.auth;
      if (auth === undefined) {
        // Unreachable: the hook refuses the upgrade first.
        socket.close(StreamCloseCode.sessionEnded, "session ended");
        return;
      }
      void stream(socket, after, auth, options, request.log);
    },
  );
}

/**
 * True when a client's cursor is past the last event, which happens only when the log was
 * restored or reset. Following it would wait forever for seqs the log already reused or lost.
 */
async function isAhead(eventLog: EventLog, after: number): Promise<boolean> {
  return after > 0 && after > (await eventLog.head());
}

/** Reads `aborted` afresh; it changes while this function awaits. */
const isAborted = (signal: AbortSignal): boolean => signal.aborted;

/** Sends one frame and resolves once the socket has taken it, so a slow client slows its own reads. */
function send(socket: WebSocket, frame: EventStreamFrame): Promise<void> {
  const data = JSON.stringify(EventStreamFrame.parse(frame));
  return new Promise((resolve, reject) => {
    socket.send(data, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

/** A subscriber pulls a bounded page when ready, sleeping only after it reaches the log head. */
function followEventPages(
  eventLog: EventLog,
  notifier: EventNotifier,
  after: number,
  signal: AbortSignal,
): AsyncIterable<EventPage> {
  return {
    [Symbol.asyncIterator](): AsyncIterator<EventPage> {
      let cursor = after;
      let waitForVersion: number | undefined;
      return {
        async next() {
          if (waitForVersion !== undefined) {
            await notifier.waitForChange(waitForVersion, signal);
          }
          if (signal.aborted) return { done: true, value: undefined };
          // Read the version before querying so an append during delivery cannot go unnoticed.
          const version = notifier.version;
          const page = await eventLog.list(cursor, STREAM_PAGE);
          if (isAborted(signal)) return { done: true, value: undefined };
          cursor = page.lastSeq;
          waitForVersion = page.hasMore ? undefined : version;
          return { done: false, value: page };
        },
      };
    },
  };
}

async function* eventFrames(
  pages: AsyncIterable<EventPage>,
  signal: AbortSignal,
): AsyncGenerator<EventStreamFrame> {
  let caughtUp = false;
  for await (const page of pages) {
    for (const event of page.events) {
      if (isAborted(signal)) return;
      yield { kind: "event", event };
    }
    if (!page.hasMore && !caughtUp && !isAborted(signal)) {
      caughtUp = true;
      yield { kind: "caught_up", lastSeq: page.lastSeq };
    }
  }
}

/**
 * Replays the log after `after`, says `caught_up`, then follows it live. The stream pulls
 * from the log at its own pace: nothing is buffered per client, and events are never skipped
 * or reordered, because each read starts from the last seq this client was sent.
 */
async function stream(
  socket: WebSocket,
  after: number,
  auth: RequestAuth,
  { eventLog, notifier, shutdown, sessions, streams, pingIntervalMs }: EventRouteOptions,
  log: FastifyBaseLogger,
): Promise<void> {
  const closed = new AbortController();
  const signal = AbortSignal.any([closed.signal, shutdown]);
  const sessionId = auth.session.id;
  streams.add(sessionId, socket, auth.deviceId);
  socket.on("close", () => {
    streams.remove(socket);
    closed.abort();
  });
  // Revoke and sign-out close registered streams at once; expiry and the idle lock are found
  // here, on open (a revoke may have landed since the hook ran) and at every ping.
  const recheck = () => {
    sessions.state(sessionId).then(
      (state) => {
        if (socket.readyState !== socket.OPEN) return;
        if (state === "ended") socket.close(StreamCloseCode.sessionEnded, "session ended");
        else if (state === "locked") socket.close(StreamCloseCode.sessionLocked, "session locked");
      },
      (error: unknown) => {
        log.debug({ err: error }, "event stream could not recheck its session");
      },
    );
  };
  recheck();
  socket.on("error", (error) => {
    log.debug({ err: error }, "event stream socket error");
  });

  let alive = true;
  socket.on("pong", () => {
    alive = true;
  });
  const ping = setInterval(() => {
    if (!alive) {
      socket.terminate();
      return;
    }
    alive = false;
    socket.ping();
    recheck();
  }, pingIntervalMs ?? PING_INTERVAL_MS);
  ping.unref();

  let cursor = after;
  try {
    const pages = followEventPages(eventLog, notifier, after, signal);
    for await (const frame of eventFrames(pages, signal)) {
      await send(socket, frame);
      if (frame.kind === "event") cursor = frame.event.seq;
    }
  } catch (error) {
    // A client that left mid-send is not a failure; it reconnects with its cursor.
    if (!signal.aborted && socket.readyState === socket.OPEN) {
      log.warn({ err: error, cursor }, "event stream stopped; the client resumes from its cursor");
      socket.close(CLOSE_INTERNAL_ERROR, "stream interrupted");
    }
  } finally {
    clearInterval(ping);
  }
}
