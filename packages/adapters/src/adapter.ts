import type { RunEvent, RunSpec } from "@diwan/contracts";

import type { AgentProcess } from "./process.js";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * A normalised run event as an adapter yields it: type and payload only. The runner adds
 * `runId`, `seq` and `at` (docs/03 §2.5), because only the runner can keep `seq` gap-free and
 * durable across reconnects and restarts.
 */
export type AdapterEvent = DistributiveOmit<RunEvent, "runId" | "seq" | "at">;

/**
 * Variables every agent process gets from the runner's environment, when set: what a CLI needs to
 * find its tools, its home and its locale. Anything else (tokens, cloud credentials, the
 * runner's own settings) stays out unless an adapter asks for it by name.
 */
export const BASE_ENV_ALLOWLIST: readonly string[] = [
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TERM",
  "TMPDIR",
  "TZ",
  "XDG_CONFIG_HOME",
  "XDG_DATA_HOME",
  "XDG_CACHE_HOME",
  "XDG_STATE_HOME",
  "XDG_RUNTIME_DIR",
];

/** The agent environment: allow-listed runner variables, then the run's own values on top. */
export function agentEnvironment(
  source: NodeJS.ProcessEnv,
  allowlist: readonly string[],
  extra: Readonly<Record<string, string>>,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const name of new Set([...BASE_ENV_ALLOWLIST, ...allowlist])) {
    const value = source[name];
    if (value !== undefined) env[name] = value;
  }
  return { ...env, ...extra };
}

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
   * The whole environment for the agent process: an allow-list of the runner's variables
   * ({@link BASE_ENV_ALLOWLIST} plus the adapter's {@link AgentAdapter.envAllowlist}) and the
   * run's secrets from the machine's keychain. Never the runner's full environment, so nothing
   * the runner holds leaks into the agent by accident. Pass it as is; never log it.
   */
  env: Readonly<Record<string, string>>;
  /**
   * Raw output for the run log. Secret values are redacted by the runner before writing. Await
   * it: it resolves when the log has room, so a slow disk slows the agent instead of filling
   * memory (with `AgentProcess`, the agent then blocks on its own stdout).
   */
  output(stream: OutputStream, line: string): Promise<void>;
  /**
   * The text with every secret value of this run replaced, as the runner redacts events. Events
   * are redacted again by the runner and then shortened, which is safe; but an adapter that
   * shortens or cuts agent output itself (a stderr excerpt, say) must redact the whole text
   * first and cut the redacted result, never the other way round: a cut through a secret
   * leaves a fragment no later redaction can recognise.
   */
  redact(text: string): string;
  /**
   * Aborted when the run must end now (stop, or the runner shutting down after its grace
   * period). It may be aborted before the agent process exists: check it after spawning.
   */
  signal: AbortSignal;
  /**
   * Every agent process the adapter starts for this run must be registered here as soon as it
   * is started. When the run ends, the runner terminates each registered process group itself,
   * so the run only counts as cleanly ended when they are confirmed gone, even if the adapter's
   * own cleanup fails or hangs.
   */
  register(agent: AgentProcess): void;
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
 * - `pause` and `stop` may arrive before the agent process has started; the adapter honours them
 *   once it has (the runner also aborts `RunContext.signal` on stop).
 * - `send`, `pause` and `stop` for a run the adapter does not know throw.
 * - The agent gets only `RunContext.env`; adapters list the extra variables their CLI needs in
 *   `envAllowlist` (its config folder, say), never secrets of their own.
 */
export interface AgentAdapter {
  /** `claude-code`, `codex`, `opencode`, `gemini-cli`, … */
  readonly id: string;
  /** The adapter's own version, pinned per runner and shown in Agents › Runners. */
  readonly version: string;
  /** Extra runner environment variables the agent CLI needs, beyond the base allow-list. */
  readonly envAllowlist?: readonly string[];
  detect(): Promise<AdapterInfo>;
  start(spec: RunSpec, context: RunContext): AsyncIterable<AdapterEvent>;
  send(runId: string, message: string): Promise<void>;
  pause(runId: string): Promise<void>;
  stop(runId: string): Promise<void>;
}
