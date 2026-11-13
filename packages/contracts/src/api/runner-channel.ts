import { z } from "zod";

import { RunnerAdapter, RunnerOs, RunnerTool } from "../entities/runner.js";
import { WorkItemKey } from "../entities/work-item.js";
import { RunEvent } from "../events/run-events.js";
import { Id } from "../primitives.js";

/**
 * The runner channel: `GET /v1/runners/connect` upgraded to a WebSocket (docs/03 §2.4). A runner
 * opens it outbound, authenticated by a signed challenge, and keeps it open. Each text message is
 * one JSON {@link RunnerMessage} (runner → server) or {@link ServerMessage} (server → runner).
 * Runners are TypeScript only, so these schemas are not published in OpenAPI.
 */
export const runnerChannel = { path: "/v1/runners/connect" } as const;

/**
 * How a runner proves who it is (docs/14 §3c, ADR-0015). The upgrade itself carries nothing
 * secret. The server's first message is a `challenge` with a fresh random nonce for this socket;
 * the runner answers `auth` with its id and an Ed25519 signature over
 * {@link runnerConnectMessage}. The server checks it against the enrolled public key, then sends
 * `welcome`. Every failure closes with 4401, whether the runner is unknown, revoked or the
 * signature is wrong. Nonces are per socket and never stored, so there is no timestamp to trust
 * and nothing an unauthenticated caller can use up or replace.
 */
export const RUNNER_AUTH_TIMEOUT_SECONDS = 5;

/**
 * Sockets still waiting for their `auth`, per server (and {@link RUNNER_PENDING_AUTH_PER_ADDRESS}
 * per address). When full, the oldest waiting socket of the busiest address is
 * closed to make room (ADR-0015 §4), so a flood of idle sockets mostly evicts itself and cannot
 * keep a real runner out: it answers its challenge within milliseconds.
 */
export const RUNNER_PENDING_AUTH_MAX = 64;

/**
 * The exact text a runner signs to open the channel. The prefix keeps the signature from
 * meaning anything anywhere else.
 */
export function runnerConnectMessage(runnerId: string, nonce: string): string {
  return `diwan-runner-connect:v2\n${runnerId}\n${nonce}`;
}

/** WebSocket close codes on the runner channel. */
export const RunnerCloseCode = {
  /** Unknown or revoked runner, wrong signature, or no `auth` in time: enroll again if it persists. */
  unauthorized: 4401,
  /** A newer connection of the same runner replaced this one. */
  replaced: 4409,
  /** The runner sent something that is not a valid {@link RunnerMessage}. */
  protocolError: 4400,
} as const;

/** Default seconds between heartbeats; the server marks a runner offline after 60 s of silence. */
export const RUNNER_HEARTBEAT_SECONDS = 15;
export const RUNNER_OFFLINE_SECONDS = 60;
/** Largest batch of run events in one `run.events` message. */
export const RUN_EVENT_BATCH_MAX = 100;
/** Largest frame the server accepts on the runner channel (1 MiB, like an HTTP body). */
export const RUNNER_FRAME_MAX_BYTES = 1_048_576;
/**
 * A runner stops adding events to a batch past this size, so a batch always fits a frame: one
 * event is at most a few times {@link RUN_EVENT_TEXT_MAX} characters.
 */
export const RUN_EVENT_BATCH_BYTES = 512 * 1024;
/** Sockets one remote address may have waiting for their `auth`. */
export const RUNNER_PENDING_AUTH_PER_ADDRESS = 8;

const Slug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,62}$/)
  .describe("Folder-safe slug: lower-case letters, digits and hyphens");

/** Exact names a run's secrets may not set: the agent's base environment and loader controls. */
const RESERVED_ENV_EXACT = new Set([
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "LANG",
  "TERM",
  "TMPDIR",
  "TZ",
  "NODE_OPTIONS",
  "NODE_PATH",
]);

/** Prefixes whose whole family is reserved (`LC_*`, `XDG_*`, loader and Git overrides). */
const RESERVED_ENV_PREFIXES = ["LC_", "XDG_", "LD_", "DYLD_", "GIT_"] as const;

const isReservedEnv = (name: string): boolean =>
  RESERVED_ENV_EXACT.has(name) || RESERVED_ENV_PREFIXES.some((prefix) => name.startsWith(prefix));

/** An environment variable the runner fills from its own keychain; the value never leaves it. */
export const RunSecret = z.object({
  env: z
    .string()
    .regex(/^[A-Z_][A-Z0-9_]*$/)
    // A secret never replaces what the runner sets up for the agent or changes how it loads code.
    .refine((name) => !isReservedEnv(name)),
  ref: z
    .string()
    .regex(/^[A-Za-z0-9._:/@-]{1,200}$/)
    .describe("Keychain reference (secretRef) on this runner"),
});
export type RunSecret = z.infer<typeof RunSecret>;

/**
 * What a runner needs to start one run (docs/06 §4). The worktree is
 * `<home>/.diwan/worktrees/<project>/<taskKey>-<slug>` on branch `diwan/<taskKey>-<slug>`, made
 * from the main clone `<home>/<workspace>/<project>` (or `folder`, for a run on a local folder),
 * which agents never write to (docs/17 §5).
 */
export const RunSpec = z.object({
  runId: Id,
  adapter: z.string().min(1).describe("AgentAdapter id, e.g. claude-code"),
  providerAccountId: Id,
  workspace: Slug,
  project: Slug,
  taskKey: WorkItemKey,
  slug: Slug,
  baseBranch: z
    .string()
    .min(1)
    .max(255)
    .describe("Branch a new task branch starts from; HEAD: what the main clone has checked out"),
  prompt: z.string().min(1).describe("Task, handoff note, instructions and contract (docs/06 §4)"),
  secrets: z.array(RunSecret).max(32).default([]),
  folder: z
    .string()
    .min(1)
    .max(1024)
    .refine((path) => path.startsWith("/") && !path.includes("\0"))
    .nullable()
    .default(null)
    .describe(
      "A run on a local folder: the absolute path of a git repository on the runner, used as the main clone instead of <home>/<workspace>/<project>. Agents still work only in their sandbox.",
    ),
  newBranch: z
    .boolean()
    .optional()
    .describe(
      "true: a new run whose branch must not exist yet. The runner refuses with branch_exists instead of reusing another run's branch or sandbox (a key used again after the server's data was reset). Absent or false: an existing branch is the task's own and is continued.",
    ),
});
export type RunSpec = z.infer<typeof RunSpec>;

/** Why a runner could not carry out a command. */
export const RunnerCommandError = z.object({
  code: z.enum([
    "at_capacity",
    "unknown_adapter",
    "unknown_run",
    "invalid_run",
    "worktree_failed",
    "secret_missing",
    "adapter_failed",
    "runner_failed",
    "run_not_ready",
    "branch_exists",
    "git_unsupported",
  ]),
  message: z.string().min(1),
});
export type RunnerCommandError = z.infer<typeof RunnerCommandError>;

const Capabilities = {
  runnerVersion: z.string().min(1),
  name: z.string().trim().min(1).max(64),
  os: RunnerOs,
  homeFolder: z.string().min(1),
  maxConcurrency: z.int().positive().max(64),
  tools: z.array(RunnerTool),
  adapters: z.array(RunnerAdapter),
};

/** Runner → server. */
export const RunnerMessage = z.discriminatedUnion("kind", [
  /** The answer to `challenge`: who this runner is, proven by its key. */
  z.object({
    kind: z.literal("auth"),
    runnerId: Id,
    signature: z
      .string()
      .regex(/^[A-Za-z0-9_-]{86}$/)
      .describe("Ed25519, base64url"),
  }),
  /** First message after `welcome`: capabilities and the runs still active. */
  z.object({
    kind: z.literal("hello"),
    ...Capabilities,
    activeRuns: z.array(Id),
  }),
  z.object({ kind: z.literal("heartbeat"), activeRuns: z.array(Id) }),
  /** A fresh tool scan (after `scan.request` or a re-scan on the machine). */
  z.object({ kind: z.literal("scan"), tools: z.array(RunnerTool) }),
  /** Run events in seq order, from the runner's durable outbox. */
  z.object({
    kind: z.literal("run.events"),
    runId: Id,
    events: z.array(RunEvent).min(1).max(RUN_EVENT_BATCH_MAX),
  }),
  /** The answer to a command. */
  z.object({
    kind: z.literal("command.result"),
    commandId: Id,
    error: RunnerCommandError.nullable(),
  }),
]);
export type RunnerMessage = z.infer<typeof RunnerMessage>;

/** Server → runner. */
export const ServerMessage = z.discriminatedUnion("kind", [
  /** The first message on every socket: sign this nonce (see {@link runnerConnectMessage}). */
  z.object({ kind: z.literal("challenge"), nonce: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }),
  z.object({
    kind: z.literal("welcome"),
    runnerId: Id,
    heartbeatSeconds: z.int().positive(),
  }),
  z.object({ kind: z.literal("heartbeat.ack") }),
  /** Every event of the run up to `seq` is stored; the runner may drop them from its outbox. */
  z.object({ kind: z.literal("run.ack"), runId: Id, seq: z.int().nonnegative() }),
  /** The server will never accept events for this run from this runner (not dispatched to it). */
  z.object({ kind: z.literal("run.refused"), runId: Id }),
  z.object({ kind: z.literal("run.start"), commandId: Id, spec: RunSpec }),
  z.object({
    kind: z.literal("run.send"),
    commandId: Id,
    runId: Id,
    message: z.string().min(1),
  }),
  z.object({ kind: z.literal("run.pause"), commandId: Id, runId: Id }),
  z.object({ kind: z.literal("run.stop"), commandId: Id, runId: Id }),
  z.object({ kind: z.literal("scan.request"), commandId: Id }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
