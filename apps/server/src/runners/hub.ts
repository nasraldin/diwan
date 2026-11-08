import { createPublicKey, randomUUID, verify } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

import {
  type ProviderAccount,
  RUNNER_CONNECT_WINDOW_SECONDS,
  RUNNER_HEARTBEAT_SECONDS,
  RUNNER_OFFLINE_SECONDS,
  type RunSpec,
  RunnerCloseCode,
  RunnerConnectHeader,
  type RunnerCommandError,
  RunnerMessage,
  type RunnerTool,
  ServerMessage,
  runnerConnectMessage,
} from "@diwan/contracts";
import type { Logger } from "pino";
import type { WebSocket } from "ws";

import type { Executor } from "../db/client.js";
import type { DomainEventInput, EventLog } from "../events/log.js";
import { LOCAL_CLI_PROVIDERS, type RunnerRecord, type RunnerStore, toRunner } from "./store.js";

/** The runner is not connected right now; the caller retries later or picks another runner. */
export class RunnerUnavailableError extends Error {
  readonly runnerId: string;
  constructor(runnerId: string) {
    super(`Runner ${runnerId} is not connected`);
    this.name = "RunnerUnavailableError";
    this.runnerId = runnerId;
  }
}

/** The runner answered a command with an error (at capacity, unknown adapter …). */
export class RunnerCommandFailedError extends Error {
  readonly error: RunnerCommandError;
  constructor(error: RunnerCommandError) {
    super(`${error.code}: ${error.message}`);
    this.name = "RunnerCommandFailedError";
    this.error = error;
  }
}

/** The run belongs to another runner, or to none. */
export class RunOwnershipError extends Error {
  readonly runId: string;
  constructor(runId: string, message: string) {
    super(message);
    this.name = "RunOwnershipError";
    this.runId = runId;
  }
}

/** The runner did not answer a command in time; it may or may not have carried it out. */
export class RunnerCommandTimeoutError extends Error {
  constructor(commandId: string) {
    super(`Runner did not answer command ${commandId} in time`);
    this.name = "RunnerCommandTimeoutError";
  }
}

export interface RunnerHubOptions {
  store: RunnerStore;
  eventLog: EventLog;
  logger: Logger;
  now: () => Date;
  /** Seconds between the runner's heartbeats; told to the runner in `welcome`. */
  heartbeatSeconds?: number;
  /** A connection silent for this long is dropped and its runner marked offline. */
  offlineAfterMs?: number;
  /** How often silent connections are looked for. */
  sweepIntervalMs?: number;
  /** How long a command waits for the runner's answer. */
  commandTimeoutMs?: number;
  /** How long a new connection has to send its hello. */
  helloTimeoutMs?: number;
}

interface Pending {
  resolve: () => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NONCE = /^[A-Za-z0-9_-]{43}$/;
const SIGNATURE = /^[A-Za-z0-9_-]{86}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const header = (headers: IncomingHttpHeaders, name: string): string | undefined => {
  const value = headers[name];
  return typeof value === "string" ? value : undefined;
};

/** One open runner connection. */
class Connection {
  readonly runnerId: string;
  readonly socket: WebSocket;
  readonly log: Logger;
  readonly pending = new Map<string, Pending>();
  lastSeen: number;
  helloed = false;
  /** Messages are handled one at a time, in order, so acks follow the runner's order. */
  queue: Promise<void> = Promise.resolve();

  constructor(runnerId: string, socket: WebSocket, log: Logger, now: number) {
    this.runnerId = runnerId;
    this.socket = socket;
    this.log = log;
    this.lastSeen = now;
  }

  send(message: ServerMessage): void {
    this.socket.send(JSON.stringify(ServerMessage.parse(message)));
  }
}

/**
 * The server side of the runner channel (docs/03 §2.4): authenticates runners, keeps their state
 * and tool scan, turns signed-in agent CLIs into implicit `localCli` accounts, stores run events
 * exactly once and acks them, and sends runs to runners. Workflows (DIW-2xx) and the desktop
 * (DIW-113) start runs through {@link RunnerHub.startRun}.
 */
export class RunnerHub {
  private readonly options: Required<RunnerHubOptions>;
  private readonly connections = new Map<string, Connection>();
  private sweeper: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(options: RunnerHubOptions) {
    this.options = {
      heartbeatSeconds: RUNNER_HEARTBEAT_SECONDS,
      offlineAfterMs: RUNNER_OFFLINE_SECONDS * 1000,
      sweepIntervalMs: 5_000,
      commandTimeoutMs: 30_000,
      helloTimeoutMs: 10_000,
      ...options,
    };
  }

  /** Marks every runner offline (no connection survives a restart) and starts the sweeper. */
  async start(): Promise<void> {
    const { store, eventLog } = this.options;
    await store.transaction(async (tx) => {
      const stale = await store.markAllOffline(tx);
      await eventLog.append(
        stale.map((runner) => ({ type: "runner.updated" as const, payload: toRunner(runner) })),
        tx,
      );
    });
    this.sweeper = setInterval(() => {
      this.sweep();
    }, this.options.sweepIntervalMs);
    this.sweeper.unref();
  }

  /** Stops the sweeper. Open sockets are closed by the WebSocket server on shutdown. */
  stop(): void {
    this.stopped = true;
    if (this.sweeper !== undefined) clearInterval(this.sweeper);
    for (const connection of this.connections.values()) {
      for (const pending of connection.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new RunnerUnavailableError(connection.runnerId));
      }
      connection.pending.clear();
    }
  }

  isConnected(runnerId: string): boolean {
    return this.connections.has(runnerId);
  }

  /**
   * Checks a connect request (docs/14 §3a): the runner's id, a time within
   * ±{@link RUNNER_CONNECT_WINDOW_SECONDS} of ours, a fresh random nonce, and an Ed25519
   * signature over them by the runner's enrolled key. Each nonce is accepted once. Null for every
   * kind of refusal, so a caller learns nothing about which runners exist.
   */
  async authenticate(headers: IncomingHttpHeaders): Promise<RunnerRecord | null> {
    const { store, now } = this.options;
    const runnerId = header(headers, RunnerConnectHeader.runnerId);
    const timestamp = header(headers, RunnerConnectHeader.timestamp);
    const nonce = header(headers, RunnerConnectHeader.nonce);
    const signature = header(headers, RunnerConnectHeader.signature);
    if (
      runnerId === undefined ||
      !UUID.test(runnerId) ||
      timestamp === undefined ||
      !TIMESTAMP.test(timestamp) ||
      nonce === undefined ||
      !NONCE.test(nonce) ||
      signature === undefined ||
      !SIGNATURE.test(signature)
    ) {
      return null;
    }
    const signedAt = Date.parse(timestamp);
    const current = now().getTime();
    const window = RUNNER_CONNECT_WINDOW_SECONDS * 1000;
    if (Number.isNaN(signedAt) || Math.abs(current - signedAt) > window) return null;

    const runner = await store.find(runnerId);
    if (runner?.revokedAt !== null) return null;
    let valid: boolean;
    try {
      const key = createPublicKey({
        key: Buffer.from(runner.publicKey, "base64url"),
        format: "der",
        type: "spki",
      });
      valid = verify(
        null,
        Buffer.from(runnerConnectMessage(runnerId, timestamp, nonce), "utf8"),
        key,
        Buffer.from(signature, "base64url"),
      );
    } catch {
      valid = false;
    }
    if (!valid) return null;
    // Kept until the signed time can no longer pass the window check, so no replay ever can.
    const fresh = await store.acceptNonce(
      runnerId,
      nonce,
      new Date(signedAt + window),
      new Date(current),
    );
    return fresh ? runner : null;
  }

  /** Takes over an authenticated socket. A newer connection of the same runner replaces this one. */
  attach(socket: WebSocket, runner: RunnerRecord): void {
    const log = this.options.logger.child({ runnerId: runner.id });
    const connection = new Connection(runner.id, socket, log, Date.now());
    const previous = this.connections.get(runner.id);
    this.connections.set(runner.id, connection);
    if (previous !== undefined) {
      this.failPending(previous);
      previous.socket.close(RunnerCloseCode.replaced, "replaced by a newer connection");
    }
    log.info("runner connected");

    const helloTimer = setTimeout(() => {
      if (!connection.helloed) {
        log.warn("runner sent no hello; closing");
        socket.close(RunnerCloseCode.protocolError, "hello expected");
      }
    }, this.options.helloTimeoutMs);
    helloTimer.unref();

    socket.on("message", (data: Buffer, isBinary: boolean) => {
      connection.lastSeen = Date.now();
      connection.queue = connection.queue
        .then(() => this.handle(connection, data, isBinary))
        .catch((error: unknown) => {
          log.error({ err: error }, "runner message failed");
          socket.close(1011, "server error");
        });
    });
    socket.on("close", (code) => {
      clearTimeout(helloTimer);
      this.failPending(connection);
      if (this.connections.get(runner.id) !== connection) return;
      this.connections.delete(runner.id);
      log.info({ code }, "runner disconnected");
      if (!this.stopped) {
        void this.markOffline(runner.id).catch((error: unknown) => {
          log.warn({ err: error }, "could not mark runner offline");
        });
      }
    });
    socket.on("error", (error) => {
      log.warn({ err: error }, "runner socket error");
    });

    connection.send({
      kind: "welcome",
      runnerId: runner.id,
      heartbeatSeconds: this.options.heartbeatSeconds,
    });
  }

  /** Closes a runner's connection, e.g. after it was revoked. */
  disconnect(runnerId: string, code: number, reason: string): void {
    this.connections.get(runnerId)?.socket.close(code, reason);
  }

  /**
   * Sends a run to a runner and waits until it has started (worktree ready, adapter running).
   * Safe to retry with the same spec: a runner that has the run already answers success, and a
   * run stays with the runner it was first sent to.
   */
  async startRun(runnerId: string, spec: RunSpec): Promise<void> {
    const connection = this.connected(runnerId);
    if (!(await this.options.store.assignRun(spec.runId, runnerId, spec.adapter))) {
      throw new RunOwnershipError(spec.runId, `Run ${spec.runId} belongs to another runner`);
    }
    await this.command(connection, (commandId) => ({ kind: "run.start", commandId, spec }));
  }

  /** Delivers an answer or a redirect to a running agent. */
  async sendToRun(runId: string, message: string): Promise<void> {
    const connection = await this.runConnection(runId);
    await this.command(connection, (commandId) => ({
      kind: "run.send",
      commandId,
      runId,
      message,
    }));
  }

  async pauseRun(runId: string): Promise<void> {
    const connection = await this.runConnection(runId);
    await this.command(connection, (commandId) => ({ kind: "run.pause", commandId, runId }));
  }

  async stopRun(runId: string): Promise<void> {
    const connection = await this.runConnection(runId);
    await this.command(connection, (commandId) => ({ kind: "run.stop", commandId, runId }));
  }

  /** Asks the runner to scan its tools again (S14 C1 “Re-scan”); the result arrives as `scan`. */
  async requestScan(runnerId: string): Promise<void> {
    await this.command(this.connected(runnerId), (commandId) => ({
      kind: "scan.request",
      commandId,
    }));
  }

  private connected(runnerId: string): Connection {
    const connection = this.connections.get(runnerId);
    if (connection === undefined) throw new RunnerUnavailableError(runnerId);
    return connection;
  }

  private async runConnection(runId: string): Promise<Connection> {
    const owner = await this.options.store.runOwner(runId);
    if (owner === null) throw new RunOwnershipError(runId, `Run ${runId} was never started`);
    return this.connected(owner);
  }

  private command(
    connection: Connection,
    build: (commandId: string) => ServerMessage,
  ): Promise<void> {
    const commandId = randomUUID();
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        connection.pending.delete(commandId);
        reject(new RunnerCommandTimeoutError(commandId));
      }, this.options.commandTimeoutMs);
      timer.unref();
      connection.pending.set(commandId, { resolve, reject, timer });
      try {
        connection.send(build(commandId));
      } catch (error) {
        clearTimeout(timer);
        connection.pending.delete(commandId);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private failPending(connection: Connection): void {
    for (const pending of connection.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new RunnerUnavailableError(connection.runnerId));
    }
    connection.pending.clear();
  }

  private sweep(): void {
    const cutoff = Date.now() - this.options.offlineAfterMs;
    for (const connection of this.connections.values()) {
      if (connection.lastSeen < cutoff) {
        connection.log.warn("runner missed its heartbeats; dropping it");
        // terminate, not close: a half-open socket would never answer the close handshake.
        connection.socket.terminate();
      }
    }
  }

  private async handle(connection: Connection, data: Buffer, isBinary: boolean): Promise<void> {
    if (this.connections.get(connection.runnerId) !== connection) return;
    let message: RunnerMessage;
    try {
      if (isBinary) throw new Error("binary frame");
      message = RunnerMessage.parse(JSON.parse(data.toString("utf8")));
    } catch (error) {
      connection.log.warn({ err: error }, "runner sent an invalid message");
      connection.socket.close(RunnerCloseCode.protocolError, "invalid message");
      return;
    }
    if (!connection.helloed && message.kind !== "hello") {
      connection.socket.close(RunnerCloseCode.protocolError, "hello expected");
      return;
    }
    switch (message.kind) {
      case "hello":
        await this.onHello(connection, message);
        return;
      case "heartbeat":
        await this.options.store.update(connection.runnerId, {
          lastHeartbeatAt: this.options.now(),
        });
        connection.send({ kind: "heartbeat.ack" });
        return;
      case "scan":
        await this.updateRunner(connection, { tools: message.tools });
        return;
      case "run.events":
        await this.onRunEvents(connection, message);
        return;
      case "command.result": {
        const pending = connection.pending.get(message.commandId);
        if (pending === undefined) return;
        connection.pending.delete(message.commandId);
        clearTimeout(pending.timer);
        if (message.error === null) pending.resolve();
        else pending.reject(new RunnerCommandFailedError(message.error));
        return;
      }
    }
  }

  private async onHello(
    connection: Connection,
    hello: Extract<RunnerMessage, { kind: "hello" }>,
  ): Promise<void> {
    const updated = await this.updateRunner(connection, {
      name: hello.name,
      os: hello.os,
      homeFolder: hello.homeFolder,
      maxConcurrency: hello.maxConcurrency,
      tools: hello.tools,
      adapters: hello.adapters,
      runnerVersion: hello.runnerVersion,
      state: "online",
      lastHeartbeatAt: this.options.now(),
    });
    if (updated) connection.helloed = true;
  }

  /**
   * Applies a hello or scan and publishes `runner.updated` with any implicit account changes, in
   * one transaction. A revoked runner is closed instead.
   */
  private async updateRunner(
    connection: Connection,
    values: Parameters<RunnerStore["update"]>[1],
  ): Promise<boolean> {
    const { store, eventLog } = this.options;
    const runner = await store.transaction(async (tx) => {
      const current = await store.find(connection.runnerId, tx, true);
      if (current?.revokedAt !== null) return null;
      const updated = await store.update(connection.runnerId, values, tx);
      if (updated === null) return null;
      const accounts =
        values.tools === undefined ? [] : await this.syncAccounts(updated, values.tools, tx);
      await eventLog.append(
        [
          { type: "runner.updated", payload: toRunner(updated) },
          ...accounts.map((payload) => ({ type: "provider_account.updated" as const, payload })),
        ],
        tx,
      );
      return updated;
    });
    if (runner === null) {
      connection.socket.close(RunnerCloseCode.unauthorized, "runner revoked");
      return false;
    }
    return true;
  }

  /**
   * Implicit `localCli` accounts (docs/06 §2a): a signed-in agent CLI becomes an Active account
   * `local:<tool>@<machine>`; signed out or uninstalled, it turns to Error until it is signed in
   * again. Returns the accounts that changed.
   */
  private async syncAccounts(
    runner: RunnerRecord,
    tools: readonly RunnerTool[],
    tx: Executor,
  ): Promise<ProviderAccount[]> {
    const { store } = this.options;
    const existing = new Map(
      (await store.listLocalCliAccounts(runner.id, tx)).map((account) => [account.tool, account]),
    );
    const changed: ProviderAccount[] = [];
    for (const tool of tools) {
      const provider = LOCAL_CLI_PROVIDERS[tool.name];
      if (provider === undefined) continue;
      const label = `local:${tool.name}@${runner.name}`;
      const account = existing.get(tool.name);
      if (account === undefined) {
        if (tool.status === "signed_in") {
          changed.push(
            await store.insertLocalCliAccount(
              { runnerId: runner.id, tool: tool.name, provider, label },
              tx,
            ),
          );
        }
        continue;
      }
      // Disabled is the owner's choice (or a revoked machine); a scan never overrides it.
      if (account.state === "disabled") continue;
      const signedIn = tool.status === "signed_in";
      const state = signedIn
        ? account.state === "error"
          ? "active"
          : account.state
        : account.state === "active" || account.state === "cooling" || account.state === "exhausted"
          ? "error"
          : account.state;
      if (state !== account.state || label !== account.label) {
        changed.push(await store.updateAccount(account.id, { state, label }, tx));
      }
    }
    return changed;
  }

  private async onRunEvents(
    connection: Connection,
    message: Extract<RunnerMessage, { kind: "run.events" }>,
  ): Promise<void> {
    const { store, eventLog, now } = this.options;
    const { runId, events } = message;
    if (events.some((event) => event.runId !== runId)) {
      connection.socket.close(RunnerCloseCode.protocolError, "event of another run");
      return;
    }
    if ((await store.runOwner(runId)) !== connection.runnerId) {
      connection.log.warn({ runId }, "runner sent events for a run that is not its own");
      connection.send({ kind: "run.refused", runId });
      return;
    }
    await store.transaction(async (tx) => {
      if (events.some((event) => event.type === "finished")) await store.endRun(runId, now(), tx);
      // Already stored events (a replay after reconnect) are skipped by the log (runId + seq).
      const inputs: DomainEventInput[] = events.map((payload) => ({
        type: "run.event",
        payload,
      }));
      await eventLog.append(inputs, tx);
    });
    const seq = Math.max(...events.map((event) => event.seq));
    connection.send({ kind: "run.ack", runId, seq });
  }

  private async markOffline(runnerId: string): Promise<void> {
    const { store, eventLog } = this.options;
    await store.transaction(async (tx) => {
      const current = await store.find(runnerId, tx, true);
      if (current === null || current.state === "offline") return;
      const updated = await store.update(runnerId, { state: "offline" }, tx);
      if (updated === null) return;
      await eventLog.append([{ type: "runner.updated", payload: toRunner(updated) }], tx);
    });
  }
}
