import { type DomainEvent, EventStreamFrame, StreamCloseCode, eventStream } from "@diwan/contracts";

import { FORWARDED_EVENTS } from "./api-shapes.js";

/** What the stream needs from the session. */
export interface StreamSession {
  accessToken(): Promise<string | null>;
  ended(reason: "expired" | "locked"): Promise<void>;
}

export interface EventStreamOptions {
  session: StreamSession;
  /** Each forwarded event (run and machine changes), in order. */
  onEvent: (event: DomainEvent) => void;
  /** Connected and caught up, or not. The page shows Offline while it is false. */
  onConnected: (connected: boolean) => void;
  /** Backoff bounds; tests shorten them. */
  minBackoffMs?: number;
  maxBackoffMs?: number;
}

const FORWARDED: ReadonlySet<string> = new Set(FORWARDED_EVENTS);

/**
 * Keeps one WebSocket to `/v1/events/stream` while the owner is signed in (docs/03 §2.1) and
 * forwards run and machine changes to the page. The first connection skips the history (the page
 * loads current state through the API); a reconnect resumes from the last seq, so nothing that
 * happened while it was away is missed. The token rides as a subprotocol, never in the URL.
 */
export class EventStream {
  private readonly options: EventStreamOptions;
  private serverUrl: string | null = null;
  private socket: WebSocket | null = null;
  private lastSeq: number | null = null;
  private caughtUp = false;
  private timer: NodeJS.Timeout | null = null;
  private attempt = 0;
  private running = false;

  constructor(options: EventStreamOptions) {
    this.options = options;
  }

  /** Connects to `url` (or disconnects for null). */
  setServer(url: string | null): void {
    if (url === this.serverUrl) return;
    this.serverUrl = url;
    this.lastSeq = null;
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

  private restart(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    const old = this.socket;
    this.socket = null;
    old?.close(1000);
    this.setCaughtUp(false);
    if (this.running && this.serverUrl !== null) void this.connect();
  }

  private setCaughtUp(value: boolean): void {
    if (this.caughtUp === value) return;
    this.caughtUp = value;
    this.options.onConnected(value);
  }

  private scheduleReconnect(): void {
    if (!this.running || this.serverUrl === null || this.timer !== null) return;
    const min = this.options.minBackoffMs ?? 500;
    const max = this.options.maxBackoffMs ?? 15_000;
    const delay = Math.min(max, min * 2 ** this.attempt) * (0.75 + Math.random() * 0.5);
    this.attempt += 1;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.connect();
    }, delay);
  }

  private async connect(): Promise<void> {
    const base = this.serverUrl;
    if (base === null) return;
    const token = await this.options.session.accessToken();
    if (token === null || base !== this.serverUrl || !this.running) {
      if (token !== null) this.scheduleReconnect();
      return;
    }
    const url = new URL(eventStream.path, base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("after", String(this.lastSeq ?? 0));
    const resuming = this.lastSeq !== null;
    const socket = new WebSocket(url, ["diwan", `diwan.bearer.${token}`]);
    this.socket = socket;
    socket.addEventListener("message", (message) => {
      if (this.socket !== socket || typeof message.data !== "string") return;
      const frame = EventStreamFrame.safeParse(JSON.parse(message.data));
      if (!frame.success) return;
      if (frame.data.kind === "caught_up") {
        this.lastSeq = frame.data.lastSeq;
        this.attempt = 0;
        this.setCaughtUp(true);
        return;
      }
      const event = frame.data.event;
      this.lastSeq = event.seq;
      if ((resuming || this.caughtUp) && FORWARDED.has(event.type)) this.options.onEvent(event);
    });
    socket.addEventListener("close", (closed) => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.setCaughtUp(false);
      if (closed.code === StreamCloseCode.sessionEnded) {
        void this.options.session.ended("expired");
        return;
      }
      if (closed.code === StreamCloseCode.sessionLocked) {
        void this.options.session.ended("locked");
        return;
      }
      this.scheduleReconnect();
    });
    socket.addEventListener("error", () => {
      // A close event follows; reconnecting is handled there.
    });
  }
}
