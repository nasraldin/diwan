import type { ProviderAccount, Runner, RunnerTool } from "@diwan/contracts";
import { brand } from "@diwan/contracts/brand";
import type { ChecklistItemState } from "@diwan/ui";

/**
 * The S14 setup checklist (docs/17 §5), worked out from what the node reports. Each item is
 * done when its data is there, so a second workspace shows the shared machines and accounts
 * already ticked. Code hosts, the first project and the phone need parts Diwan does not have
 * yet, so they stay locked and say why.
 */
export type SetupItemId = "machine" | "machines" | "accounts" | "hosts" | "project" | "mobile";

export interface SetupItem {
  id: SetupItemId;
  /** 1 to 6, the order on screen. */
  step: number;
  state: ChecklistItemState;
  /** C6 is optional and does not count towards the time left. */
  optional: boolean;
}

/** About two minutes for each required step still to do (Figma: "0 of 6 · about 10 minutes"). */
export const MINUTES_PER_STEP = 2;

const ORDER: readonly SetupItemId[] = [
  "machine",
  "machines",
  "accounts",
  "hosts",
  "project",
  "mobile",
];

/** Not built yet: no code host connections, projects or phone pairing in the node. */
const UNAVAILABLE: ReadonlySet<SetupItemId> = new Set(["hosts", "project", "mobile"]);

/** The machine C1 describes: the first one whose tool scan came back, a Mac first. */
export function scannedMachine(runners: readonly Runner[]): Runner | null {
  const scanned = runners.filter((runner) => runner.tools.length > 0);
  return scanned.find((runner) => runner.os === "macos") ?? scanned[0] ?? null;
}

/** The C1 table rows: the agents and Git, the tools a run needs. */
export function setupTools(runner: Runner): RunnerTool[] {
  return runner.tools.filter((tool) => tool.kind === "agent" || tool.kind === "git");
}

/** What the owner types on the new machine: the node's own enrolment command. */
export function enrollCommand(serverUrl: string, token: string): string {
  return `${brand.slug} runner enroll --server ${serverUrl} --token ${token}`;
}

/** "14:32": what is left of a code, never below zero. */
export function countdown(msLeft: number): string {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)}:${String(seconds % 60).padStart(2, "0")}`;
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "2 hours ago" in the page's language, for when an offline machine was last heard from. */
export function lastSeen(at: string, now: number, intl: string): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(at)) / 1000));
  const format = new Intl.RelativeTimeFormat(intl, { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return format.format(-Math.floor(seconds / size), unit);
  }
  return format.format(0, "second");
}

function isDone(
  id: SetupItemId,
  runners: readonly Runner[],
  accounts: readonly ProviderAccount[],
): boolean {
  switch (id) {
    case "machine":
      return scannedMachine(runners) !== null;
    case "machines":
      return runners.length > 0;
    case "accounts":
      return accounts.some((account) => account.state === "active");
    case "hosts":
    case "project":
    case "mobile":
      return false;
  }
}

export interface SetupChecklist {
  items: SetupItem[];
  completed: number;
  total: number;
  /** Required steps that can be done now and are not done yet, times two minutes. */
  minutesLeft: number;
  /** Every step that can be done now is done: the overview becomes the dashboard. */
  complete: boolean;
  /** The first step to do, opened by default; null once complete. */
  active: SetupItemId | null;
}

export function setupChecklist(
  runners: readonly Runner[],
  accounts: readonly ProviderAccount[],
): SetupChecklist {
  const done = new Set<SetupItemId>();
  for (const id of ORDER) {
    if (UNAVAILABLE.has(id)) continue;
    if (!isDone(id, runners, accounts)) break;
    done.add(id);
  }
  const active = ORDER.find((id) => !done.has(id) && !UNAVAILABLE.has(id)) ?? null;
  const items = ORDER.map((id, index): SetupItem => {
    let state: ChecklistItemState = "pending";
    if (done.has(id)) state = "done";
    else if (UNAVAILABLE.has(id)) state = "locked";
    else if (id === active) state = "active";
    return { id, step: index + 1, state, optional: id === "mobile" };
  });
  const toDo = items.filter((item) => item.state === "active" || item.state === "pending");
  return {
    items,
    completed: done.size,
    total: ORDER.length,
    minutesLeft: toDo.filter((item) => !item.optional).length * MINUTES_PER_STEP,
    complete: active === null,
    active,
  };
}
