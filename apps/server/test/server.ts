import { randomBytes } from "node:crypto";

import { EventStreamFrame } from "@diwan/contracts";
import { WebSocket } from "ws";

import { type RunningServer, startServer } from "../src/server.js";
import type { TestClock } from "./clock.js";
import { createTestDatabase, testLogger, type TestDatabase } from "./database.js";

export interface TestServer extends RunningServer {
  database: TestDatabase;
  stop(): Promise<void>;
}

export interface TestServerOptions {
  /** The server's clock; the real one by default. */
  clock?: TestClock;
  /** Interface to listen on; 127.0.0.1 by default. */
  host?: string;
}

/** The server started in-process, the way the desktop app's embedded control plane starts it. */
export async function startTestServer(options: TestServerOptions = {}): Promise<TestServer> {
  const database = await createTestDatabase();
  const server = await startServer({
    databaseUrl: database.url,
    port: 0,
    logger: testLogger,
    secretKey: randomBytes(32),
    now: options.clock?.now ?? (() => new Date()),
    ...(options.host === undefined ? {} : { host: options.host }),
  });
  return {
    ...server,
    database,
    async stop() {
      await server.close();
      await database.drop();
    },
  };
}

/** A WebSocket client on /v1/events/stream that collects frames in order. */
export class StreamClient {
  readonly frames: EventStreamFrame[] = [];
  readonly socket: WebSocket;
  closed: { code: number; reason: string } | undefined;
  private waiters: (() => void)[] = [];

  constructor(baseUrl: string, query = "") {
    this.socket = new WebSocket(`${baseUrl.replace(/^http/, "ws")}/v1/events/stream${query}`);
    this.socket.on("message", (data: Buffer) => {
      this.frames.push(EventStreamFrame.parse(JSON.parse(data.toString("utf8"))));
      this.notify();
    });
    this.socket.on("close", (code, reason) => {
      this.closed = { code, reason: reason.toString() };
      this.notify();
    });
  }

  private notify() {
    const waiters = this.waiters;
    this.waiters = [];
    for (const waiter of waiters) waiter();
  }

  /** Resolves once `predicate` holds, or rejects after `ms`. */
  async until(predicate: () => boolean, ms = 5_000): Promise<void> {
    const deadline = Date.now() + ms;
    while (!predicate()) {
      if (Date.now() > deadline)
        throw new Error(`Timed out; frames so far: ${JSON.stringify(this.frames)}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }

  /** seqs of the event frames received so far. */
  seqs(): number[] {
    return this.frames.flatMap((frame) => (frame.kind === "event" ? [frame.event.seq] : []));
  }

  close(): Promise<void> {
    if (this.closed !== undefined) return Promise.resolve();
    return new Promise((resolve) => {
      this.socket.once("close", () => {
        resolve();
      });
      this.socket.close();
    });
  }
}
