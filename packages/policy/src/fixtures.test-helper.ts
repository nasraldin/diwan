import type { ActionId, AutonomyMode, PolicyConditions, ScopeLevel } from "@diwan/contracts";
import { createI18n } from "@diwan/i18n";

import type { Translate } from "./explain.js";

export const WORKSPACE = "00000000-0000-4000-8000-0000000000a1";
export const PROJECT = "00000000-0000-4000-8000-0000000000b1";
export const OTHER_PROJECT = "00000000-0000-4000-8000-0000000000b2";
export const PROFILE = "00000000-0000-4000-8000-0000000000c1";
export const WORK_ITEM = "00000000-0000-4000-8000-0000000000d1";
export const RUN = "00000000-0000-4000-8000-0000000000e1";

export const REF_IDS: Readonly<Record<ScopeLevel, string | null>> = {
  global: null,
  workspace: WORKSPACE,
  project: PROJECT,
  agentProfile: PROFILE,
  workItem: WORK_ITEM,
  run: RUN,
};

/** A context for an action inside a run, with every scope level present. */
export const fullContext = (facts: Record<string, unknown> = {}): Record<string, unknown> => ({
  scope: {
    workspaceId: WORKSPACE,
    projectId: PROJECT,
    agentProfileId: PROFILE,
    workItemId: WORK_ITEM,
    runId: RUN,
  },
  now: "2026-11-09T10:00:00Z",
  timeZone: "Asia/Dubai",
  ...facts,
});

/** A context at project level: Global → Workspace → Project, as `diwan config explain --project`. */
export const projectContext = (facts: Record<string, unknown> = {}): Record<string, unknown> => ({
  scope: { workspaceId: WORKSPACE, projectId: PROJECT },
  now: "2026-11-09T10:00:00Z",
  timeZone: "Asia/Dubai",
  ...facts,
});

let counter = 0;

/** A policy rule as stored; ids are deterministic per call order within a test file. */
export function rule(
  action: ActionId,
  level: ScopeLevel,
  mode: AutonomyMode,
  options: {
    id?: string;
    locked?: boolean;
    conditions?: PolicyConditions;
    createdBy?: "user" | "approval:allowAlways";
    createdAt?: string;
    refId?: string | null;
    requireReview?: string[];
    perTaskUsd?: number | null;
  } = {},
): Record<string, unknown> {
  counter += 1;
  return {
    id: options.id ?? `00000000-0000-4000-9000-${counter.toString(16).padStart(12, "0")}`,
    scope: { level, refId: options.refId === undefined ? REF_IDS[level] : options.refId },
    action,
    conditions: options.conditions ?? {},
    mode,
    requireReview: options.requireReview ?? [],
    perTaskUsd: options.perTaskUsd ?? null,
    locked: options.locked ?? false,
    version: 1,
    createdBy: options.createdBy ?? "user",
    createdAt: options.createdAt ?? "2026-10-29T08:00:00Z",
  };
}

/** `t` for one language, from the real catalogs. */
export async function translator(locale: "en" | "ar"): Promise<Translate> {
  const i18n = await createI18n(locale);
  return (key, values) => (values === undefined ? i18n.t(key) : i18n.t(key, { ...values }));
}
