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
} from "@diwan/contracts";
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

/** The runner's spec for a run record (a continued run reuses its branch and sandbox). */
function specFor(record: RunRecord): RunSpec {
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
      record.run.handoffFrom === null
        ? record.prompt
        : `${record.prompt}\n\nThis continues a paused run on the same branch: read HANDOFF.md and carry on from its checkpoint.`,
    secrets: [],
    folder: record.run.folder,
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
  const publishState = (id: string, state: Run["state"], ended: boolean) =>
    runs.transaction(async (tx) => {
      const record = await runs.setState(id, state, ended ? now() : null, tx);
      await eventLog.append({ type: "run.updated", payload: record.run }, tx);
      return record.run;
    });

  /** Sends a new run to its machine; a refusal or an unreachable machine fails the run. */
  const dispatch = async (record: RunRecord) => {
    try {
      await hub.startRun(record.run.runnerId, specFor(record));
      return null;
    } catch (error) {
      const failure = runnerFailure(error);
      await publishState(record.run.id, "failed", true);
      return failure;
    }
  };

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
    const failure = await dispatch(record);
    if (failure !== null) return failure;
    return { status: 201, body: (await runs.get(record.run.id))?.run ?? record.run };
  });

  registerRoute(app, pauseRun, async ({ params }) => {
    const record = await runs.get(params.runId);
    if (record === null) return { status: 404, body: apiError("not_found") };
    if (isEnded(record.run.state) || record.run.state === "paused") {
      return { status: 409, body: apiError("run_not_active") };
    }
    try {
      await hub.pauseRun(record.run.id);
    } catch (error) {
      return runnerFailure(error);
    }
    const current = await runs.get(record.run.id);
    // The run may have ended while the machine paused it; an ended run stays ended.
    if (current === null || isEnded(current.run.state)) {
      return { status: 200, body: current?.run ?? record.run };
    }
    return { status: 200, body: await publishState(record.run.id, "paused", false) };
  });

  registerRoute(app, stopRun, async ({ params }) => {
    const record = await runs.get(params.runId);
    if (record === null) return { status: 404, body: apiError("not_found") };
    if (isEnded(record.run.state)) return { status: 409, body: apiError("run_not_active") };
    if (record.run.state === "paused") {
      // A paused run has no agent left on the machine: stopping it only ends it here.
      return { status: 200, body: await publishState(record.run.id, "cancelled", true) };
    }
    try {
      await hub.stopRun(record.run.id);
    } catch (error) {
      return runnerFailure(error);
    }
    // The machine reports `finished { cancelled }` as a run event, which ends the row.
    return { status: 200, body: (await runs.get(record.run.id))?.run ?? record.run };
  });

  registerRoute(app, resumeRun, async ({ params }) => {
    const paused = await runs.get(params.runId);
    if (paused === null) return { status: 404, body: apiError("not_found") };
    if (!RESUMABLE.has(paused.run.state)) return { status: 409, body: apiError("run_not_active") };
    const record = await runs.transaction(async (tx) => {
      const locked = await runs.get(paused.run.id, tx, true);
      if (locked === null || !RESUMABLE.has(locked.run.state)) return null;
      const continued = await runs.create(
        {
          id: randomUUID(),
          runnerId: paused.run.runnerId,
          providerAccountId: paused.run.providerAccountId,
          adapter: paused.run.adapter,
          taskKey: paused.run.taskKey,
          title: paused.run.title,
          slug: paused.slug,
          workspace: paused.workspace,
          project: paused.project,
          folder: paused.run.folder,
          prompt: paused.prompt,
          handoffFrom: paused.run.id,
        },
        tx,
      );
      const handedOff = await runs.setState(paused.run.id, "handed_off", now(), tx);
      await eventLog.append(
        [
          { type: "run.updated", payload: handedOff.run },
          { type: "run.updated", payload: continued.run },
        ],
        tx,
      );
      return continued;
    });
    if (record === null) return { status: 409, body: apiError("run_not_active") };
    const failure = await dispatch(record);
    if (failure !== null) {
      // Nothing continues the run, so it goes back to how it was and can be resumed again.
      await publishState(paused.run.id, paused.run.state, paused.run.state === "failed");
      return failure;
    }
    return { status: 201, body: (await runs.get(record.run.id))?.run ?? record.run };
  });
}

/** Re-exported for the server's wiring. */
export type { RunStore };
