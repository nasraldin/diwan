import pg from "pg";
import type { Logger } from "pino";

import { EVENTS_CHANNEL } from "./log.js";

const RECONNECT_MIN_MS = 250;
const RECONNECT_MAX_MS = 5_000;

/**
 * Wakes stream subscribers when the event log grows. Holds one dedicated connection that
 * LISTENs on {@link EVENTS_CHANNEL}, so appends from any process (server, Temporal workers)
 * reach every open stream.
 *
 * Subscribers never trust a notification's content: they re-read the log from their own
 * cursor. A lost notification (connection drop) therefore cannot lose an event; after a
 * reconnect the notifier wakes everyone once so they re-read.
 */
export class EventNotifier {
  private client: pg.Client | undefined;
  private changes = 0;
  private readonly waiters = new Set<() => void>();
  private stopped = false;
  private reconnectDelay = RECONNECT_MIN_MS;
  private reconnectTimer: NodeJS.Timeout | undefined;

  private readonly databaseUrl: string;
  private readonly logger: Logger;

  constructor(databaseUrl: string, logger: Logger) {
    this.databaseUrl = databaseUrl;
    this.logger = logger;
  }

  /** Connects and starts listening. Rejects if the first connection fails. */
  async start(): Promise<void> {
    await this.connect();
  }

  /** Increases on every change; pass it to {@link waitForChange}. */
  get version(): number {
    return this.changes;
  }

  /** Resolves once the log may have grown after `since` was read, or when `signal` aborts. */
  waitForChange(since: number, signal: AbortSignal): Promise<void> {
    if (this.changes !== since || signal.aborted || this.stopped) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        this.waiters.delete(done);
        signal.removeEventListener("abort", done);
        resolve();
      };
      this.waiters.add(done);
      signal.addEventListener("abort", done, { once: true });
    });
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.wake();
    const client = this.client;
    this.client = undefined;
    if (client !== undefined) await client.end().catch(() => undefined);
  }

  private wake(): void {
    this.changes += 1;
    for (const waiter of [...this.waiters]) waiter();
  }

  private async connect(): Promise<void> {
    const client = new pg.Client({
      connectionString: this.databaseUrl,
      application_name: "diwan-server-listener",
      connectionTimeoutMillis: 5_000,
      keepAlive: true,
    });
    client.on("notification", (message) => {
      if (message.channel === EVENTS_CHANNEL) this.wake();
    });
    client.on("error", (error) => {
      this.logger.warn({ err: error }, "event listener connection failed");
      this.lost(client);
    });
    client.on("end", () => {
      this.lost(client);
    });
    try {
      await client.connect();
      await client.query(`LISTEN ${EVENTS_CHANNEL}`);
    } catch (error) {
      await client.end().catch(() => undefined);
      throw error;
    }
    if (this.stopped) {
      await client.end().catch(() => undefined);
      return;
    }
    this.client = client;
    this.reconnectDelay = RECONNECT_MIN_MS;
  }

  private lost(client: pg.Client): void {
    if (this.client !== client || this.stopped) return;
    this.client = undefined;
    client.end().catch(() => undefined);
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(delay * 2, RECONNECT_MAX_MS);
    this.reconnectTimer = setTimeout(() => {
      this.connect().then(
        () => {
          this.logger.info("event listener reconnected");
          // Anything written while disconnected sent no notification we heard.
          this.wake();
        },
        (error: unknown) => {
          this.logger.warn(
            { err: error, retryInMs: this.reconnectDelay },
            "event listener reconnect failed",
          );
          this.scheduleReconnect();
        },
      );
    }, delay);
    this.reconnectTimer.unref();
  }
}
