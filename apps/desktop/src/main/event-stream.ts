import { randomInt } from "node:crypto";

import {
  type DomainEvent,
  EventStreamFrame,
  StreamCloseCode,
  eventStream,
  listEvents,
} from "@diwan/contracts";

import { localWebSocket, socketFetch } from "../node/socket.js";
import { FORWARDED_EVENTS } from "./api-shapes.js";

/** What the stream needs from the session. */
export interface StreamSession {
  accessToken(): Promise<string | null>;
  /** Whether `url` passes the transport rule now; the token is never sent when it does not. */
  transportAllowed(url: string): Promise<boolean>;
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
  /**
   * Where the last seen seq is kept between launches, so a start reads only what it missed
   * instead of the whole log. Without it every start begins at 0.
   */
  cursor?: StreamCursor;
  /** A frame that is not valid JSON or not a frame: logged, then ignored. */
  onMalformed?: (detail: string) => void;
  /** The WebSocket and fetch to use; tests pass doubles. */
  webSocket?: typeof WebSocket;
  fetch?: typeof fetch;
}

/** The stream's position in a server's event log, kept on disk (src/main/stream-cursor.ts). */
export interface StreamCursor {
  load(serverUrl: string): Promise<number | null>;
  save(serverUrl: string, seq: number): Promise<void>;
}

/** How often the position is written while events arrive. */
const SAVE_EVERY_MS = 2_000;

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
  /** The node on this Mac: the stream and its cursor probe use the socket. */
  private localSocket: string | null = null;
  private localFetch: typeof fetch | null = null;
  private socket: WebSocket | null = null;
  private lastSeq: number | null = null;
  private caughtUp = false;
  private lastSynced: number | null = null;
  private timer: NodeJS.Timeout | null = null;
  private attempt = 0;
  private running = false;
  /** Seq to start from on this server's first connection, from the saved cursor. */
  private startAt: number | null = null;
  private connection = new AbortController();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(options: EventStreamOptions) {
    this.options = options;
  }

  /** The node on this Mac is reached over its socket. A remote server clears it. */
  setLocalSocket(path: string | null): void {
    if (path === this.localSocket) return;
    this.localSocket = path;
    this.localFetch = path === null ? null : socketFetch(path);
    this.restart();
  }

  /** Connects to `url` (or disconnects for null). */
  setServer(url: string | null): void {
    if (url === this.serverUrl) return;
    this.serverUrl = url;
    this.lastSeq = null;
    this.startAt = null;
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
    this.connection.abort();
    this.connection = new AbortController();
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    const old = this.socket;
    this.socket = null;
    old?.close(1000);
    this.setCaughtUp(false);
    if (this.running && this.serverUrl !== null) void this.connect();
  }

  status(): { connected: boolean; lastSynced: number | null } {
    return { connected: this.caughtUp, lastSynced: this.lastSynced };
  }

  private setCaughtUp(value: boolean): void {
    if (this.caughtUp === value) return;
    this.caughtUp = value;
    this.lastSynced = Date.now();
    this.options.onConnected(value);
  }

  private scheduleReconnect(): void {
    if (!this.running || this.serverUrl === null || this.timer !== null) return;
    const min = this.options.minBackoffMs ?? 500;
    const max = this.options.maxBackoffMs ?? 15_000;
    // CSPRNG jitter (reconnect backoff is not a secret, but avoid Math.random for Sonar S2245).
    const delay =
      Math.min(max, min * 2 ** this.attempt) * (0.75 + (randomInt(0, 1000) / 1000) * 0.5);
    this.attempt += 1;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.connect();
    }, delay);
  }

  /**
   * The seq this server's first connection starts after: the saved cursor, once checked against
   * the server (a log that was reset or restored answers cursor_ahead: start again from 0).
   */
  private async firstCursor(base: string, token: string, signal: AbortSignal): Promise<number> {
    if (this.startAt !== null) return this.startAt;
    const saved = await this.options.cursor?.load(base).catch(() => null);
    signal.throwIfAborted();
    let start = saved ?? 0;
    if (start > 0) {
      const probe = new URL(listEvents.path, base);
      probe.searchParams.set("after", String(start));
      probe.searchParams.set("limit", "1");
      const response = await (this.localFetch ?? this.options.fetch ?? fetch)(probe, {
        headers: { authorization: `Bearer ${token}` },
        signal,
      });
      if (response.status === 409) start = 0;
      else if (!response.ok) throw new Error(`event log answered ${String(response.status)}`);
    }
    return start;
  }

  private saveSoon(base: string): void {
    if (this.saveTimer !== null || this.options.cursor === undefined) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const seq = this.lastSeq;
      if (seq !== null && base === this.serverUrl) void this.options.cursor?.save(base, seq);
    }, SAVE_EVERY_MS);
    this.saveTimer.unref();
  }

  private isCurrent(signal: AbortSignal): boolean {
    return signal === this.connection.signal;
  }

  private async connect(): Promise<void> {
    const base = this.serverUrl;
    if (base === null) return;
    const { signal } = this.connection;
    const token = await this.options.session.accessToken();
    if (!this.isCurrent(signal)) return;
    if (token === null) {
      // Refresh can be temporarily unavailable while the node is down. Sign-out stops the stream.
      this.scheduleReconnect();
      return;
    }
    // Tailscale may have stopped since A2: no token on plain http then, and try again later.
    const allowed = await this.options.session.transportAllowed(base);
    if (!this.isCurrent(signal)) return;
    if (!allowed) {
      this.scheduleReconnect();
      return;
    }
    let after: number;
    try {
      after = this.lastSeq ?? (await this.firstCursor(base, token, signal));
    } catch {
      if (this.isCurrent(signal)) this.scheduleReconnect();
      return;
    }
    // Read afresh: the server or the session may have changed while the cursor was checked.
    if (!this.isCurrent(signal)) return;
    this.startAt = after;
    const url = new URL(eventStream.path, base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("after", String(after));
    // A reconnect forwards what it missed; a first connection (from 0 or the saved cursor) only
    // reads up to now: the page loads current state through the API.
    const resuming = this.lastSeq !== null;
    const Socket =
      this.localSocket === null
        ? (this.options.webSocket ?? WebSocket)
        : localWebSocket(this.localSocket);
    const socket = new Socket(url, ["diwan", `diwan.bearer.${token}`]);
    this.socket = socket;
    socket.addEventListener("message", (message) => {
      if (this.socket !== socket || typeof message.data !== "string") return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(message.data);
      } catch {
        this.options.onMalformed?.("frame is not JSON");
        return;
      }
      const frame = EventStreamFrame.safeParse(parsed);
      if (!frame.success) {
        this.options.onMalformed?.(frame.error.message);
        return;
      }
      if (frame.data.kind === "caught_up") {
        this.lastSeq = frame.data.lastSeq;
        this.attempt = 0;
        this.setCaughtUp(true);
        void this.options.cursor?.save(base, frame.data.lastSeq);
        return;
      }
      const event = frame.data.event;
      this.lastSeq = event.seq;
      this.saveSoon(base);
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
