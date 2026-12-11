import {
  AgentProcess,
  type AdapterEvent,
  type AdapterInfo,
  type AgentAdapter,
  type RunContext,
} from "@diwan/adapters";
import type { RunSpec } from "@diwan/contracts";

/**
 * Test double for an agent CLI adapter. It runs a real Node process (the “agent”) in the run's
 * sandbox with the run's environment; the script prints events as JSON lines on stdout and
 * anything else as plain output. It exercises the real process lifecycle through AgentProcess:
 * stdin for `send`, SIGINT for `pause`, terminate for `stop`.
 */
export class FakeAdapter implements AgentAdapter {
  readonly id = "fake";
  readonly version = "1.0.0";
  readonly envAllowlist = ["APP_FAKE_ALLOWED"];
  readonly processes = new Map<string, AgentProcess>();
  /** How many times an agent process was started. */
  starts = 0;
  /** Makes the stream's cleanup hang forever (it then never terminates its agent). */
  hangOnCleanup = false;
  private readonly stopped = new Set<string>();
  private readonly paused = new Set<string>();
  private readonly script: (spec: RunSpec) => string;

  private readonly args: readonly string[];

  constructor(script: (spec: RunSpec) => string, args: readonly string[] = []) {
    this.script = script;
    this.args = args;
  }

  detect(): Promise<AdapterInfo> {
    return Promise.resolve({ id: this.id, installed: true, version: "1.0.0", signedIn: true });
  }

  async *start(spec: RunSpec, context: RunContext): AsyncGenerator<AdapterEvent> {
    this.starts += 1;
    const agent = await AgentProcess.start(
      process.execPath,
      ["-e", this.script(spec), "--", ...this.args],
      {
        cwd: context.workdir,
        env: context.env,
      },
    );
    this.processes.set(spec.runId, agent);
    // So the runner can end it itself if this adapter's cleanup never finishes.
    context.register(agent);
    const onAbort = () => void agent.terminate(1_000);
    context.signal.addEventListener("abort", onAbort);
    // A stop or pause that came before the process existed.
    if (context.signal.aborted) onAbort();
    if (this.paused.has(spec.runId)) agent.interrupt();
    try {
      for await (const { stream, line } of agent.output()) {
        if (stream === "stdout" && line.startsWith("{")) {
          yield JSON.parse(line) as AdapterEvent;
        } else {
          await context.output(stream, line);
        }
      }
      await agent.exited;
      if (this.stopped.has(spec.runId))
        yield { type: "finished", payload: { outcome: "cancelled" } };
    } finally {
      context.signal.removeEventListener("abort", onAbort);
      if (this.hangOnCleanup) await new Promise(() => undefined);
      // The whole group, so nothing the agent started outlives the run.
      await agent.terminate(1_000);
    }
  }

  async send(runId: string, message: string): Promise<void> {
    const agent = this.processes.get(runId);
    if (agent === undefined) throw new Error(`run ${runId} has no agent yet`);
    await agent.write(`${message}\n`);
  }

  pause(runId: string): Promise<void> {
    this.paused.add(runId);
    this.processes.get(runId)?.interrupt();
    return Promise.resolve();
  }

  async stop(runId: string): Promise<void> {
    this.stopped.add(runId);
    await this.processes.get(runId)?.terminate(1_000);
  }
}

/** Node code for a fake agent: prints each event as a JSON line. */
export const emit = (event: AdapterEvent): string => {
  const encoded = Buffer.from(JSON.stringify(event), "utf8").toString("base64");
  return `console.log(Buffer.from("${encoded}", "base64").toString("utf8"));`;
};
