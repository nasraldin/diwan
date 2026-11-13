import { z } from "zod";

import type { RunState } from "../entities/run.js";
import { Run } from "../entities/run.js";
import { RunEvent } from "../events/run-events.js";
import { ValidationMessage as M } from "../messages.js";
import { Id } from "../primitives.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { commonErrors, ownerUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** Run states that are still going: listed under Home › Running now (docs/04 §4). */
export const ACTIVE_RUN_STATES = [
  "queued",
  "starting",
  "running",
  "waiting",
  "paused",
  "rate_limited",
] as const satisfies readonly RunState[];

/** Run states after which nothing more happens to the run. */
export const ENDED_RUN_STATES = [
  "handed_off",
  "succeeded",
  "failed",
  "cancelled",
] as const satisfies readonly RunState[];

export const RunList = publish(z.object({ runs: z.array(Run) }), "RunList");
export type RunList = z.infer<typeof RunList>;

export const ListRunsQuery = z.object({
  scope: z
    .enum(["active", "recent"])
    .default("active")
    .describe("active: runs still going, oldest first. recent: the latest 50 runs, newest first"),
});

/** A page of one run's events, oldest first. */
export const RunEventPage = publish(
  z.object({
    events: z.array(RunEvent),
    lastSeq: z.int().min(-1).describe("seq of the last event in this page, or `after` when empty"),
    hasMore: z.boolean(),
  }),
  "RunEventPage",
);
export type RunEventPage = z.infer<typeof RunEventPage>;

export const ListRunEventsQuery = z.object({
  after: z.coerce
    .number()
    .int()
    .min(-1)
    .default(-1)
    .describe("Return events with seq greater than this; -1 for the first page"),
  limit: z.coerce.number().int().min(1).max(500).default(500),
});

/**
 * Start a run on a local folder (S04, DIW-113): an agent on one machine works on a git
 * repository there, in its own sandbox. The account is an agent CLI signed in on that machine
 * (an implicit `localCli` account), which also picks the adapter.
 */
export const StartRunRequest = publish(
  z.strictObject({
    runnerId: Id,
    providerAccountId: Id,
    folder: z
      .string()
      .min(1)
      .max(1024)
      .refine((path) => path.startsWith("/"), M.absolutePath)
      .describe("Absolute path of a git repository's top folder on that machine"),
    title: z.string().trim().min(1).max(200),
    prompt: z.string().trim().min(1).max(20_000).describe("What the agent should do"),
  }),
  "StartRunRequest",
);
export type StartRunRequest = z.infer<typeof StartRunRequest>;

const RunParams = z.object({ runId: Id });
const tags = ["runs"] as const;

const runNotFound = {
  404: { description: "No such run (not_found)", schema: ApiError },
} as const;

const runnerProblems = {
  409: {
    description:
      "The run is not in a state that allows this (run_not_active), or the machine refused it (run_refused)",
    schema: ApiError,
  },
  502: {
    description: "The machine is not connected or did not answer in time (runner_unavailable)",
    schema: ApiError,
  },
} as const;

export const listRuns = defineRoute({
  operationId: "listRuns",
  method: "GET",
  path: "/v1/runs",
  summary: "Runs",
  description: "Runs still going (Home › Running now), or the latest runs.",
  tags,
  auth: "owner",
  query: ListRunsQuery,
  responses: {
    200: { description: "The runs", schema: RunList },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});

export const getRun = defineRoute({
  operationId: "getRun",
  method: "GET",
  path: "/v1/runs/{runId}",
  summary: "One run",
  tags,
  auth: "owner",
  params: RunParams,
  responses: {
    200: { description: "The run", schema: Run },
    ...commonErrors,
    ...ownerUnauthorized,
    ...runNotFound,
  },
});

export const listRunEvents = defineRoute({
  operationId: "listRunEvents",
  method: "GET",
  path: "/v1/runs/{runId}/events",
  summary: "One run's events",
  description:
    "The run's timeline, oldest first. New events also arrive on the event stream as `run.event`.",
  tags,
  auth: "owner",
  params: RunParams,
  query: ListRunEventsQuery,
  responses: {
    200: { description: "A page of the run's events", schema: RunEventPage },
    ...commonErrors,
    ...ownerUnauthorized,
    ...runNotFound,
  },
});

export const startRun = defineRoute({
  operationId: "startRun",
  method: "POST",
  path: "/v1/runs",
  summary: "Start a run on a local folder",
  description:
    "Sends the run to the machine and answers once the machine took it. The agent works on its own branch in a sandbox made from the folder; the folder itself is never changed.",
  tags,
  auth: "owner",
  body: StartRunRequest,
  responses: {
    201: { description: "The new run", schema: Run },
    ...commonErrors,
    ...ownerUnauthorized,
    404: {
      description: "No such machine, or no such agent account on it (not_found)",
      schema: ApiError,
    },
    ...runnerProblems,
  },
});

export const pauseRun = defineRoute({
  operationId: "pauseRun",
  method: "POST",
  path: "/v1/runs/{runId}/pause",
  summary: "Pause a run",
  description:
    "The agent stops after a checkpoint; its work and handoff note are kept. Resume continues it.",
  tags,
  auth: "owner",
  params: RunParams,
  responses: {
    200: { description: "The paused run", schema: Run },
    ...commonErrors,
    ...ownerUnauthorized,
    ...runNotFound,
    ...runnerProblems,
  },
});

export const resumeRun = defineRoute({
  operationId: "resumeRun",
  method: "POST",
  path: "/v1/runs/{runId}/resume",
  summary: "Resume a paused run, or retry a failed one",
  description:
    "Starts a new run on the same branch, sandbox and machine that continues from the run's last checkpoint and handoff note (`handoffFrom`). The paused or failed run is then handed off.",
  tags,
  auth: "owner",
  params: RunParams,
  responses: {
    201: { description: "The run that continues the work", schema: Run },
    ...commonErrors,
    ...ownerUnauthorized,
    ...runNotFound,
    ...runnerProblems,
  },
});

export const stopRun = defineRoute({
  operationId: "stopRun",
  method: "POST",
  path: "/v1/runs/{runId}/stop",
  summary: "Stop a run",
  description: "The agent is stopped; the run ends as cancelled. Work already committed stays.",
  tags,
  auth: "owner",
  params: RunParams,
  responses: {
    200: { description: "The run", schema: Run },
    ...commonErrors,
    ...ownerUnauthorized,
    ...runNotFound,
    ...runnerProblems,
  },
});
