import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, expect, it } from "vitest";

import { CONTRACT_PROMPT, describeAdapterContract } from "../contract/index.js";
import { CodexAdapter } from "./adapter.js";
import { SUPPORTED_CODEX_VERSION } from "./version.js";

/*
 * The shared adapter contract, played from the real Codex CLI 0.167.0 transcripts in
 * fixtures/0.167.0 (see its README). The fake-CLI scripts are built from them here, so the
 * captures stay the single source; the few scenarios a real CLI can't be made to produce on
 * demand (a crash, a malformed or 1.5 Mi line, a run that never ends) are the real `command`
 * transcript with one step changed, and say so in their header.
 */
const transcript = (name: string): string[] =>
  readFileSync(
    fileURLToPath(new URL(`./fixtures/${SUPPORTED_CODEX_VERSION}/${name}.jsonl`, import.meta.url)),
    "utf8",
  )
    .split("\n")
    .filter((line) => line.trim() !== "")
    // Paths the real run printed point into the test's worktree.
    .map((line) => line.replaceAll("/tmp/studio-codex-real", "{{CWD}}"));

type Step = Record<string, unknown>;
const version = (printed = `codex-cli ${SUPPORTED_CODEX_VERSION}`): Step => ({
  respond: { args: ["--version"], stdout: `${printed}\n`, exit: 0 },
});
const header = (note: string): Step => ({
  fake: "header",
  cliVersion: SUPPORTED_CODEX_VERSION,
  source: "fixtures/0.167.0 (captured), built into a script by contract.test.ts",
  note,
});
/** One `codex exec` turn: reads its input from stdin to the end, then prints its JSONL. */
const turn = (input: string, lines: readonly string[], exit: number): Step[] => [
  { stdin: { contains: [input] } },
  { stdinEnd: true },
  ...lines.map((line) => ({ stdout: line })),
  { exit },
];

const folder = mkdtempSync(join(tmpdir(), "studio-codex-contract-"));
afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});
const script = (name: string, steps: Step[]): string => {
  const path = join(folder, `${name}.jsonl`);
  writeFileSync(path, steps.map((step) => JSON.stringify(step)).join("\n") + "\n");
  return path;
};

const command = transcript("command");
const [threadStarted = "", turnStarted = "", ...afterStart] = command;
const ANSWER = "Call it hello.txt.";

// The scripts below split the capture into its first two lines and the rest: they must be these.
it("builds its scripts from a capture that opens with thread.started, then turn.started", () => {
  expect(JSON.parse(threadStarted)).toMatchObject({ type: "thread.started" });
  expect(JSON.parse(turnStarted)).toEqual({ type: "turn.started" });
  expect(afterStart.length).toBeGreaterThan(0);
});

const finish = script("finish", [
  version(),
  header("command.jsonl as captured"),
  ...turn(CONTRACT_PROMPT, command, 0),
]);
const questionScript = script("question", [
  version(),
  header("question.jsonl, then answer.jsonl for the resumed turn, as captured"),
  { when: { argsExclude: "resume" } },
  ...turn(CONTRACT_PROMPT, transcript("question"), 0),
  { when: { argsInclude: "resume" } },
  ...turn(ANSWER, transcript("answer"), 0),
]);
const holding = (name: string, note: string) =>
  script(name, [
    version(),
    header(note),
    { stdin: { contains: [CONTRACT_PROMPT] } },
    { stdinEnd: true },
    { stdout: threadStarted },
    { stdout: turnStarted },
    { hang: true },
  ]);

/** The capture's reset time, “4:50 AM”, read on the day it was captured. */
const capturedAt = new Date(2026, 10, 9, 4, 5);

describeAdapterContract({
  name: "codex",
  makeAdapter: (executable) =>
    new CodexAdapter({
      command: executable,
      graceMs: 500,
      interruptGraceMs: 500,
      probeTimeoutMs: 5_000,
      now: () => capturedAt,
    }),
  scenarios: {
    finish,
    activity: {
      script: finish,
      expect: [
        {
          type: "activity",
          payload: {
            summary:
              "I’ll run `ls` in the current folder and count its entries without changing anything.",
          },
        },
        { type: "activity", payload: { summary: "Running /bin/zsh -lc 'ls -1'" } },
        { type: "command", payload: { command: "/bin/zsh -lc 'ls -1'", exitCode: 0 } },
        {
          type: "activity",
          payload: { summary: "`ls` lists 1 entry: README.md. Nothing was changed." },
        },
      ],
    },
    question: {
      script: questionScript,
      answer: ANSWER,
      text: "Which file name should I use for the greeting file?",
    },
    usage: {
      script: questionScript,
      answer: ANSWER,
      // Codex reports the thread's running total per turn (question: 23,764 in, 22,656 of them
      // cached, 29 out; after the answer: 47,574 / 46,208 / 57), so turn 2 is the difference.
      expect: [
        { inputTokens: 1_108, outputTokens: 29, cacheTokens: 22_656, costUsd: null, exact: false },
        { inputTokens: 258, outputTokens: 28, cacheTokens: 23_552, costUsd: null, exact: false },
      ],
    },
    rateLimited: {
      script: script("rate-limited", [
        version(),
        header("rate-limited.jsonl as captured (the account was at its usage limit)"),
        ...turn(CONTRACT_PROMPT, transcript("rate-limited"), 1),
      ]),
      resetAt: new Date(2026, 10, 9, 4, 50).toISOString(),
    },
    agentError: {
      script: script("signed-out", [
        version(),
        header("signed-out.jsonl as captured (CODEX_HOME was an empty folder)"),
        ...turn(CONTRACT_PROMPT, transcript("signed-out"), 1),
      ]),
      retryable: false,
    },
    crash: script("crash", [
      version(),
      header("command.jsonl, but the CLI dies after the first message (synthesised)"),
      ...turn(CONTRACT_PROMPT, [threadStarted, turnStarted, afterStart[0] ?? ""], 1),
    ]),
    malformedLine: script("malformed-line", [
      version(),
      header("command.jsonl with a line that is not JSON (synthesised)"),
      ...turn(CONTRACT_PROMPT, [threadStarted, turnStarted, "not JSON at all", ...afterStart], 0),
    ]),
    longLine: {
      script: script("long-line", [
        version(),
        header("command.jsonl with a 1.5 Mi character reasoning item (synthesised)"),
        ...turn(
          CONTRACT_PROMPT,
          [
            threadStarted,
            turnStarted,
            JSON.stringify({
              type: "item.completed",
              item: { id: "item_9", type: "reasoning", text: "Long: {{PAD:1572864}}" },
            }),
            ...afterStart,
          ],
          0,
        ),
      ]),
      expect: {
        type: "activity",
        payload: { summary: expect.stringMatching(/^Long: a{900,}…$/) as string },
      },
    },
    cancel: holding("cancel", "command.jsonl's start, then the turn keeps going (synthesised)"),
    cancelUnresponsive: holding(
      "unresponsive",
      "command.jsonl's start, then the CLI hangs until it is killed (synthesised)",
    ),
    pause: holding("pause", "command.jsonl's start, then the turn keeps going (synthesised)"),
    unsupportedVersion: script("unsupported-version", [
      version("codex-cli 0.166.1"),
      header("another Codex version (synthesised)"),
      ...turn(CONTRACT_PROMPT, command, 0),
    ]),
  },
});
