import type { RunEvent, RunPauseReason, RunState } from "@diwan/contracts";

/** The parts of a run its events change. */
export interface RunProgress {
  state: RunState;
  activity: string;
  startedAt: Date | null;
  endedAt: Date | null;
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
  /** Sum of the priced usage, in micro-dollars so sums stay exact. */
  costMicroUsd: number;
  usageExact: boolean;
  /** Some usage had no known price (`costUsd: null`): the run's cost is unknown. */
  costUnpriced: boolean;
  /** A sum reached 2^53 − 1 and stopped there (`RunUsage.capped`): the figures are a lower bound. */
  usageCapped: boolean;
  checkpointSha: string | null;
  lastEventSeq: number;
  pauseReason: RunPauseReason | null;
  /** The machine sent the run's last event (`paused` or `finished`), or holds nothing of it. */
  machineDone: boolean;
}

const ENDED: ReadonlySet<RunState> = new Set(["handed_off", "succeeded", "failed", "cancelled"]);
/** States the agent's next step moves back to Running: it started, or its question was answered. */
const RESUMES_ON_PROGRESS: ReadonlySet<RunState> = new Set(["queued", "starting", "waiting"]);

/** Dollars to whole micro-dollars (the unit every sum is kept in). */
export const toMicroUsd = (usd: number): number => Math.round(usd * 1_000_000);

/**
 * Runners before DIW-114 sent Codex usage as `costUsd: 0, exact: false`, meaning “no price”
 * (Codex reports no model). Read that as unpriced (`costUsd: null`), as migration 0006 does for
 * stored events, so a runner on another machine that is not updated yet never shows $0.00.
 */
export function unpricedLegacyUsage(adapter: string, event: RunEvent): RunEvent {
  if (
    event.type !== "usage" ||
    adapter !== "codex" ||
    event.payload.costUsd !== 0 ||
    event.payload.exact
  ) {
    return event;
  }
  return { ...event, payload: { ...event.payload, costUsd: null } };
}

export const isEnded = (state: RunState): boolean => ENDED.has(state);

function applyUsage(
  next: RunProgress,
  payload: Extract<RunEvent, { type: "usage" }>["payload"],
): void {
  const add = (sum: number, value: number): number => {
    const total = sum + value;
    if (total <= Number.MAX_SAFE_INTEGER) return total;
    next.usageCapped = true;
    return Number.MAX_SAFE_INTEGER;
  };
  next.inputTokens = add(next.inputTokens, payload.inputTokens);
  next.outputTokens = add(next.outputTokens, payload.outputTokens);
  next.cacheTokens = add(next.cacheTokens, payload.cacheTokens);
  if (payload.costUsd === null) next.costUnpriced = true;
  else next.costMicroUsd = add(next.costMicroUsd, toMicroUsd(payload.costUsd));
  next.usageExact &&= payload.exact;
}

function applyPaused(
  next: RunProgress,
  ended: boolean,
  reason: Extract<RunEvent, { type: "paused" }>["payload"]["reason"],
): void {
  next.machineDone = true;
  // A rate-limited run pauses too (reason rate_limited): it can be resumed once the
  // account's limit resets (the fallback chain is DIW-213).
  if (!ended && next.state !== "paused") {
    next.state = "paused";
    next.pauseReason = reason;
  } else if (next.state === "paused" && next.pauseReason === "machine_lost") {
    // The server guessed when the machine came back without it; the machine's own word wins.
    next.pauseReason = reason;
  }
}

/**
 * Applies one run event to a run (docs/04 §3.2). Pure and idempotent: an event at or below
 * `lastEventSeq` (a runner's replay) changes nothing. An ended run only takes its checkpoint and
 * usage. The owner's pause is the server's own state change (`pauseRun`); the agent's last events
 * after it do not undo it, and its `paused` event then marks the machine done. A machine that
 * pauses a run by itself (shutting down, outbox full, a provider limit) says so with
 * `paused { reason }`. Once a run is paused, only the machine's `paused` or `finished` changes
 * it: a `question` or `rate_limited` replayed after a pause (a crashed runner's outbox) does not
 * move it back.
 */
export function applyRunEvent(run: RunProgress, event: RunEvent): RunProgress {
  if (event.seq <= run.lastEventSeq) return run;
  const at = new Date(event.at);
  const next: RunProgress = { ...run, lastEventSeq: event.seq };
  const ended = isEnded(run.state);
  const progress = () => {
    if (!ended && RESUMES_ON_PROGRESS.has(next.state)) next.state = "running";
  };
  switch (event.type) {
    case "started":
      next.startedAt ??= at;
      progress();
      break;
    case "activity":
      next.activity = event.payload.summary;
      progress();
      break;
    case "tool_call":
    case "command":
    case "file_changed":
      progress();
      break;
    case "question":
      if (!ended && next.state !== "paused") next.state = "waiting";
      break;
    case "usage":
      applyUsage(next, event.payload);
      break;
    case "rate_limited":
      if (!ended && next.state !== "paused") next.state = "rate_limited";
      break;
    case "checkpoint":
      next.checkpointSha = event.payload.sha;
      break;
    case "paused":
      applyPaused(next, ended, event.payload.reason);
      break;
    case "finished":
      next.machineDone = true;
      if (!ended) {
        next.state = event.payload.outcome;
        next.endedAt = at;
        next.pauseReason = null;
      }
      break;
    case "error":
      // The reason stays in the timeline; the run's state follows `finished` (or a pause).
      break;
  }
  return next;
}
