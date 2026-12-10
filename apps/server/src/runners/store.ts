import { randomUUID } from "node:crypto";

import {
  type Provider,
  ProviderAccount,
  type ProviderAccountRecord,
  type ProviderAccountState,
  Runner,
  type RunnerAdapter,
  type RunnerOs,
  RunnerTool,
  type RunnerToolName,
} from "@diwan/contracts";
import { and, asc, eq, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "../db/client.js";
import { events, providerAccounts, runnerEnrollments, runnerRuns, runners } from "../db/schema.js";

type RunnerRow = typeof runners.$inferSelect;
type AccountRow = typeof providerAccounts.$inferSelect;

/** A runner as the server keeps it: the public view plus its key and revocation. */
export interface RunnerRecord extends Runner {
  publicKey: string;
  runnerVersion: string | null;
  revokedAt: string | null;
}

/** The default home folder until a runner's first hello says where it put its own. */
export const DEFAULT_HOME_FOLDER = "~/Diwan";

/**
 * Which provider each signed-in agent CLI is an implicit account for (docs/06 §2a). Tools not
 * listed here (git, helpers, runtimes) never become accounts.
 */
export const LOCAL_CLI_PROVIDERS: Partial<Record<RunnerToolName, Provider>> = {
  "claude-code": "claude",
  codex: "codex",
  opencode: "opencode",
  "gemini-cli": "gemini",
};

const iso = (date: Date | null): string | null => (date === null ? null : date.toISOString());

const toRecord = (row: RunnerRow): RunnerRecord => ({
  ...Runner.parse({
    id: row.id,
    name: row.name,
    os: row.os,
    homeFolder: row.homeFolder,
    tools: row.tools,
    adapters: row.adapters,
    maxConcurrency: row.maxConcurrency,
    // Workspace assignment (C2) is not stored yet: a runner serves no workspace until then.
    workspaces: [],
    state: row.state,
    lastHeartbeatAt: iso(row.lastHeartbeatAt),
  }),
  publicKey: row.publicKey,
  runnerVersion: row.runnerVersion,
  revokedAt: iso(row.revokedAt),
});

/** The public view: drops the key and revocation. */
export const toRunner = (record: RunnerRecord): Runner => Runner.parse(record);

const toAccountRecord = (row: AccountRow): ProviderAccountRecord & { tool: string | null } => ({
  ...ProviderAccount.parse({
    id: row.id,
    provider: row.provider,
    kind: row.kind,
    label: row.label,
    state: row.state,
    resetAt: iso(row.resetAt),
    limits: row.limits,
    runnerId: row.runnerId,
  }),
  secretRef: row.secretRef,
  tool: row.tool,
});

/** The fields a hello or scan updates. */
export interface RunnerCapabilities {
  name: string;
  os: RunnerOs;
  homeFolder: string;
  maxConcurrency: number;
  tools: readonly RunnerTool[];
  adapters: readonly RunnerAdapter[];
  runnerVersion: string;
}

/** Runners, their enrollment tokens and connect challenges, their runs and implicit accounts. */
export class RunnerStore {
  readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  transaction<T>(work: (tx: Executor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  async insertEnrollment(
    values: { id: string; tokenHash: string; expiresAt: Date; deviceId: string },
    now: Date,
    tx: Executor = this.db,
  ): Promise<void> {
    // Expired, unused tokens are worthless; keep the table small.
    await tx
      .delete(runnerEnrollments)
      .where(and(lt(runnerEnrollments.expiresAt, now), isNull(runnerEnrollments.usedAt)));
    await tx.insert(runnerEnrollments).values(values);
  }

  /**
   * Uses up an enrollment token and creates the runner, atomically. Null when the token is
   * unknown, used or expired at `now`.
   */
  enroll(
    tokenHash: string,
    now: Date,
    runner: { name: string; os: RunnerOs; publicKey: string },
  ): Promise<RunnerRecord | null> {
    return this.db.transaction(async (tx) => {
      const [enrollment] = await tx
        .select()
        .from(runnerEnrollments)
        .where(eq(runnerEnrollments.tokenHash, tokenHash))
        .for("update");
      if (enrollment?.usedAt !== null || enrollment.expiresAt.getTime() <= now.getTime()) {
        return null;
      }
      const id = randomUUID();
      const [row] = await tx
        .insert(runners)
        .values({ id, ...runner, homeFolder: DEFAULT_HOME_FOLDER })
        .returning();
      if (row === undefined) throw new Error("runner insert returned nothing");
      await tx
        .update(runnerEnrollments)
        .set({ usedAt: now, runnerId: id })
        .where(eq(runnerEnrollments.id, enrollment.id));
      return toRecord(row);
    });
  }

  async find(id: string, tx: Executor = this.db, lock = false): Promise<RunnerRecord | null> {
    const query = tx.select().from(runners).where(eq(runners.id, id));
    const [row] = lock ? await query.for("update") : await query;
    return row === undefined ? null : toRecord(row);
  }

  async list(): Promise<RunnerRecord[]> {
    const rows = await this.db
      .select()
      .from(runners)
      .where(isNull(runners.revokedAt))
      .orderBy(asc(runners.createdAt));
    return rows.map(toRecord);
  }

  async update(
    id: string,
    values: Partial<{
      name: string;
      os: RunnerOs;
      homeFolder: string;
      maxConcurrency: number;
      tools: readonly RunnerTool[];
      adapters: readonly RunnerAdapter[];
      runnerVersion: string;
      state: Runner["state"];
      lastHeartbeatAt: Date;
      revokedAt: Date;
    }>,
    tx: Executor = this.db,
  ): Promise<RunnerRecord | null> {
    const [row] = await tx
      .update(runners)
      .set({
        ...values,
        ...(values.tools === undefined ? {} : { tools: z.array(RunnerTool).parse(values.tools) }),
      })
      .where(eq(runners.id, id))
      .returning();
    return row === undefined ? null : toRecord(row);
  }

  /** Every runner still marked online; used to mark them offline when the server starts. */
  async markAllOffline(tx: Executor): Promise<RunnerRecord[]> {
    const rows = await tx
      .update(runners)
      .set({ state: "offline" })
      .where(eq(runners.state, "online"))
      .returning();
    return rows.map(toRecord);
  }

  async listLocalCliAccounts(
    runnerId: string,
    tx: Executor = this.db,
  ): Promise<(ProviderAccountRecord & { tool: string | null })[]> {
    const rows = await tx
      .select()
      .from(providerAccounts)
      .where(and(eq(providerAccounts.runnerId, runnerId), eq(providerAccounts.kind, "localCli")))
      .for("update");
    return rows.map(toAccountRecord);
  }

  async disableLocalCliAccounts(runnerId: string, tx: Executor): Promise<ProviderAccount[]> {
    const rows = await tx
      .update(providerAccounts)
      .set({ state: "disabled" })
      .where(
        and(
          eq(providerAccounts.runnerId, runnerId),
          eq(providerAccounts.kind, "localCli"),
          ne(providerAccounts.state, "disabled"),
        ),
      )
      .returning();
    return rows.map((row) => ProviderAccount.parse(toAccountRecord(row)));
  }

  async insertLocalCliAccount(
    values: { runnerId: string; tool: string; provider: Provider; label: string },
    tx: Executor,
  ): Promise<ProviderAccount> {
    const [row] = await tx
      .insert(providerAccounts)
      .values({
        id: randomUUID(),
        provider: values.provider,
        kind: "localCli",
        label: values.label,
        state: "active",
        // The CLI keeps its own credential on the machine; this names it, never holds it.
        secretRef: `localCli:${values.runnerId}/${values.tool}`,
        runnerId: values.runnerId,
        tool: values.tool,
      })
      .returning();
    if (row === undefined) throw new Error("account insert returned nothing");
    return ProviderAccount.parse(toAccountRecord(row));
  }

  async updateAccount(
    id: string,
    values: { state?: ProviderAccountState; label?: string },
    tx: Executor,
  ): Promise<ProviderAccount> {
    const [row] = await tx
      .update(providerAccounts)
      .set(values)
      .where(eq(providerAccounts.id, id))
      .returning();
    if (row === undefined) throw new Error("account disappeared");
    return ProviderAccount.parse(toAccountRecord(row));
  }

  /** One provider account, with the tool behind it when it is a `localCli` account. */
  async getAccount(id: string): Promise<(ProviderAccountRecord & { tool: string | null }) | null> {
    const [row] = await this.db.select().from(providerAccounts).where(eq(providerAccounts.id, id));
    return row === undefined ? null : toAccountRecord(row);
  }

  async listAccounts(): Promise<ProviderAccount[]> {
    const rows = await this.db
      .select()
      .from(providerAccounts)
      .orderBy(asc(providerAccounts.createdAt), asc(providerAccounts.id));
    return rows.map((row) => ProviderAccount.parse(toAccountRecord(row)));
  }

  /**
   * Records that a run was dispatched to a runner. A run belongs to one runner for good: false
   * when it was already dispatched to another.
   */
  async assignRun(runId: string, runnerId: string, adapter: string): Promise<boolean> {
    const rows = await this.db
      .insert(runnerRuns)
      .values({ runId, runnerId, adapter })
      .onConflictDoUpdate({
        target: runnerRuns.runId,
        // A no-op update so RETURNING gives the row whoever owns it.
        set: { runId: sql`${runnerRuns.runId}` },
      })
      .returning({ runnerId: runnerRuns.runnerId });
    return rows[0]?.runnerId === runnerId;
  }

  /** True once the run has stored events or ended: it must not be started again. */
  async runStarted(runId: string, tx: Executor = this.db): Promise<boolean> {
    const [run] = await tx
      .select({ endedAt: runnerRuns.endedAt })
      .from(runnerRuns)
      .where(eq(runnerRuns.runId, runId));
    if (run !== undefined && run.endedAt !== null) return true;
    const [event] = await tx
      .select({ seq: events.seq })
      .from(events)
      .where(eq(events.runId, runId))
      .limit(1);
    return event !== undefined;
  }

  /** Frees a run a runner refused, unless events of it were stored meanwhile. */
  async releaseRun(runId: string, runnerId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      if (await this.runStarted(runId, tx)) return;
      await tx
        .delete(runnerRuns)
        .where(and(eq(runnerRuns.runId, runId), eq(runnerRuns.runnerId, runnerId)));
    });
  }

  async runOwner(runId: string, tx: Executor = this.db): Promise<string | null> {
    const [row] = await tx
      .select({ runnerId: runnerRuns.runnerId })
      .from(runnerRuns)
      .where(eq(runnerRuns.runId, runId));
    return row?.runnerId ?? null;
  }

  async endRun(runId: string, at: Date, tx: Executor): Promise<void> {
    await tx
      .update(runnerRuns)
      .set({ endedAt: at })
      .where(and(eq(runnerRuns.runId, runId), isNull(runnerRuns.endedAt)));
  }
}
