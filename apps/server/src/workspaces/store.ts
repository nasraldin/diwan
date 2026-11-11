import { PresetId, Workspace } from "@diwan/contracts";
import { asc } from "drizzle-orm";

import type { Database, Executor } from "../db/client.js";
import { workspaces } from "../db/schema.js";

type Row = typeof workspaces.$inferSelect;

const toWorkspace = (row: Row): Workspace =>
  Workspace.parse({
    id: row.id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    defaultPresetId: PresetId.parse(row.defaultPresetId),
    archivedAt: row.archivedAt === null ? null : row.archivedAt.toISOString(),
  });

/** The `workspaces` table (docs/04 Workspace). */
export class WorkspaceStore {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async list(tx: Executor = this.db): Promise<Workspace[]> {
    const rows = await tx.select().from(workspaces).orderBy(asc(workspaces.createdAt));
    return rows.map(toWorkspace);
  }

  /**
   * Inserts a workspace; null when another one has the same name, ignoring case (the unique
   * index decides, so two creates at once cannot both win).
   */
  async insert(
    values: Omit<Workspace, "archivedAt">,
    at: Date,
    tx: Executor = this.db,
  ): Promise<Workspace | null> {
    const [row] = await tx
      .insert(workspaces)
      .values({ ...values, createdAt: at })
      .onConflictDoNothing()
      .returning();
    return row === undefined ? null : toWorkspace(row);
  }
}
