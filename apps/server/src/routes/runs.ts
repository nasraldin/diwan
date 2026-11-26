import { randomUUID } from "node:crypto";
import { basename } from "node:path";

import {
  type ApiError,
  type Run,
  type RunSpec,
  type RunnerCommandError,
  ValidationMessage as M,
  getRun,
  listRunEvents,
  listRuns,
  pauseRun,
  resumeRun,
  startRun,
  stopRun,
} from "@repo/contracts";
import type { FastifyInstance } from "fastify";

import type { EventLog } from "../events/log.js";
import { registerRoute } from "../http/route.js";
import {
  RunOwnershipError,
  RunnerCommandFailedError,
  RunnerCommandTimeoutError,
  type RunnerHub,
  RunnerUnavailableError,
} from "../runners/hub.js";
import type { RunnerStore } from "../runners/store.js";
import { isEnded } from "../runs/projection.js";
import { type RunRecord, type RunStore, slugify } from "../runs/store.js";

export interface RunRouteOptions {
  runs: RunStore;
  runners: RunnerStore;
  hub: RunnerHub;
  eventLog: EventLog;
  now: () => Date;
}

/** A paused run resumes; a failed one is retried from its last checkpoint (S04 Retry). */
const RESUMABLE: ReadonlySet<string> = new Set(["paused", "failed"]);

const REFUSAL_MESSAGES: Record<RunnerCommandError["code"], string> = {
  at_capacity: M.runRefusedAtCapacity,
  unknown_adapter: M.runRefusedUnknownAdapter,
  unknown_run: M.runRefusedUnknownRun,
  invalid_run: M.runRefusedInvalidRun,
  worktree_failed: M.runRefusedWorktreeFailed,
  secret_missing: M.runRefusedSecretMissing,
  adapter_failed: M.runRefusedAdapterFailed,
  runner_failed: M.runRefusedRunnerFailed,
  run_not_ready: M.runRefusedRunNotReady,
  branch_exists: M.runRefusedBranchExists,
  git_unsupported: M.runRefusedGitUnsupported,
};

const apiError = (code: ApiError["code"], issues: ApiError["issues"] = []): ApiError => ({
  code,
  issues,
  retryAfterSeconds: null,
});

/** A runner failure as the documented answer: 409 refused, 502 not reachable; anything else throws. */
function runnerFailure(error: unknown): { status: 409 | 502; body: ApiError } {
  if (error instanceof RunnerCommandFailedError) {
    return {
      status: 409,
      body: apiError("run_refused", [
        { path: ["runner", error.error.code], message: REFUSAL_MESSAGES[error.error.code] },
      ]),
    };
  }
  if (
    error instanceof RunnerUnavailableError ||
    error instanceof RunnerCommandTimeoutError ||
    error instanceof RunOwnershipError
  ) {
    return { status: 502, body: apiError("runner_unavailable") };
  }
  throw error;
}

/** What a continuation picks up: a paused run, or a failed one being retried. */
type Continues = "paused" | "failed" | null;

const CONTINUE_PROMPT: Record<Exclude<Continues, null>, string> = {
  paused:
    "This continues a paused run on the same branch: read HANDOFF.md and carry on from its checkpoint.",
  failed:
    "This retries a run that failed, on the same branch: read HANDOFF.md and the last run's errors, fix what made it fail, then carry on from its checkpoint.",
};

/**
 * The runner's spec for a run record. A continuation reuses its branch and sandbox; a new run
 * asks for a new branch, so it never picks up another run's work.
 */
function specFor(record: RunRecord, continues: Continues): RunSpec {
  return {
    runId: record.run.id,
    adapter: record.run.adapter,
    providerAccountId: record.run.providerAccountId,
    workspace: record.workspace,
    project: record.project,
    taskKey: record.run.taskKey,
    slug: record.slug,
    baseBranch: "HEAD",
    prompt:
      continues === null ? record.prompt : `${record.prompt}\n\n${CONTINUE_PROMPT[continues]}`,
    secrets: [],
    folder: record.run.folder,
    newBranch: continues === null,
  };
}

/**
 * Runs (S01 Running now, S04): start a run on a local folder, read runs and their events, and
 * pause, resume or stop one. The machine does the work; these routes keep each run's row and
 * tell clients through `run.updated`.
 */
export function registerRunRoutes(app: FastifyInstance, options: RunRouteOptions): void {
  const { runs, runners, hub, eventLog, now } = options;

  /** Changes a run's state and publishes it, in one transaction. */
  const publishState = (
    id: string,
    state: Run["state"],
    ended: boolean,
    extra: Parameters<RunStore["setState"]>[4] = {},
  ) =>
    runs.transaction(async (tx) => {
      const record = await runs.setState(id, state, ended ? now() : null, tx, extra);
      await eventLog.append({ type: "run.updated", payload: record.run }, tx);
      return record.run;
    });

  /** Sends a new run to its machine; a refusal or an unreachable machine fails the run. */
  const dispatch = async (record: RunRecord, continues: Continues) => {
    try {
      await hub.startRun(record.run.runnerId, specFor(record, continues));
      return null;
    } catch (error) {
      const failure = runnerFailure(error);
      await publishState(record.run.id, "failed", true, { machineDone: true });
      return failure;
    }
  };

  /** True when the run's machine was removed from Moca Studio: it can never answer again. */
  const machineRevoked = async (runnerId: string) => {
    const runner = await runners.find(runnerId);
    return runner !== null && runner.revokedAt !== null;
  };

  /** The machine answered that it does not have the run (restarted or reset without it). */
  const machineLacks = (error: unknown) =>
    error instanceof RunnerCommandFailedError && error.error.code === "unknown_run";

  registerRoute(app, listRuns, async ({ query }) => ({
    status: 200,
    body: { runs: await runs.list(query.scope) },
  }));

  registerRoute(app, getRun, async ({ params }) => {
    const record = await runs.get(params.runId);
    return record === null
      ? { status: 404, body: apiError("not_found") }
      : { status: 200, body: record.run };
  });

  registerRoute(app, listRunEvents, async ({ params, query }) => {
    if ((await runs.get(params.runId)) === null)
      return { status: 404, body: apiError("not_found") };
    return { status: 200, body: await runs.listEvents(params.runId, query.after, query.limit) };
  });

  registerRoute(app, startRun, async ({ body }) => {
    const runner = await runners.find(body.runnerId);
    const account = runner === null ? null : await runners.getAccount(body.providerAccountId);
    if (
      runner === null ||
      account?.kind !== "localCli" ||
      account.runnerId !== runner.id ||
      account.tool === null ||
      account.state === "disabled"
    ) {
      return { status: 404, body: apiError("not_found") };
    }
    const tool = account.tool;
    const record = await runs.transaction(async (tx) => {
      const created = await runs.create(
        {
          id: randomUUID(),
          runnerId: runner.id,
          providerAccountId: account.id,
          adapter: tool,
          taskKey: null,
          title: body.title,
          slug: slugify(body.title, "run"),
          workspace: "local",
          project: slugify(basename(body.folder), "folder"),
          folder: body.folder,
          prompt: body.prompt,
          handoffFrom: null,
        },
        tx,
      );
      await eventLog.append({ type: "run.updated", payload: created.run }, tx);
      return created;
    });
    const failure = await dispatch(record, null);
    if (failure !== null) return failure;
    return { status: 201, body: (await runs.get(record.run.id))?.run ?? record.run };
  });

  registerRoute(app, pauseRun, async ({ params }) => {
    const record = await runs.get(params.runId);
    if (record === null) return { status: 404, body: apiError("not_found") };
    if (isEnded(record.run.state)) return { status: 409, body: apiError("run_not_active") };
    if (record.run.state === "paused") return { status: 409, body: apiError("run_already_paused") };
    if (await machineRevoked(record.run.runnerId)) {
      // Nothing can pause it there any more, and a continuation would go to the same machine:
      // here it waits until it is stopped.
      return {
        status: 200,
        body: await publishState(record.run.id, "paused", false, {
          pauseReason: "machine_revoked",
          machineDone: true,
        }),
      };
    }
    try {
      await hub.pauseRun(record.run.id);
    } catch (error) {
      if (machineLacks(error) || error instanceof RunOwnershipError) {
        // The machine has nothing of it (or it never started): paused here, resumable now.
        return {
          status: 200,
          body: await publishState(record.run.id, "paused", false, {
            pauseReason: "machine_lost",
            machineDone: true,
          }),
        };
      }
      return runnerFailure(error);
    }
    const body = await runs.transaction(async (tx) => {
      const current = await runs.get(record.run.id, tx, true);
      if (current === null) return record.run;
      // It may have ended, or its machine may have paused it by itself, meanwhile.
      if (isEnded(current.run.state) || current.run.state === "paused") return current.run;
      const paused = await runs.setState(current.run.id, "paused", null, tx, {
        pauseReason: "requested",
      });
      await eventLog.append({ type: "run.updated", payload: paused.run }, tx);
      return paused.run;
    });
    return { status: 200, body };
  });

  registerRoute(app, stopRun, async ({ params }) => {
    const record = await runs.get(params.runId);
    if (record === null) return { status: 404, body: apiError("not_found") };
    if (isEnded(record.run.state)) return { status: 409, body: apiError("run_not_active") };
    // Ends the run here without its machine (docs/03 §2.7c): a machine that comes back with it
    // is told to stop it; a late `finished` from it no longer changes the row.
    const endHere = async (machineDone: boolean) => ({
      status: 200 as const,
      body: await publishState(record.run.id, "cancelled", true, { machineDone }),
    });
    if (record.run.state === "paused") {
      // A paused run has no agent left on the machine: stopping it only ends it here.
      return endHere(record.progress.machineDone);
    }
    if (await machineRevoked(record.run.runnerId)) return endHere(true);
    try {
      await hub.stopRun(record.run.id);
    } catch (error) {
      if (machineLacks(error) || error instanceof RunOwnershipError) return endHere(true);
      if (error instanceof RunnerUnavailableError || error instanceof RunnerCommandTimeoutError) {
        return endHere(false);
      }
      return runnerFailure(error);
    }
    // The machine reports `finished { cancelled }` as a run event, which ends the row.
    return { status: 200, body: (await runs.get(record.run.id))?.run ?? record.run };
  });

  registerRoute(app, resumeRun, async ({ params }) => {
    const source = await runs.get(params.runId);
    if (source === null) return { status: 404, body: apiError("not_found") };
    const refusal = (current: RunRecord) => {
      if (!RESUMABLE.has(current.run.state)) {
        return isEnded(current.run.state) ? apiError("run_not_active") : apiError("run_not_paused");
      }
      // A continuation goes to the same machine, which was removed: only Stop is left.
      if (current.progress.pauseReason === "machine_revoked") {
        return apiError("run_machine_removed");
      }
      // Its machine is still writing the checkpoint: a continuation now would share the
      // worktree with it.
      if (!current.progress.machineDone) return apiError("run_still_stopping");
      return null;
    };
    const early = refusal(source);
    if (early !== null) return { status: 409, body: early };
    const continues: Continues = source.run.state === "failed" ? "failed" : "paused";
    const outcome = await runs.transaction(async (tx) => {
      const locked = await runs.get(source.run.id, tx, true);
      if (locked === null) return { refused: apiError("not_found") };
      const refused = refusal(locked);
      if (refused !== null) return { refused };
      const continued = await runs.create(
        {
          id: randomUUID(),
          runnerId: locked.run.runnerId,
          providerAccountId: locked.run.providerAccountId,
          adapter: locked.run.adapter,
          taskKey: locked.run.taskKey,
          title: locked.run.title,
          slug: locked.slug,
          workspace: locked.workspace,
          project: locked.project,
          folder: locked.run.folder,
          prompt: locked.prompt,
          handoffFrom: locked.run.id,
        },
        tx,
      );
      const handedOff = await runs.setState(locked.run.id, "handed_off", now(), tx);
      await eventLog.append(
        [
          { type: "run.updated", payload: handedOff.run },
          { type: "run.updated", payload: continued.run },
        ],
        tx,
      );
      return { continued };
    });
    if ("refused" in outcome) return { status: 409, body: outcome.refused };
    const record = outcome.continued;
    const failure = await dispatch(record, continues);
    if (failure !== null) {
      // Nothing continues the run, so it goes back to how it was and can be resumed again.
      await publishState(source.run.id, source.run.state, source.run.state === "failed", {
        pauseReason: source.progress.pauseReason,
        machineDone: true,
      });
      return failure;
    }
    return { status: 201, body: (await runs.get(record.run.id))?.run ?? record.run };
  });
}

/** Re-exported for the server's wiring. */
export type { RunStore };
