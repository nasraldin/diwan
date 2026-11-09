import { z } from "zod";

import { PresetId, Workspace } from "../entities/workspace.js";
import { ValidationMessage as M } from "../messages.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { commonErrors, ownerUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** The workspace colours: the library's `tile/*` tokens (Figma *Colour Swatch*). */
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
);
export type WorkspaceColor = z.infer<typeof WorkspaceColor>;

/** The icons a workspace can have: the S12 B3 icon picker (Figma *Icon Cell*). */
export const WorkspaceIcon = publish(
  z.enum(["Home", "Board", "Folder", "Rocket", "Sparkle", "Terminal"]),
  "WorkspaceIcon",
);
export type WorkspaceIcon = z.infer<typeof WorkspaceIcon>;

/**
 * A workspace name: what the sidebar and the folder `~/Diwan/<Workspace>` show. NFC, 1–40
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

/** First run B3 "Your first workspace" (and later, New workspace). */
export const CreateWorkspaceRequest = publish(
  z.object({
    name: WorkspaceName,
    color: WorkspaceColor,
    icon: WorkspaceIcon,
    defaultPresetId: PresetId,
  }),
  "CreateWorkspaceRequest",
);
export type CreateWorkspaceRequest = z.infer<typeof CreateWorkspaceRequest>;

export const WorkspaceList = publish(z.object({ workspaces: z.array(Workspace) }), "WorkspaceList");
export type WorkspaceList = z.infer<typeof WorkspaceList>;

const tags = ["workspaces"] as const;

export const listWorkspaces = defineRoute({
  operationId: "listWorkspaces",
  method: "GET",
  path: "/v1/workspaces",
  summary: "The owner's workspaces, oldest first",
  description: "Archived workspaces included (archivedAt set). Empty until first run B3.",
  tags,
  auth: "owner",
  responses: {
    200: { description: "Workspaces", schema: WorkspaceList },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});

export const createWorkspace = defineRoute({
  operationId: "createWorkspace",
  method: "POST",
  path: "/v1/workspaces",
  summary: "Create a workspace",
  description:
    "Publishes workspace.updated. Names are unique, ignoring case, because each workspace has its own folder.",
  tags,
  auth: "owner",
  body: CreateWorkspaceRequest,
  responses: {
    201: { description: "The new workspace", schema: Workspace },
    ...commonErrors,
    ...ownerUnauthorized,
    409: { description: "A workspace has this name already (workspace_exists)", schema: ApiError },
  },
});
