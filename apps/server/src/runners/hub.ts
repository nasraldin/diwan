import { createPublicKey, randomBytes, randomUUID, verify } from "node:crypto";

import {
  type ProviderAccount,
  RUNNER_AUTH_TIMEOUT_SECONDS,
  RUNNER_HEARTBEAT_SECONDS,
  RUNNER_OFFLINE_SECONDS,
  RUNNER_PENDING_AUTH_MAX,
  RUNNER_PENDING_AUTH_PER_ADDRESS,
  type Run,
  type RunEvent,
  type RunSpec,
  RunnerCloseCode,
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
  /** How long a new socket has to answer its challenge. */
  authTimeoutMs?: number;
  /**
   * Projects the run in the transaction before the event log is locked. The returned run is
   * published atomically after the raw events.
   */
  onRunEvents?: (runId: string, events: readonly RunEvent[], tx: Executor) => Promise<Run | null>;
  /**
   * Runs inside the transaction that stores a runner's hello, with the runs it says it still
   * has. Returns settled runs to publish and stale runs to stop on the machine after commit.
   */
  onRunnerHello?: (
    runnerId: string,
    activeRuns: readonly string[],
    tx: Executor,
  ) => Promise<{ settled: Run[]; stale: string[] }>;
  /**
   * With each heartbeat's runs: returns those the server already ended (a Stop that timed out on
   * a slow machine), which are then stopped on the machine, once per connection.
   */
  onRunnerHeartbeat?: (runnerId: string, activeRuns: readonly string[]) => Promise<string[]>;
  /** Sockets that may wait for their `auth` at once, in all and per remote address. */
  pendingAuthMax?: number;
  pendingAuthPerAddress?: number;
}

interface Pending {
  resolve: () => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

/** One open runner connection. */
class Connection {
  readonly runnerId: string;
  readonly socket: WebSocket;
  readonly log: Logger;
  readonly pending = new Map<string, Pending>();
  lastSeen: number;
  helloed = false;
  /** Runs this connection was already told to stop because they ended on the server. */
  readonly stopsSent = new Set<string>();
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
  /** Sockets that got a challenge and have not answered yet, oldest first, with their address. */
  private readonly pending = new Map<WebSocket, string>();
  /** Signature verifications running, and those waiting for a slot. */
  private verifying = 0;
  /**
   * Sockets waiting for a verification slot, oldest first. An entry leaves when it gets a slot,
   * or when its socket stops being pending (evicted, timed out, closed, server stopping), so the
   * queue never outgrows the pending caps.
   */
  private readonly slotWaiters = new Map<WebSocket, (granted: boolean) => void>();
  private sweeper: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(options: RunnerHubOptions) {
    this.options = {
      heartbeatSeconds: RUNNER_HEARTBEAT_SECONDS,
      offlineAfterMs: RUNNER_OFFLINE_SECONDS * 1000,
      sweepIntervalMs: 5_000,
      commandTimeoutMs: 30_000,
      helloTimeoutMs: 10_000,
      authTimeoutMs: RUNNER_AUTH_TIMEOUT_SECONDS * 1000,
      pendingAuthMax: RUNNER_PENDING_AUTH_MAX,
      onRunEvents: () => Promise.resolve(null),
      onRunnerHello: () => Promise.resolve({ settled: [], stale: [] }),
      onRunnerHeartbeat: () => Promise.resolve([]),
      pendingAuthPerAddress: RUNNER_PENDING_AUTH_PER_ADDRESS,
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
    for (const socket of this.pending.keys()) socket.terminate();
    this.pending.clear();
    for (const socket of this.slotWaiters.keys()) this.dropWaiter(socket);
    if (this.sweeper !== undefined) clearInterval(this.sweeper);
    for (const connection of this.connections.values()) {
      for (const pending of connection.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new RunnerUnavailableError(connection.runnerId));
      }
      connection.pending.clear();
    }
  }

  /** Sockets waiting for a verification slot (bounded by the pending caps). */
  get waitingForVerification(): number {
    return this.slotWaiters.size;
  }

  isConnected(runnerId: string): boolean {
    return this.connections.has(runnerId);
  }

  /**
   * Takes a new socket on the runner channel and challenges it (docs/14 §3c): a fresh nonce for
   * this socket only, which the runner must sign with its enrolled key within
   * `authTimeoutMs`, verification included. Nothing is stored before the signature checks, and
   * a socket counts against the caps until its verification is done. Every failure looks
   * the same (4401). Waiting sockets are capped per remote address and in all; to make room the
   * oldest socket of the busiest address is dropped, so a flood from one address mostly evicts
   * itself rather than runners on other machines.
   */
  accept(socket: WebSocket, address: string): void {
    if (this.stopped) {
      socket.close(1001, "server shutting down");
      return;
    }
    const fromHere = [...this.pending].filter(([, from]) => from === address);
    if (fromHere.length >= this.options.pendingAuthPerAddress) {
      this.evict(fromHere[0]?.[0]);
    } else if (this.pending.size >= this.options.pendingAuthMax) {
      this.evict(this.oldestOfBusiestAddress());
    }
    this.pending.set(socket, address);
    const nonce = randomBytes(32).toString("base64url");
    const refuse = () => {
      this.pending.delete(socket);
      this.dropWaiter(socket);
      socket.close(RunnerCloseCode.unauthorized, "unauthorized");
    };
    const timer = setTimeout(refuse, this.options.authTimeoutMs);
    timer.unref();
    socket.on("error", () => undefined);
    socket.once("close", () => {
      clearTimeout(timer);
      this.pending.delete(socket);
      this.dropWaiter(socket);
    });
    socket.once("message", (data: Buffer, isBinary: boolean) => {
      // Still counted as pending, and still under its deadline, while the signature is
      // verified: the caps bound lookups too, and a slow lookup cannot hold a socket forever.
      if (!this.pending.has(socket)) return;
      void this.verifySlot(socket, () =>
        // Dropped while waiting for a slot: no lookup for it at all.
        this.pending.has(socket) ? this.verifyAuth(data, isBinary, nonce) : Promise.resolve(null),
      ).then(
        (runner) => {
          // Evicted or timed out meanwhile: nothing more to do.
          if (!this.pending.delete(socket)) return;
          clearTimeout(timer);
          if (runner === null || socket.readyState !== socket.OPEN) refuse();
          else this.attach(socket, runner);
        },
        (error: unknown) => {
          if (!this.pending.delete(socket)) return;
          clearTimeout(timer);
          this.options.logger.warn({ err: error }, "runner authentication failed");
          socket.close(1011, "server error");
        },
      );
    });
    socket.send(JSON.stringify(ServerMessage.parse({ kind: "challenge", nonce })));
  }

  /**
   * Runs `work` once a verification slot is free. Slots match the pending cap, so the database
   * lookups unauthenticated sockets cause are bounded even when evicted sockets' lookups are
   * still finishing.
   */
  private async verifySlot(
    socket: WebSocket,
    work: () => Promise<RunnerRecord | null>,
  ): Promise<RunnerRecord | null> {
    if (this.verifying >= this.options.pendingAuthMax) {
      const granted = await new Promise<boolean>((resolve) => {
        this.slotWaiters.set(socket, resolve);
      });
      // Its socket went while it waited: no slot was handed over, no lookup.
      if (!granted) return null;
    } else {
      this.verifying += 1;
    }
    try {
      return await work();
    } finally {
      const [next] = this.slotWaiters;
      if (next === undefined) {
        this.verifying -= 1;
      } else {
        // The slot passes straight to the oldest waiter.
        this.slotWaiters.delete(next[0]);
        next[1](true);
      }
    }
  }

  /** Removes a socket's place in the slot queue, if it has one. */
  private dropWaiter(socket: WebSocket): void {
    const waiter = this.slotWaiters.get(socket);
    if (waiter === undefined) return;
    this.slotWaiters.delete(socket);
    waiter(false);
  }

  private evict(socket: WebSocket | undefined): void {
    if (socket === undefined) return;
    this.pending.delete(socket);
    this.dropWaiter(socket);
    socket.terminate();
  }

  private oldestOfBusiestAddress(): WebSocket | undefined {
    const counts = new Map<string, number>();
    for (const address of this.pending.values()) {
      counts.set(address, (counts.get(address) ?? 0) + 1);
    }
    let busiest: string | undefined;
    for (const [address, count] of counts) {
      if (busiest === undefined || count > (counts.get(busiest) ?? 0)) busiest = address;
    }
    for (const [socket, address] of this.pending) if (address === busiest) return socket;
    return undefined;
  }

  /** The runner a signed `auth` proves, or null for any kind of failure. */
  private async verifyAuth(
    data: Buffer,
    isBinary: boolean,
    nonce: string,
  ): Promise<RunnerRecord | null> {
    if (isBinary) return null;
    let message: RunnerMessage;
    try {
      message = RunnerMessage.parse(JSON.parse(data.toString("utf8")));
    } catch {
      return null;
    }
    if (message.kind !== "auth") return null;
    const runner = await this.options.store.find(message.runnerId);
    if (runner?.revokedAt !== null) return null;
    try {
      const key = createPublicKey({
        key: Buffer.from(runner.publicKey, "base64url"),
        format: "der",
        type: "spki",
      });
      const valid = verify(
        null,
        Buffer.from(runnerConnectMessage(runner.id, nonce), "utf8"),
        key,
        Buffer.from(message.signature, "base64url"),
      );
      return valid ? runner : null;
    } catch {
      return null;
    }
  }

  /** Takes over an authenticated socket. A newer connection of the same runner replaces this one. */
  private attach(socket: WebSocket, runner: RunnerRecord): void {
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

  /**
   * Cuts a revoked runner off at once: nothing more it sends is handled, it is told why (4401),
   * and the socket is terminated if it does not answer the close within a second.
   */
  revoked(runnerId: string): void {
    const connection = this.connections.get(runnerId);
    if (connection === undefined) return;
    this.connections.delete(runnerId);
    this.failPending(connection);
    connection.socket.close(RunnerCloseCode.unauthorized, "runner revoked");
    setTimeout(() => {
      connection.socket.terminate();
    }, 1_000).unref();
  }

  /**
   * Sends a run to a runner and waits until it has started (worktree ready, adapter running).
   * Safe to retry with the same spec: a run that already has events (it started) or has ended is
   * not sent again, and a runner that has the run answers success. A run belongs to the runner
   * that accepted it; one the runner refused can be sent elsewhere.
   */
  async startRun(runnerId: string, spec: RunSpec): Promise<void> {
    const { store } = this.options;
    this.connected(runnerId);
    if (!(await store.assignRun(spec.runId, runnerId, spec.adapter))) {
      throw new RunOwnershipError(spec.runId, `Run ${spec.runId} belongs to another runner`);
    }
    if (await store.runStarted(spec.runId)) return;
    // Looked up again: the connection may have been replaced while the assignment was written.
    const connection = this.connected(runnerId);
    try {
      await this.command(connection, (commandId) => ({ kind: "run.start", commandId, spec }));
    } catch (error) {
      // A definite refusal leaves the run free for another runner.
      if (error instanceof RunnerCommandFailedError) await store.releaseRun(spec.runId, runnerId);
      throw error;
    }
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

  /** The runner's live connection, once it has said hello. */
  private connected(runnerId: string): Connection {
    const connection = this.connections.get(runnerId);
    if (connection?.helloed !== true) throw new RunnerUnavailableError(runnerId);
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
      case "auth":
        // Authenticated already: a second auth is a protocol error.
        connection.socket.close(RunnerCloseCode.protocolError, "already authenticated");
        return;
      case "hello":
        await this.onHello(connection, message);
        return;
      case "heartbeat":
        await this.onHeartbeat(connection, message);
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
    let stale: string[] = [];
    const updated = await this.updateRunner(
      connection,
      {
        name: hello.name,
        os: hello.os,
        homeFolder: hello.homeFolder,
        maxConcurrency: hello.maxConcurrency,
        tools: hello.tools,
        adapters: hello.adapters,
        runnerVersion: hello.runnerVersion,
        state: "online",
        lastHeartbeatAt: this.options.now(),
      },
      async (tx) => {
        const result = await this.options.onRunnerHello(connection.runnerId, hello.activeRuns, tx);
        stale = result.stale;
        return result.settled.map((payload) => ({ type: "run.updated", payload }));
      },
    );
    if (!updated) return;
    connection.helloed = true;
    // Runs the owner ended here while the machine was away: end them there too.
    this.stopStale(connection, stale);
  }

  /** Tells the machine to stop runs that ended on the server, each once per connection. */
  private stopStale(connection: Connection, runIds: readonly string[]): void {
    for (const runId of runIds) {
      if (connection.stopsSent.has(runId)) continue;
      connection.stopsSent.add(runId);
      this.command(connection, (commandId) => ({ kind: "run.stop", commandId, runId })).catch(
        (error: unknown) => {
          connection.log.warn({ err: error, runId }, "could not stop a run that ended here");
        },
      );
    }
  }

  /**
   * Applies a hello or scan and publishes `runner.updated` with any implicit account changes, in
   * one transaction. A revoked runner is closed instead.
   */
  private async updateRunner(
    connection: Connection,
    values: Parameters<RunnerStore["update"]>[1],
    also?: (tx: Executor) => Promise<DomainEventInput[]>,
  ): Promise<boolean> {
    const { store, eventLog } = this.options;
    const runner = await store.transaction(async (tx) => {
      const current = await store.find(connection.runnerId, tx, true);
      if (current?.revokedAt !== null) return null;
      const updated = await store.update(connection.runnerId, values, tx);
      if (updated === null) return null;
      const accounts =
        values.tools === undefined ? [] : await this.syncAccounts(updated, values.tools, tx);
      const additionalEvents = (await also?.(tx)) ?? [];
      await eventLog.append(
        [
          { type: "runner.updated", payload: toRunner(updated) },
          ...accounts.map((payload) => ({ type: "provider_account.updated" as const, payload })),
          ...additionalEvents,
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

  private async onHeartbeat(
    connection: Connection,
    message: Extract<RunnerMessage, { kind: "heartbeat" }>,
  ): Promise<void> {
    const updated = await this.options.store.update(connection.runnerId, {
      lastHeartbeatAt: this.options.now(),
    });
    // A late offline update from an earlier socket is corrected by the next heartbeat.
    if (updated !== null && updated.state !== "online") {
      await this.updateRunner(connection, { state: "online" });
    }
    connection.send({ kind: "heartbeat.ack" });
    if (message.activeRuns.length > 0) {
      const stale = await this.options.onRunnerHeartbeat(connection.runnerId, message.activeRuns);
      this.stopStale(connection, stale);
    }
  }

  private async syncOneLocalCli(
    runner: RunnerRecord,
    tool: RunnerTool,
    existing: ReadonlyMap<string | null, ProviderAccount>,
    tx: Executor,
  ): Promise<ProviderAccount | null> {
    const { store } = this.options;
    const provider = LOCAL_CLI_PROVIDERS[tool.name];
    if (provider === undefined) return null;
    const label = `local:${tool.name}@${runner.name}`;
    const account = existing.get(tool.name);
    if (account === undefined) {
      if (tool.status !== "signed_in") return null;
      return store.insertLocalCliAccount(
        { runnerId: runner.id, tool: tool.name, provider, label },
        tx,
      );
    }
    // Disabled is the owner's choice (or a revoked machine); a scan never overrides it.
    if (account.state === "disabled") return null;
    const signedIn = tool.status === "signed_in";
    let state = account.state;
    if (signedIn) {
      if (account.state === "error") state = "active";
    } else if (
      account.state === "active" ||
      account.state === "cooling" ||
      account.state === "exhausted"
    ) {
      state = "error";
    }
    if (state === account.state && label === account.label) return null;
    return store.updateAccount(account.id, { state, label }, tx);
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
    const existing = new Map(
      (await this.options.store.listLocalCliAccounts(runner.id, tx)).map((account) => [
        account.tool,
        account,
      ]),
    );
    // These writes share one database transaction and publish changes in tool order.
    return tools.reduce(async (previous, tool) => {
      const changed = await previous;
      const next = await this.syncOneLocalCli(runner, tool, existing, tx);
      if (next !== null) changed.push(next);
      return changed;
    }, Promise.resolve<ProviderAccount[]>([]));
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
      const run = await this.options.onRunEvents(runId, events, tx);
      // Already stored events (a replay after reconnect) are skipped by the log (runId + seq).
      const inputs: DomainEventInput[] = events.map((payload) => ({
        type: "run.event",
        payload,
      }));
      if (run !== null) inputs.push({ type: "run.updated", payload: run });
      await eventLog.append(inputs, tx);
    });
    const seq = Math.max(...events.map((event) => event.seq));
    connection.send({ kind: "run.ack", runId, seq });
  }

  private async markOffline(runnerId: string): Promise<void> {
    const { store, eventLog } = this.options;
    await store.transaction(async (tx) => {
      const current = await store.find(runnerId, tx, true);
      // A newer connection may have said hello while this one was closing.
      if (current === null || current.state === "offline" || this.connections.has(runnerId)) return;
      const updated = await store.update(runnerId, { state: "offline" }, tx);
      if (updated === null) return;
      await eventLog.append([{ type: "runner.updated", payload: toRunner(updated) }], tx);
    });
  }
}
