import type { RunEvent, RunSpec } from "@diwan/contracts";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * A normalised run event as an adapter yields it: type and payload only. The runner adds
 * `runId`, `seq` and `at` (docs/03 §2.5), because only the runner can keep `seq` gap-free and
 * durable across reconnects and restarts.
 */
export type AdapterEvent = DistributiveOmit<RunEvent, "runId" | "seq" | "at">;

/** What `detect()` found on this machine. */
export interface AdapterInfo {
  id: string;
  installed: boolean;
  /** The agent CLI's version, null when it is not installed. */
  version: string | null;
  signedIn: boolean;
}

/** Where one run's raw output goes: the run log on the machine (`.diwan/logs`). */
export type OutputStream = "stdout" | "stderr";

/** What the runner gives an adapter for one run. */
export interface RunContext {
  /** The run's sandbox (git worktree). The agent must not write outside it. */
  workdir: string;
  /**
   * The environment for the agent process: the runner's own, plus secrets from the machine's
   * keychain. Pass it as is; never log it.
   */
  env: Readonly<Record<string, string>>;
  /** Raw output for the run log. Secret values are redacted by the runner before writing. */
  output(stream: OutputStream, line: string): void;
  /** Aborted when the runner shuts down; the adapter stops its process. */
  signal: AbortSignal;
}

/**
 * One agent CLI or SDK behind a uniform interface (docs/03 §2.5, docs/06 §3). DIW-109 and
 * DIW-110 implement it for claude-code and codex.
 *
 * Lifecycle contract the runner relies on:
 * - `start` returns events as the agent works. The stream ends when the agent process has exited.
 *   Its last event should be `finished`; a stream that ends without one, or throws, is recorded
 *   by the runner as failed.
 * - `send` delivers an answer or a redirect to the running agent.
 * - `stop` cancels: the adapter ends the process (see `AgentProcess.terminate`), then yields
 *   `finished { outcome: "cancelled" }` and ends the stream.
 * - `pause` asks the agent to stop at a safe point so the run can continue later from its
 *   checkpoint; the stream then ends without `finished`.
 * - `send`, `pause` and `stop` for a run the adapter does not know throw.
 */
export interface AgentAdapter {
  /** `claude-code`, `codex`, `opencode`, `gemini-cli`, … */
  readonly id: string;
  /** The adapter's own version, pinned per runner and shown in Agents › Runners. */
  readonly version: string;
  detect(): Promise<AdapterInfo>;
  start(spec: RunSpec, context: RunContext): AsyncIterable<AdapterEvent>;
  send(runId: string, message: string): Promise<void>;
  pause(runId: string): Promise<void>;
  stop(runId: string): Promise<void>;
}
