import { generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";

import {
  RunnerConnectHeader,
  type RunnerMessage,
  type RunnerTool,
  ServerMessage,
  runnerConnectMessage,
} from "@diwan/contracts";
import { WebSocket } from "ws";

import type { RunningServer } from "../src/server.js";
import { authHeaders, signUpOwner } from "./auth.js";

export interface TestKeys {
  publicKey: string;
  privateKey: KeyObject;
}

export function newRunnerKeys(): TestKeys {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64url"),
    privateKey,
  };
}

/** Signed upgrade headers, as the runner sends them. */
export function connectHeaders(
  runnerId: string,
  privateKey: KeyObject,
  overrides: { timestamp?: string; nonce?: string } = {},
): Record<string, string> {
  const timestamp = overrides.timestamp ?? new Date().toISOString();
  const nonce = overrides.nonce ?? randomBytes(32).toString("base64url");
  const signature = sign(
    null,
    Buffer.from(runnerConnectMessage(runnerId, timestamp, nonce), "utf8"),
    privateKey,
  ).toString("base64url");
  return {
    [RunnerConnectHeader.runnerId]: runnerId,
    [RunnerConnectHeader.timestamp]: timestamp,
    [RunnerConnectHeader.nonce]: nonce,
    [RunnerConnectHeader.signature]: signature,
  };
}

export const TOOLS: RunnerTool[] = [
  { name: "claude-code", kind: "agent", version: "2.1.4", signedIn: true, status: "signed_in" },
  { name: "codex", kind: "agent", version: "0.48.0", signedIn: false, status: "signed_out" },
  { name: "gemini-cli", kind: "agent", version: null, signedIn: false, status: "missing" },
  { name: "git", kind: "git", version: "2.47.1", signedIn: false, status: "ready" },
];

export function hello(tools: RunnerTool[] = TOOLS): RunnerMessage {
  return {
    kind: "hello",
    runnerVersion: "0.0.0",
    name: "MacBook",
    os: "macos",
    homeFolder: "/Users/layla/Diwan",
    maxConcurrency: 2,
    tools,
    adapters: [{ id: "fake", version: "1.0.0" }],
    activeRuns: [],
  };
}

/** A runner channel client that records what the server sends. */
export class ChannelClient {
  readonly messages: ServerMessage[] = [];
  readonly socket: WebSocket;
  opened = false;
  refusedStatus: number | undefined;
  closed: { code: number; reason: string } | undefined;
  /** Answers commands itself unless a test replaces this. */
  onCommand: (message: ServerMessage) => RunnerMessage | undefined = (message) =>
    "commandId" in message
      ? { kind: "command.result", commandId: message.commandId, error: null }
      : undefined;

  constructor(baseUrl: string, headers: Record<string, string>) {
    this.socket = new WebSocket(`${baseUrl.replace(/^http/, "ws")}/v1/runners/connect`, {
      headers,
    });
    this.socket.on("open", () => (this.opened = true));
    this.socket.on("error", () => undefined);
    this.socket.on("unexpected-response", (_request, response) => {
      this.refusedStatus = response.statusCode ?? 0;
      response.resume();
    });
    this.socket.on("message", (data: Buffer) => {
      const message = ServerMessage.parse(JSON.parse(data.toString("utf8")));
      this.messages.push(message);
      const answer = this.onCommand(message);
      if (answer !== undefined) this.send(answer);
    });
    this.socket.on("close", (code, reason) => {
      this.closed = { code, reason: reason.toString() };
    });
  }

  send(message: RunnerMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  async until(predicate: () => boolean, ms = 5_000): Promise<void> {
    const deadline = Date.now() + ms;
    while (!predicate()) {
      if (Date.now() > deadline) {
        throw new Error(`Timed out; messages so far: ${JSON.stringify(this.messages)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  /** Resolves with the outcome of the upgrade: open, or refused with an HTTP status. */
  async settled(): Promise<"open" | number> {
    await this.until(
      () => this.opened || this.refusedStatus !== undefined || this.closed !== undefined,
    );
    return this.opened ? "open" : (this.refusedStatus ?? 0);
  }

  close(): Promise<void> {
    if (this.closed !== undefined || !this.opened) return Promise.resolve();
    return new Promise((resolve) => {
      this.socket.once("close", () => {
        resolve();
      });
      this.socket.close();
    });
  }
}

/** The owner, signed in, plus a runner enrolled through the real routes. */
export async function enrollTestRunner(
  server: RunningServer,
  accessToken?: string,
): Promise<{ runnerId: string; keys: TestKeys; accessToken: string }> {
  const token = accessToken ?? (await signUpOwner(server)).tokens.accessToken;
  const enrollment = await fetch(`${server.url}/v1/runners/enrollments`, {
    method: "POST",
    headers: authHeaders(token),
  });
  const { token: enrollmentToken } = (await enrollment.json()) as { token: string };
  const keys = newRunnerKeys();
  const response = await fetch(`${server.url}/v1/runners`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      token: enrollmentToken,
      name: "MacBook",
      os: "macos",
      publicKey: keys.publicKey,
    }),
  });
  if (response.status !== 201) throw new Error(`enrollRunner answered ${String(response.status)}`);
  const runner = (await response.json()) as { id: string };
  return { runnerId: runner.id, keys, accessToken: token };
}
