import { generateKeyPairSync } from "node:crypto";

import { type RunnerMessage, ServerMessage } from "@repo/contracts";
import { pino } from "pino";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer } from "ws";

import { RunnerConnection } from "./connection.js";
import { Outbox } from "./outbox.js";
import { REDACTED } from "./redact.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** A stand-in server: sends the challenge, welcomes any answer, then sends one command. */
async function fakeServer(command: ServerMessage) {
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  await new Promise((resolve) => server.once("listening", resolve));
  const received: RunnerMessage[] = [];
  server.on("connection", (socket) => {
    socket.send(JSON.stringify({ kind: "challenge", nonce: "n".repeat(43) }));
    socket.on("message", (data: Buffer) => {
      const message = JSON.parse(data.toString("utf8")) as RunnerMessage;
      received.push(message);
      if (message.kind === "auth") {
        socket.send(
          JSON.stringify(
            ServerMessage.parse({
              kind: "welcome",
              runnerId: crypto.randomUUID(),
              heartbeatSeconds: 15,
            }),
          ),
        );
      }
      if (message.kind === "hello") socket.send(JSON.stringify(command));
    });
  });
  cleanups.push(
    () =>
      new Promise((resolve) => {
        for (const client of server.clients) client.terminate();
        server.close(() => {
          resolve();
        });
      }),
  );
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  return { url: `http://127.0.0.1:${String(port)}`, received };
}

describe("RunnerConnection", () => {
  it("R2: redacts secret values from everything it sends, command results included", async () => {
    const secret = "sk-ant-api03-leaky-key-value";
    const runId = crypto.randomUUID();
    const { url, received } = await fakeServer({
      kind: "run.send",
      commandId: crypto.randomUUID(),
      runId,
      message: "Use the 30-day window",
    });
    const outbox = await Outbox.open(`${process.env["TMPDIR"] ?? "/tmp"}/moca-conn-${runId}`);
    cleanups.push(() => outbox.release());
    const connection = new RunnerConnection({
      serverUrl: url,
      runnerId: crypto.randomUUID(),
      privateKey: generateKeyPairSync("ed25519").privateKey,
      outbox,
      logger: pino({ level: "silent" }),
      redact: (text) => text.replaceAll(secret, REDACTED),
      handlers: {
        hello: () =>
          Promise.resolve({
            kind: "hello",
            runnerVersion: "0.0.0",
            name: "MacBook",
            os: "macos",
            homeFolder: "/tmp/Moca Studio",
            maxConcurrency: 1,
            tools: [],
            adapters: [],
            activeRuns: [],
          }),
        activeRuns: () => [],
        scan: () => Promise.resolve({ kind: "scan", tools: [] }),
        refused: () => Promise.resolve(),
        // The adapter failed with the provider key in its error text.
        command: () =>
          Promise.resolve({ code: "adapter_failed", message: `401 for key ${secret}` }),
      },
    });
    connection.start();
    cleanups.push(() => connection.stop());
    await expect
      .poll(() => received.find((message) => message.kind === "command.result"))
      .toBeDefined();
    expect(JSON.stringify(received)).not.toContain(secret);
    expect(received.find((message) => message.kind === "command.result")).toMatchObject({
      error: { message: `401 for key ${REDACTED}` },
    });
  });

  it("R11: its log never holds a secret from a failed command", async () => {
    const secret = "sk-ant-api03-logged-key-value";
    const lines: string[] = [];
    const { url, received } = await fakeServer({
      kind: "run.stop",
      commandId: crypto.randomUUID(),
      runId: crypto.randomUUID(),
    });
    const outbox = await Outbox.open(
      `${process.env["TMPDIR"] ?? "/tmp"}/moca-conn-${crypto.randomUUID()}`,
    );
    cleanups.push(() => outbox.release());
    const connection = new RunnerConnection({
      serverUrl: url,
      runnerId: crypto.randomUUID(),
      privateKey: generateKeyPairSync("ed25519").privateKey,
      outbox,
      logger: pino({ level: "debug" }, { write: (line: string) => lines.push(line) }),
      redact: (text) => text.replaceAll(secret, REDACTED),
      handlers: {
        hello: () =>
          Promise.resolve({
            kind: "hello",
            runnerVersion: "0.0.0",
            name: "MacBook",
            os: "macos",
            homeFolder: "/tmp/Moca Studio",
            maxConcurrency: 1,
            tools: [],
            adapters: [],
            activeRuns: [],
          }),
        activeRuns: () => [],
        scan: () => Promise.resolve({ kind: "scan", tools: [] }),
        refused: () => Promise.resolve(),
        command: () => Promise.reject(new Error(`provider said no to ${secret}`)),
      },
    });
    connection.start();
    cleanups.push(() => connection.stop());
    await expect
      .poll(() => received.find((message) => message.kind === "command.result"))
      .toBeDefined();
    expect(lines.join("")).toContain("a server command failed");
    expect(lines.join("")).not.toContain(secret);
  });
});
