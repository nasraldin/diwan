import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

/** Autonomy presets (docs/07 §8). */
export const PresetId = publish(z.enum(["supervised", "balanced", "autopilot"]), "PresetId");
export type PresetId = z.infer<typeof PresetId>;

/**
 * The workspace colours: the library's `tile/*` tokens (Figma *Colour Swatch*). A list that
 * grows (docs/04 §5): clients must handle a value they do not know.
 */
export const WorkspaceColor = publish(
  z.enum([
    "tile/indigo",
    "tile/green",
    "tile/orange",
    "tile/red",
    "tile/teal",
    "tile/blue",
    "tile/gray",
  ]),
  "WorkspaceColor",
  { extensible: true },
);
export type WorkspaceColor = z.infer<typeof WorkspaceColor>;

/**
 * The icons a workspace can have: the S12 B3 icon picker (Figma *Icon Cell*). A list that
 * grows (docs/04 §5).
 */
export const WorkspaceIcon = publish(
  z.enum(["Home", "Board", "Folder", "Rocket", "Sparkle", "Terminal"]),
  "WorkspaceIcon",
  { extensible: true },
);
export type WorkspaceIcon = z.infer<typeof WorkspaceIcon>;

/**
 * A workspace name: what the sidebar and the folder `~/Moca Studio/<Workspace>` show. NFC, 1–40
 * characters, and safe as a folder name on macOS and Linux: no `/`, `\`, `:`, control
 * characters, and no leading dot (no hidden folder, no `.` or `..`).
 */
export const WorkspaceName = z
  .string()
  .trim()
  .normalize("NFC")
  .min(1, M.workspaceName)
  .max(40, M.workspaceName)
  // eslint-disable-next-line no-control-regex -- control characters are what it refuses
  .regex(/^(?!\.)[^/\\:\u0000-\u001f\u007f]+$/u, M.workspaceName);

/** Top-level grouping (Work, Home) with its own defaults. */
export const Workspace = publish(
  z.object({
    id: Id,
    name: WorkspaceName,
    color: WorkspaceColor,
    icon: WorkspaceIcon,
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
