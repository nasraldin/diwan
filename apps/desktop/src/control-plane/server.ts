import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";

import {
  EmbeddedChildMessage,
  type EmbeddedFailure,
  type EmbeddedStartInput,
} from "@diwan/server/embedded-protocol";
import type { Logger } from "pino";

import { type Runtime, childEnvironment } from "./guarded.js";
import type { DataLayout } from "./layout.js";
import { isAlive, terminate } from "./processes.js";
import { RotatingLog } from "./rotating-log.js";
import type { ControlPlaneState } from "./state.js";
import { ControlPlaneFailure, type SetupCodeInfo } from "./status.js";
import type { Component } from "./supervisor.js";

/** The port the API prefers, as in Compose (docs/03 §2.1); another free one if it is taken. */
export const PREFERRED_SERVER_PORT = 4310;

/**
 * How many ports one start tries. A port is checked free and then bound by the API process a
 * second or more later (after its migrations), so another program can take it in between; the
 * start then moves to another free port instead of failing. Three makes a repeat collision on a
 * fresh OS-chosen port practically impossible while a real bind problem still surfaces quickly.
 */
export const SERVER_PORT_ATTEMPTS = 3;

/** The API reported `port_in_use`: the start may try another port. */
class PortTaken extends ControlPlaneFailure {}

type LogLevel = EmbeddedStartInput["logLevel"];

export interface ServerComponentOptions {
  layout: DataLayout;
  state: ControlPlaneState;
  runtime: Pick<Runtime, "nodePath">;
  logger: Logger;
  /** `@diwan/server/embedded`, the server's child-process entry. */
  embeddedEntry: string;
  /** The embedded Postgres URL (holds its password: passed over IPC, never logged). */
  databaseUrl: () => string;
  /** The server secret key from the Keychain (passed over IPC, never logged). */
  secretKey: () => Buffer;
  logLevel: LogLevel;
  /**
   * The port to use when it is free and none is recorded yet; `null` for any free port.
   * {@link PREFERRED_SERVER_PORT} by default.
   */
  preferredPort?: number | null;
  allowedOrigins?: readonly string[];
  webauthn?: { rpId: string; origins: readonly string[] };
  /** The first-run setup code when the server makes one, and null when it is no longer valid. */
  onSetupCode: (info: SetupCodeInfo | null) => void;
  /** Called when the URL changes (null while it is not listening). */
  onUrl: (url: string | null) => void;
}

const failureDetail: Record<EmbeddedFailure, string> = {
  port_in_use: "the API port was taken",
  database_unavailable: "the API could not reach the database",
  bad_start: "the API refused its start message",
  start_failed: "the API failed to start",
};

/**
 * The API server (`startServer`) in its own Node.js process, because Electron's runtime has no
 * argon2 (docs/03 §2.1 Modes). It listens on 127.0.0.1, gets its options over the IPC channel,
 * and exits by itself when the app dies (the channel closes).
 */
export class ServerComponent implements Component {
  readonly name = "server" as const;
  private readonly options: ServerComponentOptions;
  private readonly logger: Logger;
  private child: ChildProcess | null = null;
  private url: string | null = null;
  private log: RotatingLog | null = null;
  private exitListener: (() => void) | null = null;

  constructor(options: ServerComponentOptions) {
    this.options = options;
    this.logger = options.logger.child({ component: "server" });
  }

  onExit(listener: () => void): void {
    this.exitListener = listener;
  }

  async start(signal: AbortSignal): Promise<void> {
    const { state } = this.options;
    const preferred =
      this.options.preferredPort === undefined ? PREFERRED_SERVER_PORT : this.options.preferredPort;
    let port = await state.port("server", preferred ?? undefined);
    let attempt = 1;
    const step = async (): Promise<boolean> => {
      try {
        await this.startOn(port, signal);
        return false;
      } catch (error) {
        if (!(error instanceof PortTaken) || attempt >= SERVER_PORT_ATTEMPTS || signal.aborted) {
          throw error;
        }
        // The failed process exits by itself; wait for it before the next one starts.
        await this.stop();
        this.logger.warn({ port, attempt }, "the API port was taken; trying another");
        port = await state.replacePort("server");
        attempt += 1;
        return true;
      }
    };
    const __poll_step = (): Promise<void> =>
      step().then((again) => (again ? __poll_step() : undefined));
    await __poll_step();
  }

  /** One API process on `port`, resolved once it listens. */
  private async startOn(port: number, signal: AbortSignal): Promise<void> {
    const { runtime, embeddedEntry } = this.options;
    this.log ??= new RotatingLog(join(this.options.layout.logsDir, "server.log"));
    const log = this.log;
    // The data folder in argv only names the process in `ps`; the server does not read it.
    const child = spawn(
      runtime.nodePath,
      [embeddedEntry, "--diwan-data-dir", this.options.layout.root],
      {
        stdio: ["ignore", "pipe", "pipe", "ipc"],
        env: childEnvironment(),
      },
    );
    this.child = child;
    child.stdout?.on("data", (chunk: Buffer) => log.write(chunk));
    child.stderr?.on("data", (chunk: Buffer) => log.write(chunk));

    const ready = new Promise<string>((resolve, reject) => {
      const onAbort = () => {
        reject(new ControlPlaneFailure("start_timeout", "server", "gave up waiting"));
      };
      if (signal.aborted) onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
      child.on("message", (raw: unknown) => {
        const parsed = EmbeddedChildMessage.safeParse(raw);
        if (!parsed.success) {
          this.logger.warn("ignored a malformed message from the API process");
          return;
        }
        const message = parsed.data;
        switch (message.type) {
          case "setup_code":
            this.options.onSetupCode({ code: message.code, expiresAt: message.expiresAt });
            break;
          case "listening":
            signal.removeEventListener("abort", onAbort);
            resolve(message.url);
            break;
          case "failed":
            signal.removeEventListener("abort", onAbort);
            this.logger.error(
              {
                reason: message.reason,
                errorType: message.errorType,
                errorCode: message.errorCode,
              },
              "API failed to start",
            );
            reject(
              new (message.reason === "port_in_use" ? PortTaken : ControlPlaneFailure)(
                "start_failed",
                "server",
                failureDetail[message.reason],
              ),
            );
            break;
        }
      });
      // Persistent: a ChildProcess emits "error" for a failed spawn and also for a failed IPC
      // write (the API process died); an unhandled one would crash the app.
      child.on("error", (error: NodeJS.ErrnoException) => {
        if (child.pid === undefined) {
          reject(
            new ControlPlaneFailure("binary_missing", "server", "cannot run Node.js", {
              cause: error,
            }),
          );
          return;
        }
        this.logger.warn({ errorCode: error.code }, "API process channel failed");
      });
      child.once("exit", (code, exitSignal) => {
        reject(
          new ControlPlaneFailure(
            "start_failed",
            "server",
            `exited while starting (${String(code ?? exitSignal)})`,
          ),
        );
      });
    });
    child.once("exit", (code, exitSignal) => {
      if (this.child !== child) return;
      this.child = null;
      this.setUrl(null);
      this.options.onSetupCode(null);
      this.logger.warn({ code, signal: exitSignal }, "API exited");
      this.exitListener?.();
    });

    const start: EmbeddedStartInput = {
      type: "start",
      databaseUrl: this.options.databaseUrl(),
      host: "127.0.0.1",
      port,
      logLevel: this.options.logLevel,
      secretKey: this.options.secretKey().toString("base64"),
      allowedOrigins: [...(this.options.allowedOrigins ?? [])],
      ...(this.options.webauthn === undefined
        ? {}
        : {
            webauthn: {
              rpId: this.options.webauthn.rpId,
              origins: [...this.options.webauthn.origins],
            },
          }),
    };
    // A failed send means the process died; its exit rejects `ready` with a typed error.
    if (child.connected) {
      child.send(start, (error) => {
        if (error !== null) this.logger.warn("could not send the start message to the API");
      });
    }
    const url = await ready;
    this.setUrl(url);
    this.logger.info({ url }, "API ready");
  }

  async stop(): Promise<void> {
    const child = this.child;
    this.child = null;
    this.setUrl(null);
    this.options.onSetupCode(null);
    if (child === null) return;
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise<void>((resolve) => {
      child.once("exit", () => {
        resolve();
      });
    });
    if (child.connected) {
      child.send({ type: "stop" }, (error) => {
        // The channel broke after the check: fall back to a signal.
        if (error !== null) child.kill("SIGTERM");
      });
    } else {
      child.kill("SIGTERM");
    }
    const timeout = new Promise<"timeout">((resolve) => {
      setTimeout(() => {
        resolve("timeout");
      }, 15_000).unref();
    });
    if ((await Promise.race([exited, timeout])) === "timeout" && child.pid !== undefined) {
      this.logger.warn("API did not stop in time; killing it");
      if (isAlive(child.pid)) await terminate(child.pid, [["SIGTERM", 5_000]]);
    }
    this.logger.info("API stopped");
  }

  async check(): Promise<boolean> {
    if (this.child === null || this.url === null) return false;
    try {
      const response = await fetch(`${this.url}/v1/health`, {
        signal: AbortSignal.timeout(2_000),
      });
      await response.body?.cancel();
      return response.status === 200;
    } catch {
      return false;
    }
  }

  private setUrl(url: string | null): void {
    if (this.url === url) return;
    this.url = url;
    this.options.onUrl(url);
  }
}
