/**
 * A scripted stand-in for an agent CLI, used by the adapter contract suite (test-only).
 *
 * Run as `node fake-cli.ts <script.jsonl> <record.jsonl> [cli arguments…]` (Node strips the
 * types). It plays the script one step per line and records what it was given, so a test can
 * check what the adapter really sent. It imports only Node built-ins so it runs without a build.
 *
 * Script lines (one JSON object each):
 * - `{ "fake": "header", … }`: metadata (source, CLI version, notes); ignored.
 * - `{ "respond": { "args": [...], "stdout"?: "...", "stderr"?: "...", "exit": 0 } }`: when the
 *   CLI arguments equal `args` exactly (a version probe, say), print and exit; no steps run.
 * - `{ "stdout": "line" }` / `{ "stderr": "line" }`: write one line. In `stdout`, `{{CWD}}`
 *   becomes the working folder (JSON-escaped), so captured paths point into the test's worktree,
 *   and `{{PAD:n}}` becomes `n` letters, for lines longer than the reader's line limit.
 * - `{ "stdin": { "contains": ["…", …] } }`: wait for a stdin line containing every string.
 * - `{ "stdinEnd": true }`: wait until stdin is closed.
 * - `{ "sleep": ms }`, `{ "exit": code }`, `{ "hang": true }` (wait to be killed).
 * - `{ "when": { "argsInclude"?: "…", "argsExclude"?: "…" } }`: the steps after it, up to the
 *   next `when`, run only for a start whose arguments include (or lack) that argument; `{}` runs
 *   them for every start. For CLIs that start one process per turn (Codex resumes a thread with
 *   `exec … resume <id>`), so one script can play each turn.
 * A wait that is not met within 10 s ends the fake with exit code 98 and a reason on stderr, so a
 * test fails with a message instead of hanging.
 *
 * The record file gets `{ "argv", "cwd", "env", "pid" }` first (env names only, never values), then
 * `{ "stdin": line }` per line read, then `{ "stdinEnd": true }`.
 */
import { appendFileSync, readFileSync } from "node:fs";

interface Respond {
  args: string[];
  stdout?: string;
  stderr?: string;
  exit: number;
}

type Step =
  | { fake: string }
  | { respond: Respond }
  | { stdout: string }
  | { stderr: string }
  | { stdin: { contains: string[] } }
  | { stdinEnd: true }
  | { sleep: number }
  | { exit: number }
  | { hang: true }
  | { when: { argsInclude?: string; argsExclude?: string } };

const WAIT_LIMIT_MS = 10_000;

const [scriptPath, recordPath, ...args] = process.argv.slice(2);
if (scriptPath === undefined || recordPath === undefined) {
  process.stderr.write("usage: fake-cli <script> <record> [args…]\n");
  process.exit(2);
}

const record = (entry: Record<string, unknown>): void => {
  appendFileSync(recordPath, `${JSON.stringify(entry)}\n`);
};

const steps = readFileSync(scriptPath, "utf8")
  .split("\n")
  .filter((line) => line.trim() !== "")
  .map((line) => JSON.parse(line) as Step);

record({
  argv: args,
  cwd: process.cwd(),
  env: Object.keys(process.env).sort((left, right) => left.localeCompare(right)),
  pid: process.pid,
});

let respondIndex = 0;
const respondNext = async (): Promise<boolean> => {
  if (respondIndex >= steps.length) return false;
  const step = steps[respondIndex];
  respondIndex += 1;
  if (step === undefined) return false;
  if ("respond" in step && JSON.stringify(step.respond.args) === JSON.stringify(args)) {
    if (step.respond.stdout !== undefined) process.stdout.write(step.respond.stdout);
    if (step.respond.stderr !== undefined) process.stderr.write(step.respond.stderr);
    process.exitCode = step.respond.exit;
    // Let the writes drain, then exit with the code.
    process.stdout.end(() => process.exit(step.respond.exit));
    await new Promise(() => undefined);
  }
  return true;
};
const __poll_respondNext = (): Promise<void> =>
  respondNext().then((again) => (again ? __poll_respondNext() : undefined));
await __poll_respondNext();

const lines: string[] = [];
let buffered = "";
let ended = false;
let wake: (() => void) | undefined;
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  buffered += chunk;
  for (let index = buffered.indexOf("\n"); index !== -1; index = buffered.indexOf("\n")) {
    const line = buffered.slice(0, index);
    buffered = buffered.slice(index + 1);
    record({ stdin: line });
    lines.push(line);
  }
  wake?.();
});
process.stdin.on("end", () => {
  if (buffered !== "") {
    record({ stdin: buffered });
    lines.push(buffered);
    buffered = "";
  }
  ended = true;
  record({ stdinEnd: true });
  wake?.();
});

/** Waits until `ready()` holds, or gives up after WAIT_LIMIT_MS. */
async function until(ready: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  const step = async (): Promise<boolean> => {
    if (ready()) return false;
    if (Date.now() > deadline) {
      process.stderr.write(`fake-cli: timed out waiting for ${what}\n`);
      process.exit(98);
    }
    await new Promise<void>((resolve) => {
      wake = resolve;
      setTimeout(resolve, 50);
    });
    return true;
  };
  const __poll_step = (): Promise<void> =>
    step().then((again) => (again ? __poll_step() : undefined));
  await __poll_step();
}

/** Writes and waits until the pipe took it, so output order and backpressure are real. */
const write = (stream: NodeJS.WriteStream, text: string): Promise<void> =>
  new Promise((resolve) => {
    if (stream.write(text)) resolve();
    else stream.once("drain", resolve);
  });

let active = true;
let stepIndex = 0;
const playNext = async (): Promise<boolean> => {
  if (stepIndex >= steps.length) return false;
  const step = steps[stepIndex];
  stepIndex += 1;
  if (step === undefined) return false;
  if ("when" in step) {
    const { argsInclude, argsExclude } = step.when;
    active =
      (argsInclude === undefined || args.includes(argsInclude)) &&
      (argsExclude === undefined || !args.includes(argsExclude));
    return true;
  }
  if (!active || "fake" in step || "respond" in step) return true;
  if ("stdout" in step) {
    const cwd = JSON.stringify(process.cwd()).slice(1, -1);
    const line = step.stdout
      .replaceAll("{{CWD}}", cwd)
      .replace(/\{\{PAD:(\d+)\}\}/g, (_match, count: string) => "a".repeat(Number(count)));
    await write(process.stdout, `${line}\n`);
  } else if ("stderr" in step) {
    const line = step.stderr.replace(/\{\{PAD:(\d+)\}\}/g, (_match, count: string) =>
      "a".repeat(Number(count)),
    );
    await write(process.stderr, `${line}\n`);
  } else if ("stdin" in step) {
    const wanted = step.stdin.contains;
    let found = -1;
    await until(
      () => {
        found = lines.findIndex((line) => wanted.every((part) => line.includes(part)));
        return found !== -1;
      },
      `a stdin line with ${JSON.stringify(wanted)}`,
    );
    lines.splice(0, found + 1);
  } else if ("stdinEnd" in step) {
    await until(() => ended, "stdin to close");
  } else if ("sleep" in step) {
    await new Promise((resolve) => setTimeout(resolve, step.sleep));
  } else if ("exit" in step) {
    process.stdout.end(() => process.exit(step.exit));
    await new Promise(() => undefined);
  } else {
    setInterval(() => undefined, 60_000);
    await new Promise(() => undefined);
  }
  return true;
};
const __poll_playNext = (): Promise<void> =>
  playNext().then((again) => (again ? __poll_playNext() : undefined));
await __poll_playNext();
process.exit(0);
