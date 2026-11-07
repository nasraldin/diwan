import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

/** Autonomy presets (docs/07 §8). */
export const PresetId = publish(z.enum(["supervised", "balanced", "autopilot"]), "PresetId");
export type PresetId = z.infer<typeof PresetId>;

/** Top-level grouping (Work, Home) with its own defaults. */
export const Workspace = publish(
  z.object({
    id: Id,
    name: z.string().trim().min(1),
    color: z.string().min(1).describe("Design token name"),
    icon: z.string().min(1).describe("Icon name from the Figma library"),
    defaultPresetId: PresetId,
    archivedAt: Timestamp.nullable().default(null),
  }),
  "Workspace",
);
export type Workspace = z.infer<typeof Workspace>;

export const SetupItemId = publish(z.enum(["C1", "C2", "C3", "C4", "C5", "C6"]), "SetupItemId");
export type SetupItemId = z.infer<typeof SetupItemId>;

export const SetupItemState = publish(
  z.enum(["pending", "active", "done", "skipped", "locked"]),
  "SetupItemState",
);
export type SetupItemState = z.infer<typeof SetupItemState>;

export const SetupItem = publish(
  z.object({
    id: SetupItemId,
    state: SetupItemState,
    completedAt: Timestamp.nullable().default(null),
  }),
  "SetupItem",
);
export type SetupItem = z.infer<typeof SetupItem>;

/** Resumable workspace setup, items C1–C6 (docs/17). */
export const SetupChecklist = publish(
  z.object({
    workspaceId: Id,
    items: z
      .array(SetupItem)
      .length(6)
      .refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
        message: M.setupItemsUnique,
      }),
  }),
  "SetupChecklist",
);
export type SetupChecklist = z.infer<typeof SetupChecklist>;
