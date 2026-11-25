import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { createServer } from "node:net";

import {
  type ControlPlaneStatus,
  controlPlaneError,
  type ControlPlaneError,
  type ControlPlaneErrorCode,
  type ControlPlanePhase,
} from "./status.js";
import { socketFetch } from "./socket.js";

/** How long `install` and `start` may take. The first start downloads PostgreSQL. */
const BRING_UP_MS = 6 * 60_000;
const STATUS_MS = 30_000;
/** After SIGTERM, wait this long for the child to exit and print Health before SIGKILL. */
const KILL_GRACE_MS = 5_000;

/** What `appnode status` prints. */
interface Health {
  service?: string;
  local?: string;
  listen?: string;
  answers?: boolean;
  problem?: string;
}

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
  /** The `appnode` program. */
  binary: string;
  /**
   * When set, the child gets `APPNODE_ROOT` so the install does not replace the service the
   * person already has. Unset in the packaged app: the desktop and `appnode status` share one node.
   */
  root?: string;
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
  private phase: ControlPlanePhase = "stopped";
  private error: ControlPlaneError | null = null;
  private url: string | null = null;
  private socket: string | null = null;
  private readonly listeners = new Set<(status: ControlPlaneStatus) => void>();
  private bringing: Promise<void> | null = null;

  constructor(options: LocalNodeOptions) {
    this.options = options;
    this.logger = options.log ?? stderrLog();
  }

  status(): ControlPlaneStatus {
    const state =
      this.phase === "ready"
        ? "ready"
        : this.phase === "failed"
          ? "failed"
          : this.phase === "starting"
            ? "starting"
            : "stopped";
    return {
      phase: this.phase,
      components: [{ name: "server", state, restarts: 0, lastError: this.error }],
      serverUrl: this.url,
      error: this.error,
      setupCodeAvailable: false,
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
    this.failWith(null);
    this.setPhase("starting");
    try {
      await access(this.options.binary);
    } catch {
      this.fail("binary_missing", "the node program is not in the app");
      return;
    }
    const deadline = Date.now() + BRING_UP_MS;
    let result = await this.run(["status"], STATUS_MS);
    if (result.health === null) {
      this.fail("start_failed", detailOf(result, "appnode status did not answer"));
      return;
    }
    if (result.health.service === "not_installed") {
      const port = await freePort();
      if (port === null) {
        this.fail("port_unavailable", "no free port on 127.0.0.1");
        return;
      }
      const args = ["install", "--port", String(port), "--rp-id", this.options.rpId];
      for (const origin of this.options.origins) args.push("--origin", origin);
      result = await this.run(args, remainingMs(deadline));
    } else if (result.health.answers !== true) {
      result = await this.run(["start"], remainingMs(deadline));
    }
    // Linux: `enable --now` can leave the unit coming up after the install CLI exits (or is
    // SIGTERM'd). Keep asking status until the node answers or the bring-up budget ends.
    if (!isReady(result.health) && shouldKeepWaiting(result.health)) {
      result = await this.waitUntilReady(deadline, result);
    }
    const health = result.health;
    if (!isReady(health)) {
      this.fail("start_timeout", detailOf(result, "the node did not answer"));
      return;
    }
    this.socket = health.local;
    this.url = health.listen ? `http://${health.listen}` : "http://127.0.0.1";
    this.error = null;
    this.setPhase("ready");
  }

  /**
   * Polls `appnode status` until the node answers. Stops early when nothing is installed — the
   * install never registered a unit.
   */
  private async waitUntilReady(deadline: number, previous: CommandResult): Promise<CommandResult> {
    let result = previous;
    while (!isReady(result.health) && Date.now() < deadline) {
      if (!shouldKeepWaiting(result.health)) return result;
      await sleep(1_000);
      result = await this.run(["status"], Math.min(STATUS_MS, remainingMs(deadline)));
    }
    return result;
  }

  private fail(code: ControlPlaneErrorCode, detail: string): void {
    this.logger.error({ code, detail }, "the node did not start");
    this.failWith(controlPlaneError(code, "server"));
    this.setPhase("failed");
  }

  private failWith(error: ControlPlaneError | null): void {
    this.error = error;
    if (error !== null) {
      this.url = null;
      this.socket = null;
    }
  }

  private setPhase(phase: ControlPlanePhase): void {
    this.phase = phase;
    const status = this.status();
    for (const listener of this.listeners) listener(status);
  }

  private run(args: string[], timeoutMs: number): Promise<CommandResult> {
    return new Promise((resolve) => {
      if (timeoutMs <= 0) {
        resolve({ health: null, stderr: "bring-up budget exhausted", code: null });
        return;
      }
      const child = spawn(this.options.binary, args, {
        env: {
          ...(this.options.env ?? process.env),
          ...(this.options.root === undefined ? {} : { APPNODE_ROOT: this.options.root }),
        },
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

function isReady(health: Health | null): health is Health & { local: string } {
  return health?.answers === true && health.local !== undefined && health.local !== "";
}

/** Whether a failed install/start still left a unit that may answer if we keep polling. */
function shouldKeepWaiting(health: Health | null): boolean {
  if (health === null) return true;
  return health.service === "running" || health.service === "stopped";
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
    return JSON.parse(text) as Health;
  } catch {
    // `install` may print a warning line before the JSON object.
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(text.slice(start, end + 1)) as Health;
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
