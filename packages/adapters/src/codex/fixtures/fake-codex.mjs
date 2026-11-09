#!/usr/bin/env node
// A stand-in for the Codex CLI in the adapter's tests: a real process that replays transcripts
// captured from the real CLI (see README.md). Tests only.
//
// FAKE_CODEX_VERSION   what `--version` prints (default `codex-cli 0.167.0`)
// FAKE_CODEX_LOG       file that gets one JSON line per `exec` call: { args, stdin }
// FAKE_CODEX_TURNS     transcript files, comma-separated; the nth `exec` call replays the nth
// FAKE_CODEX_HOLD      replay this many lines of the turn, then wait for a signal; SIGINT ends
//                      the turn the way Codex does (no turn event, exit 1)
// FAKE_CODEX_IGNORE_SIGINT  a held turn ignores SIGINT (only SIGTERM/SIGKILL end it)
// CODEX_HOME ending in `logged-out`: `login status` says “Not logged in” (CODEX_HOME is the
//                      one variable the adapter allow-lists, so detect() passes it on)
import { appendFileSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
const env = process.env;

if (args[0] === "--version") {
  process.stdout.write(`${env.FAKE_CODEX_VERSION ?? "codex-cli 0.167.0"}\n`);
  process.exit(0);
}
if (args[0] === "login" && args[1] === "status") {
  if (env.CODEX_HOME?.endsWith("logged-out")) {
    process.stdout.write("Not logged in\n");
    process.exit(1);
  }
  process.stdout.write("Logged in using ChatGPT\n");
  process.exit(0);
}
if (args[0] !== "exec") {
  process.stderr.write(`fake-codex: unexpected arguments ${JSON.stringify(args)}\n`);
  process.exit(2);
}

let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  stdin += chunk;
});
process.stdin.on("end", () => {
  const log = env.FAKE_CODEX_LOG;
  if (!log) throw new Error("FAKE_CODEX_LOG is not set");
  let calls;
  try {
    calls = readFileSync(log, "utf8").split("\n").filter(Boolean).length;
  } catch {
    calls = 0;
  }
  appendFileSync(log, `${JSON.stringify({ args, stdin })}\n`);
  const turns = (env.FAKE_CODEX_TURNS ?? "").split(",").filter(Boolean);
  const file = turns[calls];
  if (file === undefined) {
    process.stderr.write(`fake-codex: no transcript for exec call ${String(calls + 1)}\n`);
    process.exit(2);
  }
  const lines = readFileSync(file, "utf8").split("\n").filter(Boolean);
  const hold = env.FAKE_CODEX_HOLD === undefined ? Infinity : Number(env.FAKE_CODEX_HOLD);
  const shown = lines.slice(0, hold);
  process.stdout.write(shown.map((line) => `${line}\n`).join(""));
  if (shown.length < lines.length) {
    process.on("SIGINT", () => {
      if (env.FAKE_CODEX_IGNORE_SIGINT) return;
      // Codex records the turn as interrupted and prints no turn event.
      process.exit(1);
    });
    setInterval(() => undefined, 1_000);
    return;
  }
  process.exitCode = lines.some((line) => line.includes('"type":"turn.failed"')) ? 1 : 0;
});
