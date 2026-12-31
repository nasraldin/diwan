import { z } from "zod";

import type { PresetId } from "./entities/workspace.js";
import type { Risk } from "./primitives.js";
import { publish } from "./registry.js";

/** Autonomy mode of an action (docs/07 §3). */
export const AutonomyMode = publish(z.enum(["off", "ask", "notify", "auto"]), "AutonomyMode");
export type AutonomyMode = z.infer<typeof AutonomyMode>;

/** Catalogued actions, v1 (docs/07 §4). */
export const ActionId = publish(
  z.enum([
    "agent.run.start",
    "agent.run.resume_after_limit",
    "provider.fallback",
    "provider.use_paid_api",
    "budget.exceed",
    "plan.apply",
    "shell.exec",
    "shell.network",
    "deps.add",
    "files.write.sensitive",
    "files.delete",
    "git.push",
    "ci.run",
    "git.force_push",
    "git.pr.open",
    "git.merge",
    "deploy.staging",
    "deploy.production",
    "secrets.read",
    "policy.change",
    "task.create",
    "project.create",
    "repo.create",
    "repo.protect",
    "repo.settings.change",
    "repo.delete",
    "assistant.act",
    "assistant.run_command",
    "language.change",
  ]),
  "ActionId",
  { extensible: true },
);
export type ActionId = z.infer<typeof ActionId>;

/** Default of one action under the Balanced preset. */
export interface ActionDefault {
  mode: AutonomyMode;
  /** Locked at Global: lower scopes cannot override it. */
  lockedAtGlobal: boolean;
}

/** How strict a mode is: `auto` < `notify` < `ask` < `off`. */
export const MODE_STRICTNESS: Readonly<Record<AutonomyMode, number>> = Object.freeze({
  auto: 0,
  notify: 1,
  ask: 2,
  off: 3,
});

export interface ActionCatalogEntry extends ActionDefault {
  id: ActionId;
  /**
   * Baseline risk of the action (docs/07 §6). The context can raise it, never lower it.
   * The default-branch variant of `git.merge` carries its own.
   */
  risk: Risk;
  /**
   * The loosest mode the action may ever have (docs/07 §4). An action with a floor is always
   * locked at Global and can only be Ask or Off (`policy.change`, `language.change`).
   */
  minimumMode?: AutonomyMode;
  /** Different default when the target branch is the repository's default branch. */
  onDefaultBranch?: ActionDefault & { risk: Risk; minimumMode: AutonomyMode };
  /** The owner must type the target's name to confirm. */
  requiresTypedConfirmation?: boolean;
}

const entry = (
  id: ActionId,
  mode: AutonomyMode,
  risk: Risk,
  extra: Partial<Omit<ActionCatalogEntry, "id" | "mode" | "risk">> = {},
): ActionCatalogEntry => {
  const built: ActionCatalogEntry = { id, mode, risk, lockedAtGlobal: false, ...extra };
  if (built.onDefaultBranch !== undefined) Object.freeze(built.onDefaultBranch);
  return Object.freeze(built);
};

/**
 * Default modes and locks (docs/07 §4). A new action gets its row here, with `ask` until it is
 * configured; an id with no row is refused (Off), see {@link defaultForAction}.
 */
export const actionCatalog: readonly ActionCatalogEntry[] = Object.freeze([
  entry("agent.run.start", "auto", "low"),
  entry("agent.run.resume_after_limit", "notify", "low"),
  entry("provider.fallback", "notify", "low"),
  entry("provider.use_paid_api", "ask", "medium"),
  entry("budget.exceed", "ask", "medium"),
  entry("plan.apply", "ask", "medium"),
  entry("shell.exec", "ask", "medium"),
  entry("shell.network", "ask", "medium"),
  entry("deps.add", "ask", "medium"),
  entry("files.write.sensitive", "ask", "high"),
  entry("files.delete", "notify", "medium"),
  entry("git.push", "auto", "low"),
  entry("ci.run", "auto", "low"),
  entry("git.force_push", "off", "high", { lockedAtGlobal: true }),
  entry("git.pr.open", "notify", "low"),
  entry("git.merge", "notify", "medium", {
    onDefaultBranch: { mode: "ask", lockedAtGlobal: true, risk: "high", minimumMode: "ask" },
  }),
  entry("deploy.staging", "notify", "medium"),
  entry("deploy.production", "ask", "high", { lockedAtGlobal: true, minimumMode: "ask" }),
  entry("secrets.read", "off", "high", { lockedAtGlobal: true }),
  entry("policy.change", "ask", "high", { lockedAtGlobal: true, minimumMode: "ask" }),
  entry("task.create", "notify", "low"),
  entry("project.create", "ask", "medium"),
  entry("repo.create", "ask", "medium"),
  entry("repo.protect", "auto", "low"),
  entry("repo.settings.change", "ask", "medium"),
  entry("repo.delete", "ask", "high", { lockedAtGlobal: true, requiresTypedConfirmation: true }),
  entry("assistant.act", "ask", "low"),
  entry("assistant.run_command", "ask", "medium"),
  entry("language.change", "ask", "high", { lockedAtGlobal: true, minimumMode: "ask" }),
]);

/**
 * What an id that is not in the catalog gets: refused (Off), never guessed (docs/07 §4). The
 * policy engine refuses it the same way (`unknown_action`).
 */
export const UNKNOWN_ACTION_DEFAULT: ActionDefault = Object.freeze({
  mode: "off",
  lockedAtGlobal: false,
});

/** Looks up the catalog default for `id`, honouring the default-branch override. */
export function defaultForAction(
  id: string,
  options: { onDefaultBranch?: boolean } = {},
): ActionDefault {
  const found = actionCatalog.find((candidate) => candidate.id === id);
  if (found === undefined) return { ...UNKNOWN_ACTION_DEFAULT };
  const chosen =
    options.onDefaultBranch !== false && found.onDefaultBranch !== undefined
      ? found.onDefaultBranch
      : found;
  // A fresh object: callers may change it without touching the shared catalog.
  return { mode: chosen.mode, lockedAtGlobal: chosen.lockedAtGlobal };
}

/** The catalog entry of `id`, or `undefined` when the action is not catalogued. */
export function catalogEntry(id: string): ActionCatalogEntry | undefined {
  return actionCatalog.find((candidate) => candidate.id === id);
}

const SUPERVISED: Readonly<Record<AutonomyMode, AutonomyMode>> = {
  auto: "ask",
  notify: "ask",
  ask: "ask",
  off: "off",
};

const AUTOPILOT: Readonly<Record<AutonomyMode, AutonomyMode>> = {
  auto: "auto",
  notify: "auto",
  ask: "notify",
  off: "off",
};

/**
 * The mode of `id` under a preset (docs/07 §8). Balanced is the catalog default. Supervised
 * makes every action Ask; Autopilot moves Ask to Notify and Notify to Auto. An action locked at
 * Global, and Off, are the same in every preset.
 */
export function presetMode(
  id: string,
  preset: PresetId,
  options: { onDefaultBranch?: boolean } = {},
): AutonomyMode {
  const { mode, lockedAtGlobal } = defaultForAction(id, options);
  if (lockedAtGlobal || preset === "balanced") return mode;
  return (preset === "supervised" ? SUPERVISED : AUTOPILOT)[mode];
}
