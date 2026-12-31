import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { createServer } from "node:net";

import { z } from "zod";

import {
  type ControlPlaneStatus,
  controlPlaneError,
  type ControlPlaneError,
  type ControlPlaneErrorCode,
  type ControlPlanePhase,
  type ControlPlaneProgress,
  type ControlPlaneStage,
} from "./status.js";
import { windowsServiceCommand } from "./windows-service.js";
import { socketFetch } from "./socket.js";

/** How long `install` and `start` may take. The first start downloads PostgreSQL. */
const BRING_UP_MS = 6 * 60_000;
const STATUS_MS = 30_000;
/** After SIGTERM, wait this long for the child to exit and print Health before SIGKILL. */
const KILL_GRACE_MS = 5_000;

/** What `diwan status` prints. */
const healthSchema = z.object({
  service: z.string().optional(),
  desktopVersion: z.number().optional(),
  local: z.string().optional(),
  listen: z.string().optional(),
  rpId: z.string().optional(),
  origins: z.array(z.string()).optional(),
  answers: z.boolean().optional(),
  problem: z.string().optional(),
});
type Health = z.infer<typeof healthSchema>;

interface CommandResult {
  health: Health | null;
  stderr: string;
  code: number | null;
}

export interface NodeLog {
  info(fields: object, message: string): void;
  warn(fields: object, message: string): void;
  error(fields: object, message: string): void;
}

export interface LocalNodeOptions {
  /** The `diwan` program. */
  binary: string;
  /**
   * When set, the child gets `DIWAN_NODE_ROOT` so the install does not replace the service the
   * person already has. Unset in the packaged app: the desktop and `diwan status` share one node.
   */
  root?: string;
  packaged?: boolean;
  rpId: string;
  origins: readonly string[];
  log?: NodeLog;
  env?: NodeJS.ProcessEnv;
}

/**
 * The node on this Mac (DIW-975). The desktop finds it or installs it, then talks to its local
 * socket. Quitting the app does not stop the node: a run in progress and the API keep going.
 */
export class LocalNode {
  readonly logger: NodeLog;
  private readonly options: LocalNodeOptions;
  private phase: Extract<ControlPlanePhase, "stopped" | "starting" | "ready" | "failed"> =
    "stopped";
  private error: ControlPlaneError | null = null;
  private url: string | null = null;
  private socket: string | null = null;
  private progress: ControlPlaneProgress | undefined = undefined;
  private readonly listeners = new Set<(status: ControlPlaneStatus) => void>();
  private bringing: Promise<void> | null = null;

  constructor(options: LocalNodeOptions) {
    this.options = options;
    this.logger = options.log ?? stderrLog();
  }

  status(): ControlPlaneStatus {
    return {
      phase: this.phase,
      components: [{ name: "server", state: this.phase, restarts: 0, lastError: this.error }],
      serverUrl: this.url,
      error: this.error,
      setupCodeAvailable: false,
      ...(this.progress === undefined ? {} : { progress: this.progress }),
    };
  }

  /** The loopback URL callers that cannot use the socket dial (`http://127.0.0.1:<port>`). */
  serverUrl(): string | null {
    return this.url;
  }

  /** The Unix socket or named pipe the main process dials. */
  socketPath(): string | null {
    return this.socket;
  }

  /** `fetch` for this Mac's node, or undefined until it is ready. */
  socketFetch(): typeof fetch | undefined {
    return this.socket === null ? undefined : socketFetch(this.socket);
  }

  /** This machine does not type a setup code (the node listens on loopback and the local socket). */
  setupCode(): null {
    return null;
  }

  subscribe(each: (status: ControlPlaneStatus) => void): () => void {
    this.listeners.add(each);
    return () => this.listeners.delete(each);
  }

  /** Finds the node, or installs and starts it. A node that is already answering is left as it is. */
  start(): Promise<void> {
    this.bringing ??= this.bringUp().finally(() => {
      this.bringing = null;
    });
    return this.bringing;
  }

  retry(): Promise<ControlPlaneStatus> {
    return this.start().then(() => this.status());
  }

  /**
   * The app is leaving this Mac's node, or quitting. The service keeps running: a client does
   * not own it.
   */
  stop(): Promise<void> {
    return Promise.resolve();
  }

  private async bringUp(): Promise<void> {
    this.clearEndpoints(null);
    this.setProgress("checking", 12);
    this.setPhase("starting");
    try {
      await access(this.options.binary);
    } catch {
      this.fail("binary_missing", "the node program is not in the app");
      return;
    }
    const deadline = Date.now() + BRING_UP_MS;
    let result = await this.run(["status"], STATUS_MS);
    if (!result.health?.service) {
      this.fail("start_failed", detailOf(result, "Local node status did not answer"));
      return;
    }
    const prepared = await this.prepareService(result.health, result, deadline);
    if (prepared === null) return;
    result = prepared;
    // Linux: `enable --now` can leave the unit serving after the install CLI returns a zero-value
    // Health on an early error (or is SIGTERM'd). Always re-check status, then poll while the
    // unit exists.
    if (!isReady(result.health)) {
      this.setProgress("connecting", 84);
      result = await this.waitUntilReady(deadline, result);
    }
    const health = result.health;
    if (installBlocked(health)) {
      this.fail("install_blocked", detailOf(result, "clean installation required"));
      return;
    }
    if (!isReady(health)) {
      this.fail("start_timeout", detailOf(result, "the node did not answer"));
      return;
    }
    this.socket = health.local;
    this.url = health.listen ? `http://${health.listen}` : "http://127.0.0.1";
    this.error = null;
    this.progress = { stage: "ready", percent: 100 };
    this.setPhase("ready");
  }

  private async prepareService(
    health: Health,
    result: CommandResult,
    deadline: number,
  ): Promise<CommandResult | null> {
    if (installBlocked(health)) {
      this.fail("install_blocked", detailOf(result, "clean installation required"));
      return null;
    }
    const install = health.service === "not_installed";
    if (install || this.needsDesktopConfiguration(health)) {
      return this.configureService(install, deadline);
    }
    if (health.answers === true) return result;
    this.setProgress("starting", 68);
    const started = await this.manage(["start"], remainingMs(deadline));
    if (this.options.packaged && process.platform === "win32" && started.code !== 0) {
      this.fail("start_failed", detailOf(started, "the Windows service could not be started"));
      return null;
    }
    return started;
  }

  private needsDesktopConfiguration(health: Health): boolean {
    return (
      health.rpId !== this.options.rpId ||
      !this.options.origins.every((origin) => health.origins?.includes(origin)) ||
      !health.listen
    );
  }

  private async configureService(
    install: boolean,
    deadline: number,
  ): Promise<CommandResult | null> {
    this.setProgress(install ? "installing" : "configuring", install ? 38 : 48);
    const port = await freePort();
    if (port === null) {
      this.fail("port_unavailable", "no free port on 127.0.0.1");
      return null;
    }
    const args = [
      install ? "install" : "configure-desktop",
      "--port",
      String(port),
      "--rp-id",
      this.options.rpId,
    ];
    for (const origin of this.options.origins) args.push("--origin", origin);
    const result = await this.manage(args, remainingMs(deadline));
    if (
      (!install || (process.platform === "win32" && this.options.packaged)) &&
      result.code !== 0
    ) {
      this.fail(
        "start_failed",
        detailOf(result, "the installed node is incompatible with this desktop"),
      );
      return null;
    }
    return result;
  }

  /**
   * Polls `diwan status` until the node answers. Stops early after repeated `not_installed`
   * — the install never registered a unit.
   */
  private async waitUntilReady(deadline: number, previous: CommandResult): Promise<CommandResult> {
    let result = previous;
    let notInstalled = 0;
    while (!isReady(result.health) && Date.now() < deadline) {
      if (installBlocked(result.health)) return result;
      await sleep(1_000);
      result = await this.run(["status"], Math.min(STATUS_MS, remainingMs(deadline)));
      if (result.health?.service === "running") {
        this.setProgress("connecting", 92);
      } else if (result.health?.service === "stopped") {
        this.setProgress("starting", 74);
      }
      if (result.health?.service === "not_installed") {
        notInstalled += 1;
        if (notInstalled >= 2) return result;
      } else {
        notInstalled = 0;
      }
    }
    return result;
  }

  private fail(code: ControlPlaneErrorCode, detail: string): void {
    this.logger.error({ code, detail }, "the node did not start");
    this.progress = undefined;
    this.clearEndpoints(controlPlaneError(code, "server"));
    this.setPhase("failed");
  }

  private clearEndpoints(error: ControlPlaneError | null): void {
    this.error = error;
    this.url = null;
    this.socket = null;
  }

  private setProgress(stage: ControlPlaneStage, percent: number): void {
    if (this.progress?.stage === stage && this.progress.percent === percent) return;
    this.progress = { stage, percent };
    if (this.phase === "starting") this.emit();
  }

  private setPhase(phase: LocalNode["phase"]): void {
    this.phase = phase;
    this.emit();
  }

  private emit(): void {
    const status = this.status();
    for (const listener of this.listeners) listener(status);
  }

  private async manage(args: string[], timeoutMs: number): Promise<CommandResult> {
    if (process.platform !== "win32" || !this.options.packaged) return this.run(args, timeoutMs);
    let command: ReturnType<typeof windowsServiceCommand>;
    try {
      command = windowsServiceCommand(args, this.options.binary);
    } catch {
      return { code: null, health: null, stderr: "could not prepare the Windows service command" };
    }
    const result = await this.run(command.args, timeoutMs, command.binary, command.env);
    return result.code === 0 ? this.run(["status"], STATUS_MS) : result;
  }

  private run(
    args: string[],
    timeoutMs: number,
    binary = this.options.binary,
    extraEnv: NodeJS.ProcessEnv = {},
  ): Promise<CommandResult> {
    return new Promise((resolve) => {
      if (timeoutMs <= 0) {
        resolve({ health: null, stderr: "bring-up budget exhausted", code: null });
        return;
      }
      const env = { ...(this.options.env ?? process.env), ...extraEnv };
      if (this.options.root !== undefined) env["DIWAN_NODE_ROOT"] = this.options.root;
      else if (this.options.packaged) delete env["DIWAN_NODE_ROOT"];
      const child = spawn(binary, args, {
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (value: CommandResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(termTimer);
        clearTimeout(killTimer);
        resolve(value);
      };
      // SIGTERM first so `install` can print Health on its way out; SIGKILL if it ignores that.
      const termTimer = setTimeout(() => {
        child.kill("SIGTERM");
      }, timeoutMs);
      const killTimer = setTimeout(() => {
        child.kill("SIGKILL");
        finish({ health: parseHealth(stdout), stderr, code: null });
      }, timeoutMs + KILL_GRACE_MS);
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        stdout += chunk;
      });
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk: string) => {
        stderr += chunk;
      });
      child.on("error", () => {
        finish({ health: null, stderr, code: null });
      });
      child.on("close", (code) => {
        // Keep a parsed body even on a non-zero exit: waitHealthy prints Health with problem.
        finish({ health: parseHealth(stdout), stderr, code });
      });
    });
  }
}

// The service and the desktop must change configuration versions together.
// Install may briefly return empty Health while the OS registers the service.
function installBlocked(health: Health | null): boolean {
  if (!health) return false;
  if (health.service === "install_blocked") return true;
  if (health.desktopVersion !== undefined) return health.desktopVersion !== 2;
  return !!health.service && health.service !== "not_installed";
}

function isReady(health: Health | null): health is Health & { local: string } {
  return (
    health?.service === "running" &&
    health.answers === true &&
    health.local !== undefined &&
    health.local !== ""
  );
}

function remainingMs(deadline: number): number {
  return Math.max(0, deadline - Date.now());
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function detailOf(result: CommandResult, fallback: string): string {
  const problem = result.health?.problem?.trim();
  if (problem !== undefined && problem !== "") return problem;
  const err = result.stderr.trim().split("\n").at(-1)?.trim();
  if (err !== undefined && err !== "") return err.slice(0, 300);
  return fallback;
}

function parseHealth(stdout: string): Health | null {
  const text = stdout.trim();
  if (text === "") return null;
  try {
    return healthSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    // `install` may print a warning line before the JSON object.
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return healthSchema.safeParse(JSON.parse(text.slice(start, end + 1))).data ?? null;
    } catch {
      return null;
    }
  }
}

function freePort(): Promise<number | null> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => {
      resolve(null);
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : null;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

function stderrLog(): NodeLog {
  const write = (level: string, fields: object, message: string) => {
    process.stderr.write(`${JSON.stringify({ level, message, ...fields })}\n`);
  };
  return {
    info: (fields, message) => {
      write("info", fields, message);
    },
    warn: (fields, message) => {
      write("warn", fields, message);
    },
    error: (fields, message) => {
      write("error", fields, message);
    },
  };
}
