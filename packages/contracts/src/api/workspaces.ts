import { z } from "zod";

import {
  PresetId,
  Workspace,
  WorkspaceColor,
  WorkspaceIcon,
  WorkspaceName,
} from "../entities/workspace.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { commonErrors, ownerUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** First run B3 "Your first workspace" (and later, New workspace). */
export const CreateWorkspaceRequest = publish(
  z.strictObject({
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
