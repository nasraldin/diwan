import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { Id, Usd } from "../primitives.js";
import { publish } from "../registry.js";

/** Project key: 2–5 capitals or digits, starting with a letter (`AJR`). */
export const ProjectKey = publish(
  z.string().regex(/^[A-Z][A-Z0-9]{1,4}$/, M.projectKey),
  "ProjectKey",
);
export type ProjectKey = z.infer<typeof ProjectKey>;

/** Work item key: project key and number (`AJR-142`). */
export const WorkItemKey = publish(
  z.string().regex(/^[A-Z][A-Z0-9]{1,4}-[1-9]\d*$/, M.workItemKey),
  "WorkItemKey",
);
export type WorkItemKey = z.infer<typeof WorkItemKey>;

export const WorkItemType = publish(z.enum(["epic", "story", "task", "bug"]), "WorkItemType");
export type WorkItemType = z.infer<typeof WorkItemType>;

/** Board columns in order (docs/05 §1, state machine docs/04 §3.1). */
export const BoardColumn = publish(
  z.enum(["backlog", "ready", "in_progress", "review", "qa", "awaiting_you", "done"]),
  "BoardColumn",
);
export type BoardColumn = z.infer<typeof BoardColumn>;

export const Priority = publish(z.enum(["P0", "P1", "P2", "P3"]), "Priority");
export type Priority = z.infer<typeof Priority>;

/** `L` must be split before Ready. */
export const WorkItemSize = publish(z.enum(["S", "M", "L"]), "WorkItemSize");
export type WorkItemSize = z.infer<typeof WorkItemSize>;

export const AcceptanceCriterion = publish(
  z.object({
    id: Id,
    text: z.string().trim().min(1),
    evidence: z
      .string()
      .min(1)
      .nullable()
      .default(null)
      .describe("Link to a test, log or screenshot"),
  }),
  "AcceptanceCriterion",
);
export type AcceptanceCriterion = z.infer<typeof AcceptanceCriterion>;

/** Derived flags (docs/04 §4). */
export const WorkItemFlags = publish(
  z.object({ blocked: z.boolean(), needsYou: z.boolean(), failed: z.boolean() }),
  "WorkItemFlags",
);
export type WorkItemFlags = z.infer<typeof WorkItemFlags>;

export const WorkItem = publish(
  z.object({
    id: Id,
    projectId: Id,
    key: WorkItemKey,
    type: WorkItemType,
    title: z.string().trim().min(1),
    description: z.string().describe("Markdown"),
    acceptanceCriteria: z.array(AcceptanceCriterion),
    labels: z.array(z.string().min(1)),
    priority: Priority,
    size: WorkItemSize,
    parentId: Id.nullable().default(null),
    dependsOn: z.array(Id),
    column: BoardColumn,
    assignedProfileId: Id.nullable().default(null),
    branch: z.string().min(1).nullable().default(null),
    prNumber: z.int().positive().nullable().default(null),
    flags: WorkItemFlags,
    cost: Usd.describe("Sum of runs, USD"),
  }),
  "WorkItem",
);
export type WorkItem = z.infer<typeof WorkItem>;
