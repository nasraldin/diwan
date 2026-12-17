import { randomInt } from "node:crypto";
import { createClient } from "@connectrpc/connect";
import { ApiError, DomainEvent } from "@diwan/contracts";
import { EventService, type StreamEventsResponse } from "../gen/app/events/v1/events_pb.js";
import { DomainEventSchema } from "../gen/app/domain/v1/domain_events_pb.js";
import { toContractJson } from "../contract-json.js";
import { nodeTransport, rpcFailure } from "./transport.js";
import { FORWARDED_EVENTS } from "./api-shapes.js";

export interface StreamCursor {
  load(serverUrl: string): Promise<number | null>;
  save(serverUrl: string, seq: number): Promise<void>;
}
export interface EventStreamOptions {
  session: {
    accessToken(expectedServer: string): Promise<string | null>;
    transportAllowed(url: string): Promise<boolean>;
    ended(reason: "expired" | "locked"): Promise<void>;
  };
  cursor?: StreamCursor;
  onEvent: (event: DomainEvent) => void;
  onConnected: (connected: boolean) => void;
  onMalformed?: (detail: string) => void;
  minBackoffMs?: number;
  maxBackoffMs?: number;
  fetch?: typeof fetch;
}

const forwarded: ReadonlySet<string> = new Set(FORWARDED_EVENTS);

// The first replay fills the cursor only. Subsequent connections must forward
// everything missed while offline, including events before the next caught_up.
export class EventStream {
  private base: string | null = null;
  private running = false;
  private suspended = false;
  private connected = false;
  private lastSynced: number | null = null;
  private seq: number | null = null;
  private live = false;
  private attempt = 0;
  private pending?: NodeJS.Timeout | undefined;
  private saveTimer?: NodeJS.Timeout | undefined;
  private request?: AbortController | undefined;
  private readonly options: EventStreamOptions;
  private localFetch: typeof fetch | null = null;
  constructor(options: EventStreamOptions) {
    this.options = options;
  }
  setServer(base: string | null): void {
    if (base === this.base) return;
    this.base = base;
    this.seq = null;
    this.live = false;
    this.restart();
  }
  setLocalFetch(send: typeof fetch | null): void {
    if (this.localFetch === send) return;
    this.localFetch = send;
    this.restart();
  }
  start(): void {
    this.running = true;
    this.restart();
  }
  stop(): void {
    this.running = false;
    this.restart();
  }
  suspend(): void {
    this.suspended = true;
    this.restart();
  }
  resume(): void {
    this.suspended = false;
    this.restart();
  }
  status(): { connected: boolean; lastSynced: number | null } {
    return { connected: this.connected, lastSynced: this.lastSynced };
  }
  private setConnected(value: boolean): void {
    if (this.connected === value) return;
    this.connected = value;
    this.lastSynced = Date.now();
    this.options.onConnected(value);
  }
  private restart(): void {
    clearTimeout(this.pending);
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    this.request?.abort();
    this.request = undefined;
    this.setConnected(false);
    if (this.running && !this.suspended && this.base !== null) void this.connect(this.base);
  }
  private retry(base: string): void {
    const min = this.options.minBackoffMs ?? 500;
    const max = this.options.maxBackoffMs ?? 15000;
    const delay = Math.min(max, min * 2 ** this.attempt++) * (0.75 + randomInt(1000) / 2000);
    this.pending = setTimeout(() => {
      void this.connect(base);
    }, delay);
  }
  private async connect(base: string): Promise<void> {
    const request = new AbortController();
    this.request = request;
    const { signal } = request;
    try {
      const token = await this.options.session.accessToken(base);
      if (
        token !== null &&
        !signal.aborted &&
        (await this.options.session.transportAllowed(base))
      ) {
        const after = this.seq ?? (await this.options.cursor?.load(base).catch(() => null)) ?? 0;
        if (this.request !== request) return;
        this.seq = after;
        await this.follow(base, token, after, request);
      }
    } catch (error) {
      if (this.request !== request) return;
      const code = ApiError.safeParse(rpcFailure(error).body).data?.code;
      if (code === "session_locked" || code === "unauthorized") {
        this.setConnected(false);
        await this.options.session.ended(code === "session_locked" ? "locked" : "expired");
        return;
      }
      if (code === "cursor_ahead") {
        this.seq = 0;
        this.live = false;
      }
    }
    if (this.request !== request) return;
    this.setConnected(false);
    this.retry(base);
  }
  private async follow(
    base: string,
    token: string,
    after: number,
    request: AbortController,
  ): Promise<void> {
    const client = createClient(
      EventService,
      nodeTransport(base, this.localFetch ?? this.options.fetch ?? fetch),
    );
    const frames = client.streamEvents(
      { after: BigInt(after) },
      { signal: request.signal, headers: { authorization: "Bearer " + token } },
    );
    // A missing heartbeat means the connection can be dead even without a close.
    const watchdog = setTimeout(() => {
      request.abort();
    }, 60000);
    try {
      for await (const message of frames) {
        if (request.signal.aborted) return;
        watchdog.refresh();
        this.receive(message.frame, base);
      }
    } finally {
      clearTimeout(watchdog);
    }
  }
  private receive(frame: StreamEventsResponse["frame"], base: string): void {
    if (frame.case === "heartbeat") return;
    if (frame.case === "caughtUp") {
      const last = Number(frame.value.lastSeq);
      if (!Number.isSafeInteger(last) || last < (this.seq ?? 0))
        throw new Error("Invalid stream cursor");
      this.seq = last;
      this.live = true;
      this.attempt = 0;
      this.setConnected(true);
      this.save(base);
      return;
    }
    if (frame.case !== "event") throw new Error("Missing event frame");
    const parsed = DomainEvent.safeParse(toContractJson(DomainEventSchema, frame.value));
    if (!parsed.success) {
      this.options.onMalformed?.("Invalid domain event");
      return;
    }
    const event = parsed.data;
    if (event.seq <= (this.seq ?? 0)) return;
    this.seq = event.seq;
    if (this.live && forwarded.has(event.type)) this.options.onEvent(event);
    if (!this.saveTimer && this.options.cursor) {
      this.saveTimer = setTimeout(() => {
        this.save(base);
      }, 2000);
      this.saveTimer.unref();
    }
  }
  private save(base: string): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (this.seq !== null && this.base === base)
      void this.options.cursor?.save(base, this.seq).catch(() => undefined);
  }
}
