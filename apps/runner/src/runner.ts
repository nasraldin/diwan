import { hostname, platform as osPlatform } from "node:os";

import type { AgentAdapter } from "@repo/adapters";
import {
  EnrollRunnerRequest,
  EnrollmentToken,
  type Runner,
  Runner as RunnerSchema,
  type RunnerOs,
  type RunnerTool,
} from "@repo/contracts";
import { type Logger, pino } from "pino";

import manifest from "../package.json" with { type: "json" };
import { type ConnectionState, RunnerConnection } from "./connection.js";
import { HomeFolder, type MachineFile } from "./home.js";
import { loadPrivateKey, newKeyPair, storePrivateKey } from "./identity.js";
import { KEYCHAIN_SERVICE, type KeyStore, openKeyStore } from "./keystore.js";
import { Outbox } from "./outbox.js";
import { SecretRegistry, redactingLogger } from "./redact.js";
import { RunManager } from "./runs.js";
import { type ScanOptions, scanTools } from "./scan.js";
import { type TailnetStatus, resolveServerUrl } from "./transport.js";

export const RUNNER_VERSION = manifest.version;

/** This machine's OS as the server names it. */
export function currentOs(platform: NodeJS.Platform = osPlatform()): RunnerOs {
  if (platform === "darwin") return "macos";
  if (platform === "win32") return "windows";
  return "linux";
}

/** The machine's name: the host name without `.local`. */
export function defaultMachineName(): string {
  return (
    hostname()
      .replace(/\.local$/, "")
      .slice(0, 64) || "Machine"
  );
}

/** Key stores for the identity and for run secrets; the OS keychain unless `file` is chosen. */
export interface KeyStores {
  identity: KeyStore;
  secrets: KeyStore;
}

export function keyStoresFor(kind: "keychain" | "file", home: HomeFolder): KeyStores {
  const folder = `${home.internal}/keys`;
  return {
    identity: openKeyStore(kind, KEYCHAIN_SERVICE.identity, folder),
    secrets: openKeyStore(kind, KEYCHAIN_SERVICE.secrets, folder),
  };
}

export class EnrollmentError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "EnrollmentError";
    this.status = status;
  }
}

export interface EnrollOptions {
  /** The Moca Studio server, e.g. `http://moca.tailnet:4310`. */
  serverUrl: string;
  /** The one-time enrollment token (`dwe_…`). */
  token: string;
  /** The Moca Studio folder; `~/Moca Studio` by default. */
  home?: string;
  name?: string;
  keyStore?: "keychain" | "file";
  /** Tests pass their own; the OS keychain otherwise. */
  keyStores?: KeyStores;
  /** How to ask the local tailscaled about the tailnet; the real `tailscale status` by default. */
  tailnet?: () => Promise<TailnetStatus | null>;
}

/**
 * Enrolls this machine (FR-55's install command and the desktop app both call it): creates the
 * home folder, makes an Ed25519 key pair, keeps the private key in the keychain, registers the
 * public key with the token, and writes `.moca/machine.json`.
 */
export async function enroll(
  options: EnrollOptions,
): Promise<{ runner: Runner; home: HomeFolder }> {
  // Checked before anything is created on disk or sent anywhere.
  const resolved = await resolveServerUrl(options.serverUrl, options.tailnet);
  if (!EnrollmentToken.safeParse(options.token).success) {
    throw new EnrollmentError(
      0,
      "That is not an enrollment token: copy the whole one-time code, starting dwe_",
    );
  }
  const home = await HomeFolder.open(options.home);
  const existing = await home.readMachine();
  if (existing !== null) {
    throw new EnrollmentError(
      0,
      `${home.root} already belongs to runner ${existing.runnerId}; revoke it first or use another folder`,
    );
  }
  const kind = options.keyStore ?? "keychain";
  const stores = options.keyStores ?? keyStoresFor(kind, home);
  const keys = newKeyPair();
  const name = options.name ?? defaultMachineName();
  const body = EnrollRunnerRequest.parse({
    token: options.token,
    name,
    os: currentOs(),
    publicKey: keys.publicKey,
  });
  const response = await fetch(`${resolved.url}/v1/runners`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const answer: unknown = await response.json().catch(() => null);
  if (response.status !== 201) {
    const code = (answer as { code?: string } | null)?.code ?? "unknown";
    throw new EnrollmentError(
      response.status,
      `The server refused to enroll this machine (${code})`,
    );
  }
  const runner = RunnerSchema.parse(answer);
  // Key first, machine.json second: a machine.json always has its key.
  await storePrivateKey(stores.identity, keys.keyId, keys.privateKey);
  const machine: MachineFile = {
    version: 1,
    runnerId: runner.id,
    name,
    // As given: every start verifies it again and connects to what it resolves to then.
    serverUrl: options.serverUrl.replace(/\/$/, ""),
    keyStore: stores.identity.kind,
    keyId: keys.keyId,
    enrolledAt: new Date().toISOString(),
  };
  await home.writeMachine(machine);
  return { runner, home };
}

export interface RunnerDaemonOptions {
  /** The Moca Studio folder of an enrolled machine; `~/Moca Studio` by default. */
  home?: string;
  /** Registered adapters (DIW-109/110 add claude-code and codex). */
  adapters?: readonly AgentAdapter[];
  maxConcurrency?: number;
  logger?: Logger;
  keyStores?: KeyStores;
  /** How to ask the local tailscaled about the tailnet; the real `tailscale status` by default. */
  tailnet?: () => Promise<TailnetStatus | null>;
  scan?: ScanOptions;
  /** Reconnect backoff (tests shorten it). */
  minBackoffMs?: number;
  maxBackoffMs?: number;
}

/**
 * The runner daemon (docs/03 §2.4), as a library so the desktop app can embed it and the
 * `moca-runner` CLI (launchd/systemd) can run it: scans tools, opens the outbox, closes runs
 * a previous process left open, connects to the server and runs what it is sent.
 */
export class RunnerDaemon {
  readonly home: HomeFolder;
  readonly machine: MachineFile;
  readonly runs: RunManager;
  readonly connection: RunnerConnection;
  private readonly outbox: Outbox;
  private tools: RunnerTool[];
  private readonly options: RunnerDaemonOptions;

  private constructor(init: {
    home: HomeFolder;
    machine: MachineFile;
    runs: RunManager;
    connection: RunnerConnection;
    outbox: Outbox;
    tools: RunnerTool[];
    options: RunnerDaemonOptions;
  }) {
    this.home = init.home;
    this.machine = init.machine;
    this.runs = init.runs;
    this.connection = init.connection;
    this.outbox = init.outbox;
    this.tools = init.tools;
    this.options = init.options;
  }

  static async start(options: RunnerDaemonOptions = {}): Promise<RunnerDaemon> {
    const home = await HomeFolder.open(options.home);
    const machine = await home.readMachine();
    if (machine === null) {
      throw new Error(`${home.root} has no enrolled runner; run moca-runner enroll first`);
    }
    // One registry of injected secrets, and a runner logger scrubbed against it everywhere.
    const secretRegistry = new SecretRegistry();
    const logger = redactingLogger(
      (options.logger ?? pino({ level: "info" })).child({ runnerId: machine.runnerId }),
      (text) => secretRegistry.text(text),
    );
    const stores = options.keyStores ?? keyStoresFor(machine.keyStore, home);
    const privateKey = await loadPrivateKey(stores.identity, machine.keyId);
    const adapters = options.adapters ?? [];
    const maxConcurrency = options.maxConcurrency ?? 2;
    const outbox = await Outbox.open(home.outbox);
    const runs = new RunManager({
      home,
      outbox,
      adapters,
      maxConcurrency,
      secrets: stores.secrets,
      logger,
      machineName: machine.name,
      secretRegistry,
    });
    await runs.recover();
    const tools = await scanTools(options.scan);
    const ref: { daemon?: RunnerDaemon } = {};
    const connection = new RunnerConnection({
      // Checked again at every start: machine.json is a file anyone with the account can edit,
      // and a tailnet peer's address is looked up afresh.
      serverUrl: (await resolveServerUrl(machine.serverUrl, options.tailnet)).url,
      runnerId: machine.runnerId,
      privateKey,
      outbox,
      logger,
      redact: (text) => runs.redact(text),
      ...(options.minBackoffMs === undefined ? {} : { minBackoffMs: options.minBackoffMs }),
      ...(options.maxBackoffMs === undefined ? {} : { maxBackoffMs: options.maxBackoffMs }),
      handlers: {
        hello: () =>
          Promise.resolve({
            kind: "hello" as const,
            runnerVersion: RUNNER_VERSION,
            name: machine.name,
            os: currentOs(),
            homeFolder: home.root,
            maxConcurrency,
            tools: ref.daemon?.tools ?? tools,
            adapters: adapters.map((adapter) => ({ id: adapter.id, version: adapter.version })),
            activeRuns: runs.activeRuns(),
          }),
        activeRuns: () => runs.activeRuns(),
        refused: (runId) => runs.discard(runId),
        scan: async () => ({
          kind: "scan" as const,
          tools: await (ref.daemon?.rescan() ?? scanTools(options.scan)),
        }),
        command: (message) => {
          switch (message.kind) {
            case "run.start":
              return runs.start(message.spec);
            case "run.send":
              return runs.send(message.runId, message.message);
            case "run.pause":
              return runs.pause(message.runId);
            case "run.stop":
              return runs.stop(message.runId);
            case "scan.request":
              return Promise.resolve(null);
          }
        },
      },
    });
    const daemon = new RunnerDaemon({ home, machine, runs, connection, outbox, tools, options });
    ref.daemon = daemon;
    connection.start();
    logger.info({ home: home.root, server: machine.serverUrl }, "runner started");
    return daemon;
  }

  get state(): ConnectionState {
    return this.connection.state;
  }

  /** The latest scan table. */
  get scan(): readonly RunnerTool[] {
    return this.tools;
  }

  /** Scans the tools again (S14 C1 “Re-scan”). */
  async rescan(): Promise<RunnerTool[]> {
    this.tools = await scanTools(this.options.scan);
    return this.tools;
  }

  /**
   * Pauses runs so they checkpoint, waits for their last events to reach the outbox, then
   * disconnects. Unsent events stay on disk and go out after the next start.
   */
  async stop(): Promise<void> {
    await this.runs.shutdown();
    await this.connection.stop();
    await this.outbox.release();
  }
}
