import { z } from "zod";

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

export interface ActionCatalogEntry extends ActionDefault {
  id: ActionId;
  /** Different default when the target branch is the repository's default branch. */
  onDefaultBranch?: ActionDefault;
  /** The owner must type the target's name to confirm. */
  requiresTypedConfirmation?: boolean;
}

const entry = (
  id: ActionId,
  mode: AutonomyMode,
  extra: Partial<Omit<ActionCatalogEntry, "id" | "mode">> = {},
): ActionCatalogEntry => {
  const built: ActionCatalogEntry = { id, mode, lockedAtGlobal: false, ...extra };
  if (built.onDefaultBranch !== undefined) Object.freeze(built.onDefaultBranch);
  return Object.freeze(built);
};

/**
 * Default modes and locks (docs/07 §4). Actions not listed here default to `ask`
 * until configured; see {@link defaultForAction}.
 */
export const actionCatalog: readonly ActionCatalogEntry[] = Object.freeze([
  entry("agent.run.start", "auto"),
  entry("agent.run.resume_after_limit", "notify"),
  entry("provider.fallback", "notify"),
  entry("provider.use_paid_api", "ask"),
  entry("budget.exceed", "ask"),
  entry("plan.apply", "ask"),
  entry("shell.exec", "ask"),
  entry("shell.network", "ask"),
  entry("deps.add", "ask"),
  entry("files.write.sensitive", "ask"),
  entry("files.delete", "notify"),
  entry("git.push", "auto"),
  entry("git.force_push", "off", { lockedAtGlobal: true }),
  entry("git.pr.open", "notify"),
  entry("git.merge", "notify", { onDefaultBranch: { mode: "ask", lockedAtGlobal: true } }),
  entry("deploy.staging", "notify"),
  entry("deploy.production", "ask", { lockedAtGlobal: true }),
  entry("secrets.read", "off", { lockedAtGlobal: true }),
  entry("policy.change", "ask", { lockedAtGlobal: true }),
  entry("task.create", "notify"),
  entry("project.create", "ask"),
  entry("repo.create", "ask"),
  entry("repo.protect", "auto"),
  entry("repo.settings.change", "ask"),
  entry("repo.delete", "ask", { lockedAtGlobal: true, requiresTypedConfirmation: true }),
  entry("assistant.act", "ask"),
  entry("assistant.run_command", "ask"),
]);

/** Default for actions that are not yet configured (docs/07 §4). */
export const UNCONFIGURED_ACTION_DEFAULT: ActionDefault = Object.freeze({
  mode: "ask",
  lockedAtGlobal: false,
});

/** Looks up the catalog default for `id`, honouring the default-branch override. */
export function defaultForAction(
  id: string,
  options: { onDefaultBranch?: boolean } = {},
): ActionDefault {
  const found = actionCatalog.find((candidate) => candidate.id === id);
  if (found === undefined) return { ...UNCONFIGURED_ACTION_DEFAULT };
  const chosen =
    options.onDefaultBranch === true && found.onDefaultBranch !== undefined
      ? found.onDefaultBranch
      : found;
  // A fresh object: callers may change it without touching the shared catalog.
  return { mode: chosen.mode, lockedAtGlobal: chosen.lockedAtGlobal };
}
