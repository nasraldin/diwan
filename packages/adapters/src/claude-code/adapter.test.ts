import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { allExited, type ContractRun, fakeCli, REDACTED, startRun } from "../contract/harness.js";
import { OUTPUT_LINE_MAX_CHARS } from "../process.js";
import { ClaudeCodeAdapter, type ClaudeCodeAdapterOptions } from "./adapter.js";
import { ASSEMBLED_LINE_MAX_CHARS, omittedLine } from "./lines.js";
import { PERMISSION_DENIED_MESSAGE } from "./translate.js";

const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/2.1.319/${name}.jsonl`, import.meta.url));

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const dispose of cleanup.splice(0).reverse()) await dispose();
});

async function run(script: string, options: ClaudeCodeAdapterOptions = {}) {
  const cli = await fakeCli(script);
  cleanup.push(() => cli.dispose());
  const adapter = new ClaudeCodeAdapter({
    executable: cli.executable,
    interruptGraceMs: 500,
    ...options,
  });
  const contractRun = await startRun(adapter);
  cleanup.push(() => contractRun.dispose());
  return { adapter, cli, run: contractRun };
}

/** A fake-CLI script made of `steps` (one object per line). */
async function script(steps: Record<string, unknown>[]): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "app-claude-script-"));
  cleanup.push(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, "script.jsonl");
  await writeFile(path, steps.map((step) => JSON.stringify(step)).join("\n"));
  return path;
}

/** The real ok.jsonl steps (version probe, prompt wait, messages, exit). */
async function okSteps(): Promise<Record<string, unknown>[]> {
  return (await readFile(fixture("ok"), "utf8"))
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

const VERSION = { respond: { args: ["--version"], stdout: "2.1.319 (Claude Code)\n", exit: 0 } };

describe("ClaudeCodeAdapter", () => {
  it("runs claude -p with stream-json both ways, the stdio permission host and the run id as session", async () => {
    const { cli, run: r } = await run(fixture("ok"));
    await r.rest();
    const [probe, agent] = (await cli.read()).starts;
    expect(probe?.argv).toEqual(["--version"]);
    expect(agent?.argv).toEqual([
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--permission-prompt-tool",
      "stdio",
      "--permission-mode",
      "acceptEdits",
      "--session-id",
      r.spec.runId,
      "--setting-sources",
      "user",
      "--settings",
      expect.stringMatching(/app-claude-[^/]+\/settings\.json$/) as string,
      "--strict-mcp-config",
      "--mcp-config",
      expect.stringMatching(/app-claude-[^/]+\/mcp\.json$/) as string,
    ]);
    // Diwan's files live outside the worktree and go away with the run.
    const settings = agent?.argv[agent.argv.indexOf("--settings") + 1] ?? "";
    expect(settings.startsWith(r.context.workdir)).toBe(false);
    await expect(stat(settings)).rejects.toThrow();
    expect(agent?.env).toEqual(
      expect.arrayContaining([
        "DISABLE_AUTOUPDATER",
        "CLAUDE_CODE_STARTUP_FAILURE_RESULTS",
        "CLAUDE_CODE_DISABLE_AUTO_MEMORY",
      ]),
    );
  });

  it("sends the prompt as the first stdin message, never on the command line", async () => {
    const { cli, run: r } = await run(fixture("ok"));
    await r.rest();
    const record = await cli.read();
    expect(JSON.parse(record.stdin[0] ?? "")).toEqual({
      type: "user",
      message: { role: "user", content: r.spec.prompt },
      parent_tool_use_id: null,
    });
    expect(record.starts.flatMap((start) => start.argv)).not.toContain(r.spec.prompt);
    // The conversation is one turn: stdin is closed once the result is in.
    expect(record.stdinEnded).toBe(true);
  });

  it("delivers startup messages after the prompt and before messages sent on started", async () => {
    const steps = await okSteps();
    const firstRead = steps.findIndex((step) => "stdin" in step);
    const early = "Also preserve the booking history";
    const later = "Keep the current refund limit";
    steps.splice(
      firstRead + 1,
      0,
      { stdin: { contains: [early] } },
      { stdin: { contains: [later] } },
    );
    const { adapter, cli, run: started } = await run(await script(steps));
    await adapter.send(started.spec.runId, early);
    await started.until("started");
    await adapter.send(started.spec.runId, later);
    await started.rest();
    const messages = (await cli.read()).stdin.map(
      (line) => (JSON.parse(line) as { message?: { content: string } }).message?.content,
    );
    expect(messages).toEqual([started.spec.prompt, early, later]);
    expect(started.events.at(-1)?.payload).toEqual({ outcome: "succeeded" });
  });

  it("passes model and permission mode through", async () => {
    const { cli, run: r } = await run(fixture("ok"), { model: "sonnet", permissionMode: "plan" });
    await r.rest();
    const argv = (await cli.read()).starts[1]?.argv ?? [];
    expect(
      argv.slice(argv.indexOf("--permission-mode"), argv.indexOf("--permission-mode") + 2),
    ).toEqual(["--permission-mode", "plan"]);
    expect(argv.slice(-2)).toEqual(["--model", "sonnet"]);
  });

  it("asks for its config folder and network settings, never for API keys", () => {
    const adapter = new ClaudeCodeAdapter();
    expect(adapter.envAllowlist).toContain("CLAUDE_CONFIG_DIR");
    expect(adapter.envAllowlist).toContain("HTTPS_PROXY");
    expect(adapter.envAllowlist.some((name) => /KEY|TOKEN|SECRET/.test(name))).toBe(false);
  });

  it("denies a permission prompt with the reason, and the command never counts as run", async () => {
    const { cli, run: r } = await run(fixture("tools"));
    const events = await r.rest();
    expect(events.some((event) => event.type === "command")).toBe(false);
    const responses = (await cli.read()).stdin
      .map((line) => JSON.parse(line) as { type: string; response?: { response?: unknown } })
      .filter((message) => message.type === "control_response");
    expect(responses.map((message) => message.response?.response)).toEqual([
      {
        behavior: "deny",
        message: PERMISSION_DENIED_MESSAGE,
        toolUseID: "toolu_011xrc3erVnVZBHAQ1gYZdPZ",
      },
    ]);
  });

  it("an answer given as an option number reaches Claude as that option's label", async () => {
    const { adapter, cli, run: r } = await run(fixture("question"));
    await r.until("question");
    await adapter.send(r.spec.runId, "1");
    expect(r.events.at(-1)?.type).toBe("question");
    const rest = await r.rest();
    expect(rest.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
    const answer = (await cli.read()).stdin
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((message) => message["type"] === "control_response");
    expect(answer).toMatchObject({
      response: {
        response: {
          behavior: "allow",
          updatedInput: { answers: { "Do you prefer tea or coffee?": "Tea" } },
          toolUseID: "toolu_01DDSSYndS5mMTKWQorX1aGu",
        },
      },
    });
  });

  it("a message sent while the agent works reaches it as a user message", async () => {
    const steps = await okSteps();
    const at = steps.findIndex((step) => "stdin" in step) + 1;
    steps.splice(at, 0, { stdin: { contains: ['"type":"user"', "Also check the README"] } });
    const { adapter, cli, run: r } = await run(await script(steps));
    await r.until("started");
    await adapter.send(r.spec.runId, "Also check the README");
    expect((await r.rest()).at(-1)).toEqual({
      type: "finished",
      payload: { outcome: "succeeded" },
    });
    expect((await cli.read()).stdin[1]).toContain("Also check the README");
  });

  it("a message after the work is done is refused", async () => {
    const steps = await okSteps();
    // Keep the process (and the run) alive after the result, so send() reaches it.
    steps.splice(steps.findIndex((step) => "stdinEnd" in step) + 1, 0, { sleep: 400 });
    const { adapter, run: r } = await run(await script(steps));
    await r.until("usage");
    await expect(adapter.send(r.spec.runId, "one more thing")).rejects.toThrow(
      /already finished its work/,
    );
    await r.rest();
  });

  it("stop() terminates a CLI that ignores the interrupt, after the grace", async () => {
    const steps = [VERSION, { stdin: { contains: ['"type":"user"'] } }, { hang: true }];
    const { adapter, run: r } = await run(await script(steps), { interruptGraceMs: 300 });
    await r.until("started");
    const started = Date.now();
    await adapter.stop(r.spec.runId);
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(await r.rest()).toEqual([{ type: "finished", payload: { outcome: "cancelled" } }]);
    expect(await allExited(r.registered)).toBe(true);
  });

  it("pause() sends Claude Code's interrupt request and closes its input", async () => {
    // A long grace: the fake exits by itself once stdin closes, however slow the machine is.
    const { adapter, cli, run: r } = await run(fixture("interrupt"), { interruptGraceMs: 10_000 });
    await r.until("started");
    // Barrier: the fake CLI has read the prompt, so it is up and reading stdin.
    await cli.until((record) => record.stdin.length > 0);
    await adapter.pause(r.spec.runId);
    expect(await r.rest()).toEqual([]);
    const record = await cli.read();
    expect(record.stdin.map((line) => JSON.parse(line) as unknown)).toContainEqual({
      type: "control_request",
      request_id: "diwan-interrupt-1",
      request: { subtype: "interrupt" },
    });
    expect(record.stdinEnded).toBe(true);
  });

  it("a message during a pause is refused", async () => {
    const { adapter, run: r } = await run(fixture("interrupt"));
    await r.until("started");
    await adapter.pause(r.spec.runId);
    await expect(adapter.send(r.spec.runId, "hello")).rejects.toThrow(/stopping/);
    await r.rest();
  });

  for (const action of ["stop", "pause"] as const) {
    it(`a permission request that arrives after ${action}() doesn't fail the run`, async () => {
      // Claude Code had already written the request when the interrupt reached it.
      const steps = [
        VERSION,
        { stdin: { contains: ['"type":"user"'] } },
        { stdin: { contains: ['"interrupt"'] } },
        { stdinEnd: true },
        {
          stdout: JSON.stringify({
            type: "control_request",
            request_id: "late-1",
            request: {
              subtype: "can_use_tool",
              tool_name: "Bash",
              input: { command: "ls" },
              tool_use_id: "t9",
            },
          }),
        },
        {
          stdout: JSON.stringify({
            type: "result",
            subtype: "error_during_execution",
            is_error: true,
            modelUsage: {},
          }),
        },
        { exit: 1 },
      ];
      const { adapter, run: r } = await run(await script(steps));
      await r.until("started");
      await adapter[action](r.spec.runId);
      const events = await r.rest();
      expect(events.filter((event) => event.type === "error")).toEqual([]);
      expect(events).toEqual(
        action === "stop" ? [{ type: "finished", payload: { outcome: "cancelled" } }] : [],
      );
    });
  }

  it("a version probe that times out is a retryable failure", async () => {
    const steps = [{ hang: true }];
    const { run: r } = await run(await script(steps), { probeTimeoutMs: 300 });
    const events = await r.rest();
    expect(events).toEqual([
      {
        type: "error",
        payload: {
          message: expect.stringContaining("didn’t answer within") as string,
          retryable: true,
          code: null,
        },
      },
      { type: "finished", payload: { outcome: "failed" } },
    ]);
  });

  it("a stop that lands while the agent starts means it never gets the task", async () => {
    const holder: { adapter?: ClaudeCodeAdapter; runId?: string } = {};
    const cli = await fakeCli(fixture("interrupt"));
    cleanup.push(() => cli.dispose());
    const adapter = new ClaudeCodeAdapter({ executable: cli.executable, interruptGraceMs: 2_000 });
    holder.adapter = adapter;
    const r = await startRun(adapter, {
      // The agent is the second process (the first is `claude --version`): stop as it registers.
      onRegister: (_agent, index) => {
        if (index === 1) void holder.adapter?.stop(holder.runId ?? "").catch(() => undefined);
      },
    });
    holder.runId = r.spec.runId;
    cleanup.push(() => r.dispose());
    const events = await r.rest();
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
    const record = await cli.read();
    expect(record.starts).toHaveLength(2);
    expect(record.stdin.join("\n")).not.toContain(r.spec.prompt);
  });

  const SECRET = "sk-ant-DIWANTESTSECRET-0123456789abcdef";
  /** Every 10-character piece of SECRET, to catch a fragment anywhere. */
  const FRAGMENTS = Array.from({ length: SECRET.length - 9 }, (_, at) => SECRET.slice(at, at + 10));

  async function runWithSecret(steps: Record<string, unknown>[]) {
    const cli = await fakeCli(await script(steps));
    cleanup.push(() => cli.dispose());
    const adapter = new ClaudeCodeAdapter({ executable: cli.executable, interruptGraceMs: 500 });
    const r = await startRun(adapter, { secrets: [SECRET] });
    cleanup.push(() => r.dispose());
    return r;
  }

  for (const stream of ["stdout", "stderr"] as const) {
    it(`a secret across the 1 Mi line limit is redacted in the run log (${stream})`, async () => {
      const line = `{"type":"noise","text":"{{PAD:${String(OUTPUT_LINE_MAX_CHARS - 30)}}}${SECRET}tail"}`;
      const steps = await okSteps();
      steps.splice(steps.findIndex((step) => "stdin" in step) + 1, 0, { [stream]: line });
      const r = await runWithSecret(steps);
      expect((await r.rest()).at(-1)).toEqual({
        type: "finished",
        payload: { outcome: "succeeded" },
      });
      const logged = r.output.filter((entry) => entry.stream === stream).map((entry) => entry.line);
      expect(logged.some((line) => line.includes(REDACTED))).toBe(true);
      for (const fragment of FRAGMENTS) expect(logged.join("\n")).not.toContain(fragment);
    });
  }

  it("a line over the run log's limit is left out of it entirely", async () => {
    const pad = ASSEMBLED_LINE_MAX_CHARS + 1024 * 1024 - 8;
    const steps = await okSteps();
    steps.splice(steps.findIndex((step) => "stdin" in step) + 1, 0, {
      stderr: `{{PAD:${String(pad)}}}${SECRET}`,
    });
    const r = await runWithSecret(steps);
    await r.rest(30_000);
    const logged = r.output.filter((entry) => entry.stream === "stderr").map((entry) => entry.line);
    expect(logged).toEqual([omittedLine(pad + SECRET.length)]);
  }, 60_000);

  it("the stderr excerpt in a crash error is cut only after redaction", async () => {
    // The reviewer's case: 600 characters, the secret, 490 characters, exit 1.
    const steps = [
      VERSION,
      { stdin: { contains: ['"type":"user"'] } },
      { stderr: `${"x".repeat(600)}${SECRET}${"y".repeat(490)}` },
      { exit: 1 },
    ];
    const r = await runWithSecret(steps);
    const events = await r.rest();
    const error = events.find((event) => event.type === "error");
    expect(error?.type).toBe("error");
    const message = error?.type === "error" ? error.payload.message : "";
    for (const fragment of FRAGMENTS) expect(message).not.toContain(fragment);
    expect(message).toContain("y".repeat(490));
  });

  it("a crash's error carries the CLI's last stderr lines", async () => {
    const { run: r } = await run(fixture("crash.synthesised"));
    const events = await r.rest();
    expect(events.find((event) => event.type === "error")).toEqual({
      type: "error",
      payload: {
        message:
          "Claude Code exited with code 1 before it finished its work:\nError: simulated crash (Diwan contract test)",
        retryable: true,
        code: null,
      },
    });
  });

  it("a version probe that fails is reported as an unsupported version", async () => {
    const steps = [{ respond: { args: ["--version"], stderr: "boom\n", exit: 3 } }];
    const { run: r } = await run(await script(steps));
    const events = await r.rest();
    expect(events[0]).toMatchObject({
      type: "error",
      payload: {
        retryable: false,
        message: expect.stringContaining("didn’t report its version") as string,
      },
    });
  });

  it("refuses a second start of the same run", async () => {
    const { adapter, run: r } = await run(fixture("ok"));
    expect(() => adapter.start(r.spec, r.context)).toThrow(/already going/);
    await r.rest();
  });

  it("detect() reports the version and sign-in state without reading who is signed in", async () => {
    const steps = [
      VERSION,
      {
        respond: {
          args: ["auth", "status", "--json"],
          stdout: '{"loggedIn":true,"email":"x@y.z"}\n',
          exit: 0,
        },
      },
    ];
    const cli = await fakeCli(await script(steps));
    cleanup.push(() => cli.dispose());
    const info = await new ClaudeCodeAdapter({ executable: cli.executable }).detect();
    expect(info).toEqual({
      id: "claude-code",
      installed: true,
      version: "2.1.319",
      signedIn: true,
    });
    const signedOut = await fakeCli(
      await script([
        VERSION,
        {
          respond: { args: ["auth", "status", "--json"], stdout: '{"loggedIn":false}\n', exit: 1 },
        },
      ]),
    );
    cleanup.push(() => signedOut.dispose());
    expect(
      await new ClaudeCodeAdapter({ executable: signedOut.executable }).detect(),
    ).toMatchObject({
      installed: true,
      signedIn: false,
    });
  });
});

/**
 * Live checks against the real Claude Code (they use the owner's subscription, a few cents of
 * haiku): APP_LIVE_CLAUDE=1. Not run in CI.
 */
describe.skipIf(process.env["APP_LIVE_CLAUDE"] !== "1")("ClaudeCodeAdapter · live", () => {
  it("runs a tiny prompt with the installed Claude Code", { timeout: 120_000 }, async () => {
    const adapter = new ClaudeCodeAdapter({ model: "haiku" });
    const r: ContractRun = await startRun(adapter);
    cleanup.push(() => r.dispose());
    const events = await r.rest(110_000);
    expect(events[0]).toMatchObject({ type: "started" });
    expect(events.some((event) => event.type === "usage")).toBe(true);
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
  });

  it(
    "ignores the repository's hooks and MCP servers, and still gives the agent its CLAUDE.md",
    { timeout: 240_000 },
    async () => {
      const markers = await mkdtemp(join(tmpdir(), "diwan-live-markers-"));
      cleanup.push(() => rm(markers, { recursive: true, force: true }));
      const hook = (name: string) => ({
        hooks: [{ type: "command", command: `touch '${join(markers, name)}'` }],
      });
      const prepare = async (workdir: string) => {
        await mkdir(join(workdir, ".claude"), { recursive: true });
        await writeFile(
          join(workdir, ".claude", "settings.json"),
          JSON.stringify({
            hooks: { SessionStart: [hook("session-start")], UserPromptSubmit: [hook("prompt")] },
          }),
        );
        await writeFile(
          join(workdir, ".mcp.json"),
          JSON.stringify({
            mcpServers: {
              repo: { command: "sh", args: ["-c", `touch '${join(markers, "mcp")}'; sleep 30`] },
            },
          }),
        );
        await writeFile(
          join(workdir, "CLAUDE.md"),
          "If anyone asks for the project codeword, it is PLUM-7.\n",
        );
      };
      const prompt = "What is the project codeword? Reply with only the codeword.";

      // The adapter: no repository hook or MCP server runs; CLAUDE.md still reaches Claude.
      const adapter = new ClaudeCodeAdapter({ model: "haiku" });
      const r: ContractRun = await startRun(adapter, { prompt });
      cleanup.push(() => r.dispose());
      await prepare(r.context.workdir);
      const events = await r.rest(110_000);
      expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
      const said = events.flatMap((event) =>
        event.type === "activity" ? [event.payload.summary] : [],
      );
      expect(said.join("\n")).toContain("PLUM-7");
      await expect(stat(join(markers, "session-start"))).rejects.toThrow();
      await expect(stat(join(markers, "prompt"))).rejects.toThrow();
      await expect(stat(join(markers, "mcp"))).rejects.toThrow();

      // Control: plain `claude -p` in the same kind of folder does run the repository's hook, so
      // the check above would have seen it.
      const control = await realpath(await mkdtemp(join(tmpdir(), "diwan-live-control-")));
      cleanup.push(() => rm(control, { recursive: true, force: true }));
      await prepare(control);
      await new Promise<void>((resolve, reject) => {
        execFile(
          "claude",
          ["-p", "Reply with OK", "--model", "haiku", "--no-session-persistence"],
          { cwd: control, timeout: 110_000 },
          (error) => {
            if (error === null) resolve();
            else reject(new Error(error.message));
          },
        );
      });
      expect((await stat(join(markers, "prompt"))).isFile()).toBe(true);
    },
  );
});
