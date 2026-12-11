import type { Provider, Run, RunState } from "@diwan/contracts";
import type { AvatarProvider, RunRowProps, Status } from "@diwan/ui";

/**
 * How runs read on screen: the pure mappings shared by Home and the Run view. Product names
 * stay Latin in both languages (docs/19 §4).
 */

/** The greeting follows the time of day where the owner is. */
export function greetingKey(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "home.greeting.morning";
  if (hour < 18) return "home.greeting.afternoon";
  return "home.greeting.evening";
}

const TOOL_NAMES: Readonly<Record<string, string>> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  opencode: "opencode",
  "gemini-cli": "Gemini CLI",
  git: "Git",
  gh: "GitHub CLI",
  glab: "glab",
  node: "Node.js",
  pnpm: "pnpm",
  python: "Python",
  dotnet: ".NET",
  swift: "Swift",
};

/** A scanned tool's product name; a tool a newer runner reports shows as it is named. */
export function toolLabel(name: string): string {
  return TOOL_NAMES[name] ?? name;
}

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

/** The agent an account signs in to, from its structured provider (never its label). */
export function agentOfProvider(provider: Provider): { provider: AvatarProvider; name: string } {
  switch (provider) {
    case "claude":
      return agentOf("claude-code");
    case "codex":
      return agentOf("codex");
    case "gemini":
      return agentOf("gemini-cli");
    case "opencode":
      return agentOf("opencode");
    default:
      return { provider: "System", name: provider };
  }
}

/**
 * Failure codes of run `error` events (docs/03 §2.5) the desktop has its own text for, in
 * `run.error.<camelCase code>`. Any other code, and errors without one, read as
 * `run.error.unknown` with the original English under Details.
 */
export const KNOWN_RUN_ERRORS = [
  "OUTBOX_FULL_PAUSED",
  "OUTBOX_FULL",
  "ADAPTER_FAILED",
  "CLEANUP_FAILED",
  "CLEANUP_TIMEOUT",
  "PROCESS_GROUP",
  "LOG_FAILED",
  "NO_FINISH",
  "HANDOFF_MISSING",
  "CHECKPOINT_FAILED",
  "RUNNER_RESTARTED",
  "RUNNER_FAILED",
  "GIT_REFUSED",
  "GIT_CHANGED",
  "USAGE_OUT_OF_RANGE",
] as const;

/** The catalog key for a run error's code, or null when the desktop has no text for it. */
export function runErrorKey(code: string | null | undefined): string | null {
  if (
    code === null ||
    code === undefined ||
    !(KNOWN_RUN_ERRORS as readonly string[]).includes(code)
  )
    return null;
  const [first = "", ...rest] = code.toLowerCase().split("_");
  return `run.error.${first}${rest.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("")}`;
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

/** Lists distinguish a run waiting for input from one that has yet to start. */
export function runRowState(state: RunState): RunRowProps["state"] {
  switch (state) {
    case "paused":
    case "rate_limited":
      return "Paused";
    case "waiting":
      return "Waiting";
    case "queued":
    case "starting":
      return "Queued";
    case "cancelled":
    case "failed":
    case "handed_off":
    case "running":
    case "succeeded":
      return "Running";
  }
}

export const isActive = (run: Run): boolean =>
  ["queued", "starting", "running", "waiting", "paused", "rate_limited"].includes(run.state);
export const isLive = (run: Run): boolean =>
  ["queued", "starting", "running", "waiting", "rate_limited"].includes(run.state);

/** Waiting runs come from the active list. Terminal failures come from recent history. */
export function needsAttention<T extends Pick<Run, "id" | "state">>(
  active: readonly T[],
  recent: readonly T[],
): T[] {
  const activeIds = new Set(active.map(({ id }) => id));
  return [
    ...active.filter(({ state }) => state === "waiting"),
    ...recent.filter(({ id, state }) => state === "failed" && !activeIds.has(id)),
  ];
}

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
