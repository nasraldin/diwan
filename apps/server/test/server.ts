import { randomBytes } from "node:crypto";

import { EventStreamFrame } from "@diwan/contracts";
import { WebSocket } from "ws";

import { type RunningServer, type ServerOptions, startServer } from "../src/server.js";
import type { TestClock } from "./clock.js";
import { createTestDatabase, testLogger, type TestDatabase } from "./database.js";

/** The WebAuthn relying party test servers use; native Apple clients report `https://<rpId>`. */
export const TEST_RP_ID = "diwan.example.test";
export const TEST_RP_ORIGIN = `https://${TEST_RP_ID}`;

export interface TestServer extends RunningServer {
  database: TestDatabase;
  /** The server secret key it was started with (random per server). */
  secretKey: Buffer;
  stop(): Promise<void>;
}

export interface TestServerOptions {
  /** The server's clock; the real one by default. */
  clock?: TestClock;
  /** Interface to listen on; 127.0.0.1 by default. */
  host?: string;
  trustedProxyAddresses?: readonly string[];
  /** How often open streams are pinged and their session rechecked; 30 s by default. */
  streamPingIntervalMs?: number;
  /** Receives the first-run setup code the server prints. */
  onSetupCode?: (code: string, expiresAt: Date) => void;
  /** Ask for the setup code even from loopback (embedded mode). */
  requireSetupCode?: boolean;
  /** The WebAuthn relying party; {@link TEST_RP_ID} and {@link TEST_RP_ORIGIN} by default. */
  webauthn?: { rpId: string; origins: readonly string[] };
  /** Runner channel timings (heartbeat, offline cut-off, sweep). */
  runnerHub?: ServerOptions["runnerHub"];
}

/** The server started in this process on a fresh database, through `startServer`, the entry both modes share. */
export async function startTestServer(options: TestServerOptions = {}): Promise<TestServer> {
  const database = await createTestDatabase();
  const secretKey = randomBytes(32);
  const server = await startServer({
    databaseUrl: database.url,
    port: 0,
    logger: testLogger,
    secretKey,
    now: options.clock?.now ?? (() => new Date()),
    webauthn: options.webauthn ?? { rpId: TEST_RP_ID, origins: [TEST_RP_ORIGIN] },
    ...(options.host === undefined ? {} : { host: options.host }),
    trustedProxyAddresses: options.trustedProxyAddresses ?? [],
    ...(options.streamPingIntervalMs === undefined
      ? {}
      : { streamPingIntervalMs: options.streamPingIntervalMs }),
    ...(options.onSetupCode === undefined ? {} : { onSetupCode: options.onSetupCode }),
    ...(options.runnerHub === undefined ? {} : { runnerHub: options.runnerHub }),
    ...(options.requireSetupCode === undefined
      ? {}
      : { requireSetupCode: options.requireSetupCode }),
  });
  return {
    ...server,
    database,
    secretKey,
    async stop() {
      await server.close();
      await database.drop();
    },
  };
}

export interface StreamClientOptions {
  /** Request headers, e.g. `authHeaders(token)` or an `origin`. */
  headers?: Record<string, string>;
  /** Subprotocols to offer, e.g. `bearerProtocols(token)`. */
  protocols?: string[];
  /** False when testing an open connection whose client stops answering pings. */
  autoPong?: boolean;
}

/** The subprotocols a client offers to authenticate the stream without an Authorization header. */
export const bearerProtocols = (accessToken: string): string[] => [
  "diwan",
  `diwan.bearer.${accessToken}`,
];

/** A WebSocket client on /v1/events/stream that collects frames in order. */
export class StreamClient {
  readonly frames: EventStreamFrame[] = [];
  readonly socket: WebSocket;
  closed: { code: number; reason: string } | undefined;
  /** True once the upgrade succeeded. */
  opened = false;
  /** The HTTP status when the server refused the upgrade. */
  refusedStatus: number | undefined;
  /** The HTTP body when the server refused the upgrade. */
  refusedBody: unknown;
  private waiters: (() => void)[] = [];

  constructor(baseUrl: string, query = "", options: StreamClientOptions = {}) {
    this.socket = new WebSocket(
      `${baseUrl.replace(/^http/, "ws")}/v1/events/stream${query}`,
      options.protocols ?? [],
      {
        ...(options.headers === undefined ? {} : { headers: options.headers }),
        autoPong: options.autoPong ?? true,
      },
    );
    this.socket.on("open", () => {
      this.opened = true;
      this.notify();
    });
    this.socket.on("error", () => undefined);
    this.socket.on("unexpected-response", (_request, response) => {
      let text = "";
      response.on("data", (chunk: Buffer) => (text += chunk.toString("utf8")));
      response.on("end", () => {
        this.refusedBody = text === "" ? undefined : (JSON.parse(text) as unknown);
        this.refusedStatus = response.statusCode ?? 0;
        this.notify();
      });
      response.on("error", () => {
        this.refusedStatus = response.statusCode ?? 0;
        this.notify();
      });
    });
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
    if (this.closed !== undefined || this.refusedStatus !== undefined) return Promise.resolve();
    return new Promise((resolve) => {
      this.socket.once("close", () => {
        resolve();
      });
      this.socket.close();
    });
  }
}
