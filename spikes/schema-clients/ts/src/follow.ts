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

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** Follows the stream until onEvent returns false; resolves with what happened on the way. */
export async function follow(transport: Transport, options: FollowOptions): Promise<Stats> {
  const client = createClient(EventService, transport);
  const stats: Stats = { connections: 0, caughtUps: 0, heartbeats: 0, silences: 0, maxGapMs: 0 };
  let lastEvent = 0;
  let after = options.after;
  let wait = options.backoffMs;
  for (;;) {
    if (options.signal?.aborted) throw new Error("aborted");
    stats.connections++;
    const attempt = new AbortController();
    const stop = () => attempt.abort();
    options.signal?.addEventListener("abort", stop);
    let silent = false;
    let watchdog = setTimeout(() => {
      silent = true;
      attempt.abort();
    }, options.watchdogMs);
    const resetWatchdog = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        silent = true;
        attempt.abort();
      }, options.watchdogMs);
    };
    const before = after;
    try {
      for await (const message of client.streamEvents(
        { afterSequence: after },
        { signal: attempt.signal },
      )) {
        resetWatchdog();
        const item = message.item;
        if (item.case === "event") {
          const sequence = item.value.sequence;
          if (sequence !== after + 1n) {
            // The server broke its contract; reconnecting from `after` would hide it.
            throw new Error(`received sequence ${String(sequence)} after ${String(after)}`);
          }
          after = sequence;
          const now = Date.now();
          if (lastEvent > 0) stats.maxGapMs = Math.max(stats.maxGapMs, now - lastEvent);
          lastEvent = now;
          if (!options.onEvent(item.value)) return stats;
        } else if (item.case === "caughtUp") {
          stats.caughtUps++;
        } else if (item.case === "heartbeat") {
          stats.heartbeats++;
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("received sequence")) throw error;
      if (ConnectError.from(error).code === Code.OutOfRange) throw error;
    } finally {
      clearTimeout(watchdog);
      options.signal?.removeEventListener("abort", stop);
      if (silent) stats.silences++;
    }
    if (after > before) wait = options.backoffMs; // the connection worked
    await sleep(wait, options.signal);
    wait = Math.min(wait * 2, 2000);
  }
}

/** What every client sends to the harness's /results endpoint. */
export interface Result {
  client: string;
  sequences: number[];
  stats: Stats;
  userAgent: string;
  error?: string;
}
