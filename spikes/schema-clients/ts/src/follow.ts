// The TypeScript client of the event stream, the same in a browser and in Electron's main
// process: it reads from a sequence number, reconnects after any failure from the last
// sequence number it received, and treats a stream silent for longer than the watchdog as dead.
import { Code, ConnectError, createClient, type Transport } from "@connectrpc/connect";

import { EventService, type Event } from "./gen/spike/events/v1/events_pb.ts";

export interface Stats {
  connections: number;
  caughtUps: number;
  heartbeats: number;
  silences: number;
  /** The longest time between two events, outages and quiet periods included. */
  maxGapMs: number;
}

export interface FollowOptions {
  after: bigint;
  watchdogMs: number;
  backoffMs: number;
  /** Called for each event in order; returning false stops following. */
  onEvent: (event: Event) => boolean;
  signal?: AbortSignal;
}

type EventClient = ReturnType<typeof createClient<typeof EventService>>;

class SequenceError extends Error {}

interface Session {
  after: bigint;
  lastEvent: number;
  stats: Stats;
}

function receiveEvent(session: Session, event: Event, onEvent: FollowOptions["onEvent"]): boolean {
  if (event.sequence !== session.after + 1n) {
    throw new SequenceError(
      `received sequence ${String(event.sequence)} after ${String(session.after)}`,
    );
  }
  session.after = event.sequence;
  const now = Date.now();
  if (session.lastEvent > 0) {
    session.stats.maxGapMs = Math.max(session.stats.maxGapMs, now - session.lastEvent);
  }
  session.lastEvent = now;
  return onEvent(event);
}

async function streamAttempt(
  client: EventClient,
  session: Session,
  options: FollowOptions,
): Promise<boolean> {
  session.stats.connections++;
  const attempt = new AbortController();
  const stop = () => attempt.abort();
  options.signal?.addEventListener("abort", stop, { once: true });
  const onSilence = () => {
    session.stats.silences++;
    attempt.abort();
  };
  let watchdog = setTimeout(onSilence, options.watchdogMs);
  try {
    for await (const { item } of client.streamEvents(
      { afterSequence: session.after },
      { signal: attempt.signal },
    )) {
      clearTimeout(watchdog);
      watchdog = setTimeout(onSilence, options.watchdogMs);
      switch (item.case) {
        case "event":
          if (!receiveEvent(session, item.value, options.onEvent)) return true;
          break;
        case "caughtUp":
          session.stats.caughtUps++;
          break;
        case "heartbeat":
          session.stats.heartbeats++;
          break;
      }
    }
  } catch (error) {
    if (error instanceof SequenceError || ConnectError.from(error).code === Code.OutOfRange) {
      throw error;
    }
  } finally {
    clearTimeout(watchdog);
    options.signal?.removeEventListener("abort", stop);
  }
  return false;
}

/** Follows the stream until onEvent returns false; resolves with what happened on the way. */
export function follow(transport: Transport, options: FollowOptions): Promise<Stats> {
  const client = createClient(EventService, transport);
  const stats: Stats = { connections: 0, caughtUps: 0, heartbeats: 0, silences: 0, maxGapMs: 0 };
  const session = { after: options.after, lastEvent: 0, stats };
  if (options.signal?.aborted) return Promise.reject(new Error("aborted"));
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wait = options.backoffMs;
    const stop = () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    };
    const connect = () => {
      const before = session.after;
      void streamAttempt(client, session, options).then(
        (done) => {
          if (options.signal?.aborted) return;
          if (done) {
            options.signal?.removeEventListener("abort", stop);
            resolve(stats);
            return;
          }
          if (session.after > before) wait = options.backoffMs;
          timer = setTimeout(connect, wait);
          wait = Math.min(wait * 2, 2000);
        },
        (error: unknown) => {
          options.signal?.removeEventListener("abort", stop);
          reject(error);
        },
      );
    };
    options.signal?.addEventListener("abort", stop, { once: true });
    connect();
  });
}

/** What every client sends to the harness's /results endpoint. */
export interface Result {
  client: string;
  sequences: number[];
  stats: Stats;
  userAgent: string;
  error?: string;
}
