import { pino } from "pino";
import { describe, expect, it } from "vitest";

import { ControlPlaneFailure, type ComponentName, type ControlPlaneStatus } from "./status.js";
import { type Component, Supervisor, type SupervisorOptions } from "./supervisor.js";

/** A component whose behaviour each test scripts. */
class FakeComponent implements Component {
  readonly name: ComponentName;
  readonly log: string[];
  healthy = true;
  /** Thrown by the next starts, in order; empty → starts fine. */
  startFailures: (Error | "hang")[] = [];
  starts = 0;
  /** Runs at the end of each successful start. */
  afterStart: (() => void) | null = null;
  private exitListener: (() => void) | null = null;

  constructor(name: ComponentName, log: string[]) {
    this.name = name;
    this.log = log;
  }

  async start(signal: AbortSignal): Promise<void> {
    this.starts += 1;
    this.log.push(`start ${this.name}`);
    const failure = this.startFailures.shift();
    if (failure === "hang") {
      await new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      });
    }
    if (failure instanceof Error) throw failure;
    this.afterStart?.();
  }

  stop(): Promise<void> {
    this.log.push(`stop ${this.name}`);
    return Promise.resolve();
  }

  check(): Promise<boolean> {
    return Promise.resolve(this.healthy);
  }

  onExit(listener: () => void): void {
    this.exitListener = listener;
  }

  crash(): void {
    this.exitListener?.();
  }
}

const logger = pino({ level: "silent" });

function setup(options: Partial<SupervisorOptions> = {}) {
  const log: string[] = [];
  const postgres = new FakeComponent("postgres", log);
  const temporal = new FakeComponent("temporal", log);
  const server = new FakeComponent("server", log);
  const supervisor = new Supervisor({
    components: [postgres, temporal, server],
    logger,
    healthIntervalMs: 10,
    unhealthyAfter: 2,
    backoff: { initialMs: 5, maxMs: 40 },
    crashLoop: { maxRestarts: 3, windowMs: 60_000 },
    ...options,
  });
  const statuses: ControlPlaneStatus[] = [];
  supervisor.subscribe((status) => statuses.push(status));
  return { log, postgres, temporal, server, supervisor, statuses };
}

const until = async (condition: () => boolean, timeoutMs = 5_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

const stateOf = (supervisor: Supervisor, name: ComponentName) =>
  supervisor.status().components.find((each) => each.name === name);

describe("Supervisor", () => {
  it("starts in order and stops in reverse order", async () => {
    const { log, supervisor } = setup();
    expect((await supervisor.start()).phase).toBe("ready");
    await supervisor.stop();
    expect(log).toEqual([
      "start postgres",
      "start temporal",
      "start server",
      "stop server",
      "stop temporal",
      "stop postgres",
    ]);
    expect(supervisor.status().phase).toBe("stopped");
  });

  it("runs prepare before the first component and release after the last", async () => {
    const order: string[] = [];
    const { supervisor, log } = setup({
      prepare: () => {
        order.push("prepare");
        return Promise.resolve();
      },
      release: () => {
        order.push(`release after ${String(log.length)}`);
        return Promise.resolve();
      },
    });
    await supervisor.start();
    order.push(`started ${String(log.length)}`);
    await supervisor.stop();
    expect(order).toEqual(["prepare", "started 3", "release after 6"]);
  });

  it("reports a typed error and starts nothing when prepare fails", async () => {
    const { supervisor, log } = setup({
      prepare: () => Promise.reject(new ControlPlaneFailure("data_dir_locked", null, "busy")),
    });
    const status = await supervisor.start();
    expect(status.phase).toBe("failed");
    expect(status.error).toEqual({
      code: "data_dir_locked",
      component: null,
      messageKey: "controlPlane.error.data_dir_locked",
    });
    expect(log).toEqual([]);
  });

  it("stops what started when a later component fails, and names the component", async () => {
    const { supervisor, temporal, log } = setup();
    temporal.startFailures = [new ControlPlaneFailure("binary_missing", "temporal", "gone")];
    const status = await supervisor.start();
    expect(status.phase).toBe("failed");
    expect(status.error).toMatchObject({ code: "binary_missing", component: "temporal" });
    expect(log).toEqual(["start postgres", "start temporal", "stop temporal", "stop postgres"]);
  });

  it("turns an untyped start error into start_failed", async () => {
    const { supervisor, postgres } = setup();
    postgres.startFailures = [new Error("boom")];
    expect((await supervisor.start()).error).toMatchObject({
      code: "start_failed",
      component: "postgres",
    });
  });

  it("gives up waiting with start_timeout", async () => {
    const { supervisor, server } = setup({ startTimeoutMs: 50 });
    server.startFailures = ["hang"];
    expect((await supervisor.start()).error).toMatchObject({
      code: "start_timeout",
      component: "server",
    });
  });

  it("restarts a component that exits, with growing backoff", async () => {
    const { supervisor, temporal, statuses } = setup({
      backoff: { initialMs: 20, maxMs: 1_000 },
    });
    await supervisor.start();
    const started = Date.now();
    temporal.crash();
    await until(() => temporal.starts === 2 && stateOf(supervisor, "temporal")?.state === "ready");
    const first = Date.now() - started;
    temporal.crash();
    await until(() => temporal.starts === 3 && stateOf(supervisor, "temporal")?.state === "ready");
    const second = Date.now() - started - first;
    expect(first).toBeGreaterThanOrEqual(18);
    expect(second).toBeGreaterThanOrEqual(38);
    expect(stateOf(supervisor, "temporal")?.restarts).toBe(2);
    expect(statuses.some((status) => status.phase === "degraded")).toBe(true);
    expect(supervisor.status().phase).toBe("ready");
    await supervisor.stop();
  });

  it("restarts a component after repeated failed health checks", async () => {
    const { supervisor, server } = setup();
    await supervisor.start();
    // Unhealthy until it is restarted.
    server.afterStart = () => {
      server.healthy = true;
    };
    server.healthy = false;
    await until(() => stateOf(supervisor, "server")?.state === "unhealthy");
    expect(supervisor.status().phase).toBe("degraded");
    await until(() => supervisor.status().phase === "ready");
    expect(stateOf(supervisor, "server")?.restarts).toBe(1);
    await supervisor.stop();
  });

  it("does not judge a component while one it needs is down", async () => {
    const { supervisor, postgres, server } = setup({ backoff: { initialMs: 200, maxMs: 200 } });
    await supervisor.start();
    server.healthy = false;
    postgres.crash();
    await until(() => stateOf(supervisor, "postgres")?.state === "restarting");
    await new Promise((resolve) => setTimeout(resolve, 100));
    // Postgres is still waiting out its backoff: the server was not restarted meanwhile.
    expect(server.starts).toBe(1);
    server.healthy = true;
    await until(() => supervisor.status().phase === "ready");
    await supervisor.stop();
  });

  it("stops everything with crash_loop after too many restarts, until retry()", async () => {
    const { supervisor, postgres, log } = setup();
    await supervisor.start();
    for (let crash = 0; crash < 4; crash += 1) {
      await until(() => stateOf(supervisor, "postgres")?.state === "ready");
      postgres.crash();
    }
    await until(() => supervisor.status().phase === "failed");
    const failed = supervisor.status();
    expect(failed.error).toEqual({
      code: "crash_loop",
      component: "postgres",
      messageKey: "controlPlane.error.crash_loop",
    });
    expect(failed.components.map((each) => each.state)).toEqual(["failed", "stopped", "stopped"]);
    expect(log.slice(-2)).toEqual(["stop temporal", "stop postgres"]);

    const retried = await supervisor.retry();
    expect(retried.phase).toBe("ready");
    expect(retried.error).toBeNull();
    expect(retried.components.every((each) => each.restarts === 0)).toBe(true);
    await supervisor.stop();
  });

  it("keeps restarting while starts fail, then counts it as a crash loop", async () => {
    const { supervisor, temporal } = setup();
    await supervisor.start();
    temporal.startFailures = [new Error("1"), new Error("2"), new Error("3"), new Error("4")];
    temporal.crash();
    await until(() => supervisor.status().phase === "failed");
    expect(supervisor.status().error?.code).toBe("crash_loop");
    expect(temporal.starts).toBe(4);
  });

  it("stop() during a start leaves nothing running and nothing starting afterwards", async () => {
    const { supervisor, temporal, server } = setup();
    temporal.startFailures = ["hang"];
    const starting = supervisor.start();
    await until(() => temporal.starts === 1);
    await supervisor.stop();
    await starting;
    expect(server.starts).toBe(0);
    expect(supervisor.status().phase).toBe("stopped");
  });

  it("start() twice returns the same run", async () => {
    const { supervisor, postgres } = setup();
    const [first, second] = await Promise.all([supervisor.start(), supervisor.start()]);
    expect(first).toEqual(second);
    expect(postgres.starts).toBe(1);
    await supervisor.stop();
  });
});

describe("Supervisor start timeout", () => {
  it("waits for a cut-off start to settle, then stops what it left running", async () => {
    const log: string[] = [];
    const postgres = new FakeComponent("postgres", log);
    let running = false;
    // A start that ignores the deadline for a while, then "spawns" anyway.
    const slow: Component = {
      name: "temporal",
      async start(signal) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        running = true;
        if (signal.aborted) throw new Error("aborted after spawning");
      },
      stop() {
        running = false;
        return Promise.resolve();
      },
      check: () => Promise.resolve(true),
      onExit: () => undefined,
    };
    const supervisor = new Supervisor({ components: [postgres, slow], logger, startTimeoutMs: 20 });
    const status = await supervisor.start();
    expect(status.error).toMatchObject({ code: "start_timeout", component: "temporal" });
    // Past the moment the late start "spawned": nothing may be left running.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(running).toBe(false);
  });
});
