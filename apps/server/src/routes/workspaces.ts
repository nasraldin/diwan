import { randomUUID } from "node:crypto";

import { createWorkspace, listWorkspaces } from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import type { AuthStore } from "../auth/store.js";
import { withAuthTransaction } from "../auth/transaction.js";
import type { EventLog } from "../events/log.js";
import { registerRoute } from "../http/route.js";
import type { WorkspaceStore } from "../workspaces/store.js";

export interface WorkspaceRouteOptions {
  store: WorkspaceStore;
  eventLog: EventLog;
  /** Rechecks the caller's session under its locks before the write commits. */
  auth: AuthStore;
  now: () => Date;
}

const exists = { code: "workspace_exists" as const, issues: [], retryAfterSeconds: null };

/** Workspaces: list them, create one (first run B3). */
export function registerWorkspaceRoutes(
  app: FastifyInstance,
  options: WorkspaceRouteOptions,
): void {
  const { store, eventLog, now } = options;

  registerRoute(app, listWorkspaces, async () => ({
    status: 200,
    body: { workspaces: await store.list() },
  }));

  registerRoute(app, createWorkspace, async ({ auth, body }) => {
    // The row and its event commit together, and only for a session still valid at commit.
    const created = await withAuthTransaction(options.auth, auth, now, async (tx) => {
      const workspace = await store.insert({ id: randomUUID(), ...body }, now(), tx);
      if (workspace !== null) {
        await eventLog.append([{ type: "workspace.updated", payload: workspace }], tx);
      }
      return workspace;
    });
    if (created === null) return { status: 409, body: exists };
    return { status: 201, body: created };
  });
}
