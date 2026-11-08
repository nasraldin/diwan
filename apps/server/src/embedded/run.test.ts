import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { createServer } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type TestDatabase, createTestDatabase } from "../../test/database.js";
import { EmbeddedChildMessage, type EmbeddedStartInput } from "./protocol.js";
import { type EmbeddedProcess, classifyStartFailure, runEmbedded } from "./run.js";

/** A stand-in for the child's `process`: records what the server sends and how it exits. */
class FakeProcess extends EventEmitter {
  readonly sent: EmbeddedChildMessage[] = [];
  readonly exited: Promise<number>;
  private resolveExit!: (code: number) => void;

  constructor() {
    super();
    this.exited = new Promise((resolve) => {
      this.resolveExit = resolve;
    });
  }

  asProcess(): EmbeddedProcess {
    return {
      send: (message) => {
        this.sent.push(EmbeddedChildMessage.parse(message));
        this.emit("sent", message);
        return true;
      },
      on: (event: string, listener: (message: unknown) => void) => this.on(event, listener),
      once: (event: string, listener: () => void) => this.once(event, listener),
      exit: (code: number): never => {
        this.resolveExit(code);
        return undefined as never;
      },
    };
  }

  next(type: EmbeddedChildMessage["type"]): Promise<EmbeddedChildMessage> {
    const found = this.sent.find((message) => message.type === type);
    if (found !== undefined) return Promise.resolve(found);
    return new Promise((resolve) => {
      const listener = (message: EmbeddedChildMessage) => {
        if (message.type !== type) return;
        this.off("sent", listener);
        resolve(message);
      };
      this.on("sent", listener);
    });
  }
}

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

const startMessage = (overrides: Partial<EmbeddedStartInput> = {}): EmbeddedStartInput => ({
  type: "start",
  databaseUrl: database.url,
  host: "127.0.0.1",
  port: 0,
  logLevel: "silent",
  secretKey: randomBytes(32).toString("base64"),
  ...overrides,
});

describe("runEmbedded", () => {
  it("starts on a start message, hands over the setup code, and stops on stop", async () => {
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", startMessage());

    const listening = await fake.next("listening");
    if (listening.type !== "listening") throw new Error("unreachable");
    const health = await fetch(`${listening.url}/v1/health`);
    expect(health.status).toBe(200);

    const setup = await fake.next("setup_code");
    if (setup.type !== "setup_code") throw new Error("unreachable");
    expect(setup.code).toMatch(/^\w{4}-\w{4}-\w{4}$/);

    fake.emit("message", { type: "stop" });
    expect(await fake.exited).toBe(0);
    await expect(fetch(`${listening.url}/v1/health`)).rejects.toThrow();
  });

  it("always asks for the setup code, even from loopback; the code it sent works", async () => {
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", startMessage());
    const listening = await fake.next("listening");
    const setup = await fake.next("setup_code");
    if (listening.type !== "listening" || setup.type !== "setup_code") {
      throw new Error("unreachable");
    }
    const owner = {
      fullName: "Layla Haddad",
      preferredName: "Layla",
      email: "layla@example.com",
      timezone: "Asia/Dubai",
      password: "correct horse battery staple",
      device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
      credential: null,
    };
    const create = (body: object) =>
      fetch(`${listening.url}/v1/owner`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const status = await fetch(`${listening.url}/v1/auth/status`);
    expect(await status.json()).toEqual({ ownerExists: false, setupCodeRequired: true });
    const refused = await create(owner);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ code: "setup_code_required" });
    const created = await create({ ...owner, setupCode: setup.code });
    await created.body?.cancel();
    expect(created.status).toBe(201);
    fake.emit("message", { type: "stop" });
    expect(await fake.exited).toBe(0);
  });

  it("stops when the IPC channel closes, so a dead parent leaves no server behind", async () => {
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", startMessage());
    const listening = await fake.next("listening");
    if (listening.type !== "listening") throw new Error("unreachable");

    fake.emit("disconnect");
    expect(await fake.exited).toBe(0);
    await expect(fetch(`${listening.url}/v1/health`)).rejects.toThrow();
  });

  it("reports port_in_use when the port is taken", async () => {
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
    const address = blocker.address();
    const port = typeof address === "object" && address !== null ? address.port : 0;
    try {
      const fake = new FakeProcess();
      runEmbedded(fake.asProcess());
      fake.emit("message", startMessage({ port }));
      expect(await fake.next("failed")).toMatchObject({ reason: "port_in_use" });
      expect(await fake.exited).toBe(1);
    } finally {
      blocker.close();
    }
  });

  it("reports database_unavailable when nothing listens at the database URL", async () => {
    const url = new URL(database.url);
    url.port = "1";
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", startMessage({ databaseUrl: url.toString() }));
    expect(await fake.next("failed")).toMatchObject({ reason: "database_unavailable" });
    expect(await fake.exited).toBe(1);
  });

  it("refuses a malformed message without starting", async () => {
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", { type: "start", databaseUrl: "not a url" });
    expect(await fake.next("failed")).toEqual({ type: "failed", reason: "bad_start" });
    expect(await fake.exited).toBe(2);
  });

  it("never sends an error message, only its type and code", async () => {
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", startMessage({ secretKey: randomBytes(8).toString("base64") }));
    const failed = await fake.next("failed");
    expect(failed).toEqual({ type: "failed", reason: "start_failed", errorType: "Error" });
  });
});

describe("classifyStartFailure", () => {
  it.each([
    [{ code: "EADDRINUSE" }, "port_in_use"],
    [{ code: "ECONNREFUSED" }, "database_unavailable"],
    [{ code: "28P01" }, "database_unavailable"],
    [{ code: "57P03" }, "database_unavailable"],
    [new Error("wrapped", { cause: { code: "ECONNREFUSED" } }), "database_unavailable"],
    [new Error("Connection terminated unexpectedly"), "database_unavailable"],
    [new Error("secretKey must be 32 bytes"), "start_failed"],
  ])("%o → %s", (error, reason) => {
    expect(classifyStartFailure(error)).toBe(reason);
  });
});

describe("runEmbedded when the IPC channel fails (R11 regression)", () => {
  it("stops the server on an IPC error event instead of crashing", async () => {
    const fake = new FakeProcess();
    runEmbedded(fake.asProcess());
    fake.emit("message", startMessage());
    const listening = await fake.next("listening");
    if (listening.type !== "listening") throw new Error("unreachable");
    // What Node emits on `process` when a send hits a dead parent (asynchronous EPIPE).
    fake.emit("error", Object.assign(new Error("write EPIPE"), { code: "EPIPE" }));
    expect(await fake.exited).toBe(1);
    await expect(fetch(`${listening.url}/v1/health`)).rejects.toThrow();
  });
});
