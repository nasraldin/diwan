import { type KeyObject, randomInt } from "node:crypto";

import {
  RUN_EVENT_BATCH_BYTES,
  RUN_EVENT_BATCH_MAX,
  RunnerCloseCode,
  type RunEvent,
  type RunnerCommandError,
  RunnerMessage,
  ServerMessage,
  runnerChannel,
} from "@diwan/contracts";
import type { Logger } from "pino";
import { WebSocket } from "ws";

import { signChallenge } from "./identity.js";
import { redactingLogger } from "./redact.js";
import type { Outbox } from "./outbox.js";

/** What the connection asks the rest of the runner for. */
export interface ConnectionHandlers {
  /** The `hello` sent first on every connection. */
  hello(): Promise<Extract<RunnerMessage, { kind: "hello" }>>;
  /** Run IDs going on this machine, for heartbeats. */
  activeRuns(): string[];
  /** Carries out a server command; null when done. */
  command(
    message: Extract<ServerMessage, { commandId: string }>,
  ): Promise<RunnerCommandError | null>;
  /** A fresh scan, for `scan.request`. */
  scan(): Promise<Extract<RunnerMessage, { kind: "scan" }>>;
  /** The server will never take this run's events: stop it before its outbox is dropped. */
  refused(runId: string): Promise<void>;
}

export interface RunnerConnectionOptions {
  serverUrl: string;
  runnerId: string;
  privateKey: KeyObject;
  outbox: Outbox;
  handlers: ConnectionHandlers;
  logger: Logger;
  /**
   * Applied to every string in every message sent to the server: the single place that keeps
   * secret values (provider keys) from leaving the machine in any error or result text.
   */
  redact?: (text: string) => string;
  /** First reconnect delay; doubles up to {@link maxBackoffMs}, with jitter. */
  minBackoffMs?: number;
  maxBackoffMs?: number;
}

/** Every string inside a message, passed through `redact`. */
function redactAll<T>(value: T, redact: (text: string) => string): T {
  if (typeof value === "string") return redact(value) as T;
  if (Array.isArray(value)) return value.map((item: unknown) => redactAll(item, redact)) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redactAll(item, redact)]),
    ) as T;
  }
  return value;
}

/** As many events as fit {@link RUN_EVENT_BATCH_BYTES}, at least one. */
function batch(events: RunEvent[]): RunEvent[] {
  let bytes = 0;
  const taken: RunEvent[] = [];
  for (const event of events) {
    const size = Buffer.byteLength(JSON.stringify(event), "utf8");
    if (taken.length > 0 && bytes + size > RUN_EVENT_BATCH_BYTES) break;
    taken.push(event);
    bytes += size;
  }
  return taken;
}

export type ConnectionState = "connecting" | "online" | "offline" | "stopped";

/**
 * The runner's side of the runner channel: signs the server's challenge, sends hello and heartbeats,
 * answers commands, and sends the outbox in seq order, one batch per run in flight, dropping
 * events once the server acks them. It reconnects with backoff after any failure and replays
 * whatever was not acked, so no event is lost to a dropped connection, a server restart or a
 * runner restart (the outbox is on disk).
 */
export class RunnerConnection {
  private readonly options: Required<RunnerConnectionOptions>;
  private socket: WebSocket | undefined;
  private stopped = false;
  private attempt = 0;
  private heartbeat: NodeJS.Timeout | undefined;
  private watchdog: NodeJS.Timeout | undefined;
  private retry: NodeJS.Timeout | undefined;
  private lastHeard = 0;
  private heartbeatMs = 15_000;
  private ready = false;
  /** Runs with a batch on the wire, waiting for its ack. */
  private readonly inFlight = new Set<string>();
  private queue: Promise<void> = Promise.resolve();
  state: ConnectionState = "offline";
  /** Called whenever {@link state} changes. */
  onState: (state: ConnectionState) => void = () => undefined;

  constructor(options: RunnerConnectionOptions) {
    const redact = options.redact ?? ((text: string) => text);
    this.options = {
      minBackoffMs: 500,
      maxBackoffMs: 30_000,
      ...options,
      redact,
      // Its log is scrubbed like its messages, so a failed command's error cannot leak (R11).
      logger: redactingLogger(options.logger, redact),
    };
    options.outbox.onDurable = () => {
      this.flush();
    };
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.clearTimers();
    if (this.retry !== undefined) clearTimeout(this.retry);
    const socket = this.socket;
    this.setState("stopped");
    if (socket !== undefined && socket.readyState !== WebSocket.CLOSED) {
      await new Promise<void>((resolve) => {
        socket.once("close", () => {
          resolve();
        });
        socket.close(1000, "runner stopping");
        setTimeout(() => {
          socket.terminate();
          resolve();
        }, 2_000).unref();
      });
    }
    // A queued acknowledgement can still remove an outbox after the socket closes.
    await this.queue;
  }

  private setState(state: ConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.onState(state);
  }

  private connect(): void {
    if (this.stopped) return;
    const { serverUrl, logger } = this.options;
    this.setState("connecting");
    const url = `${serverUrl.replace(/^http/, "ws").replace(/\/$/, "")}${runnerChannel.path}`;
    const socket = new WebSocket(url, { handshakeTimeout: 10_000 });
    this.socket = socket;
    this.ready = false;
    // One queue per socket: nothing left over from an earlier socket delays this one.
    this.queue = Promise.resolve();
    this.inFlight.clear();

    socket.on("unexpected-response", (_request, response) => {
      logger.warn({ status: response.statusCode }, "the server refused the runner connection");
      response.resume();
      socket.terminate();
    });
    socket.on("open", () => {
      this.lastHeard = Date.now();
      logger.info("connected to the Diwan server");
    });
    socket.on("message", (data: Buffer, isBinary: boolean) => {
      this.lastHeard = Date.now();
      this.queue = this.queue
        .then(() => this.handle(socket, data, isBinary))
        .catch((error: unknown) => {
          logger.error({ err: error }, "could not handle a server message");
          socket.terminate();
        });
    });
    socket.on("error", (error) => {
      logger.debug({ err: error }, "runner channel error");
    });
    socket.on("close", (code, reason) => {
      if (this.socket !== socket) return;
      this.clearTimers();
      this.ready = false;
      this.inFlight.clear();
      if (this.stopped) return;
      this.setState("offline");
      if (code === RunnerCloseCode.unauthorized) {
        logger.error(
          { reason: reason.toString() },
          "the server did not accept this machine: it may be revoked (enroll it again if this persists)",
        );
      } else if (code !== 1006) {
        logger.warn({ code, reason: reason.toString() }, "runner channel closed");
      }
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const { minBackoffMs, maxBackoffMs } = this.options;
    const base = Math.min(maxBackoffMs, minBackoffMs * 2 ** this.attempt);
    const delay = base / 2 + (randomInt(0, 1000) / 1000) * (base / 2);
    this.attempt += 1;
    this.retry = setTimeout(() => {
      this.connect();
    }, delay);
    this.retry.unref();
  }

  private clearTimers(): void {
    if (this.heartbeat !== undefined) clearInterval(this.heartbeat);
    if (this.watchdog !== undefined) clearInterval(this.watchdog);
    this.heartbeat = undefined;
    this.watchdog = undefined;
  }

  private send(socket: WebSocket, message: RunnerMessage): void {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(RunnerMessage.parse(redactAll(message, this.options.redact))));
  }

  private async handle(socket: WebSocket, data: Buffer, isBinary: boolean): Promise<void> {
    if (isBinary) throw new Error("binary frame from server");
    const message = ServerMessage.parse(JSON.parse(data.toString("utf8")));
    const { handlers, outbox, logger } = this.options;
    switch (message.kind) {
      case "challenge":
        // Only this socket's nonce is signed: no timestamp, nothing reusable elsewhere.
        this.send(socket, {
          kind: "auth",
          runnerId: this.options.runnerId,
          signature: signChallenge(this.options.runnerId, this.options.privateKey, message.nonce),
        });
        return;
      case "welcome": {
        this.heartbeatMs = message.heartbeatSeconds * 1000;
        this.send(socket, await handlers.hello());
        this.ready = true;
        this.attempt = 0;
        this.setState("online");
        this.heartbeat = setInterval(() => {
          this.send(socket, { kind: "heartbeat", activeRuns: handlers.activeRuns() });
        }, this.heartbeatMs);
        this.heartbeat.unref();
        // A server that stops answering (half-open TCP) is noticed within three heartbeats.
        this.watchdog = setInterval(() => {
          if (Date.now() - this.lastHeard > this.heartbeatMs * 3) {
            logger.warn("the server stopped answering; reconnecting");
            socket.terminate();
          }
        }, this.heartbeatMs);
        this.watchdog.unref();
        this.flush();
        return;
      }
      case "heartbeat.ack":
        return;
      case "run.ack": {
        const run = outbox.get(message.runId);
        this.inFlight.delete(message.runId);
        if (run === undefined) return;
        await run.ack(message.seq);
        if (run.done) await outbox.remove(message.runId);
        this.flush();
        return;
      }
      case "run.refused":
        logger.error(
          { runId: message.runId },
          "the server refused this run’s events; dropping them",
        );
        this.inFlight.delete(message.runId);
        await handlers.refused(message.runId);
        await outbox.remove(message.runId);
        return;
      case "scan.request":
      case "run.start":
      case "run.send":
      case "run.pause":
      case "run.stop":
        // Commands can take a while (a worktree, a scan); they run beside the message queue, so
        // acks and heartbeats keep flowing meanwhile.
        void this.carryOut(socket, message);
        return;
    }
  }

  private async carryOut(
    socket: WebSocket,
    message: Extract<ServerMessage, { commandId: string }>,
  ): Promise<void> {
    const { handlers, logger } = this.options;
    let error: RunnerCommandError | null;
    try {
      if (message.kind === "scan.request") {
        this.send(socket, await handlers.scan());
        error = null;
      } else {
        error = await handlers.command(message);
      }
    } catch (error_) {
      logger.error({ err: error_, kind: message.kind }, "a server command failed");
      error = {
        code: "runner_failed",
        message: error_ instanceof Error ? error_.message : String(error_),
      };
    }
    this.send(socket, { kind: "command.result", commandId: message.commandId, error });
  }

  /** Sends the next batch of every run that has durable, unacked events and none in flight. */
  private flush(): void {
    const socket = this.socket;
    if (!this.ready || socket?.readyState !== WebSocket.OPEN) return;
    for (const run of this.options.outbox.list()) {
      if (this.inFlight.has(run.runId)) continue;
      const events = batch(run.pending(RUN_EVENT_BATCH_MAX));
      if (events.length === 0) {
        // Closed with nothing left to send (e.g. its last ack arrived before it closed).
        if (run.done) void this.options.outbox.remove(run.runId);
        continue;
      }
      this.inFlight.add(run.runId);
      this.send(socket, { kind: "run.events", runId: run.runId, events });
    }
  }
}
