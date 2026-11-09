import type { Run, RunState } from "@diwan/contracts";
import type { AvatarProvider, Status } from "@diwan/ui";

/**
 * How runs read on screen: the pure mappings shared by Home and the Run view. Product names
 * stay Latin in both languages (docs/19 §4).
 */

/** The agent behind a run's adapter: its library avatar and product name. */
export function agentOf(adapter: string): { provider: AvatarProvider; name: string } {
  switch (adapter) {
    case "claude-code":
      return { provider: "Claude", name: "Claude Code" };
    case "codex":
      return { provider: "Codex", name: "Codex" };
    case "gemini-cli":
      return { provider: "Gemini", name: "Gemini CLI" };
    case "opencode":
      return { provider: "OpenCode", name: "opencode" };
    default:
      return { provider: "System", name: adapter };
  }
}

/** The Status Badge for a run state (docs/04 §4). */
export function badgeOf(state: RunState): { status: Status; key: string } {
  switch (state) {
    case "waiting":
      return { status: "Needs you", key: "status.needs_you" };
    case "failed":
      return { status: "Failed", key: "status.failed" };
    case "starting":
    case "running":
      return { status: "Running", key: "status.running" };
    case "paused":
    case "rate_limited":
      return { status: "Paused", key: "status.paused" };
    case "queued":
      return { status: "Queued", key: "status.queued" };
    case "succeeded":
    case "handed_off":
      return { status: "Done", key: "status.done" };
    case "cancelled":
      // A stopped run is over, like Done, but it did not finish its work: the neutral Skipped look.
      return { status: "Skipped", key: "run.state.cancelled" };
  }
}

export const isActive = (run: Run): boolean =>
  ["queued", "starting", "running", "waiting", "paused", "rate_limited"].includes(run.state);
export const isLive = (run: Run): boolean =>
  ["queued", "starting", "running", "waiting", "rate_limited"].includes(run.state);

/** Costs are dollars, written the same way in both languages and kept left to right. */
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatCost = (costUsd: number): string => usd.format(costUsd);

/** 24-hour time in the UI language (Western digits). */
export function formatTime(iso: string, intl: string): string {
  return new Intl.DateTimeFormat(intl, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** Elapsed time as m:ss or h:mm:ss. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return h > 0 ? `${String(h)}:${pad(m)}:${pad(s)}` : `${String(m)}:${pad(s)}`;
}
