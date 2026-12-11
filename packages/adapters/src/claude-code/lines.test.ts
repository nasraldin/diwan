import { setImmediate } from "node:timers/promises";

import { describe, expect, it } from "vitest";

import { AgentProcess, OUTPUT_LINE_MAX_CHARS } from "../process.js";
import {
  ASSEMBLED_LINE_MAX_CHARS,
  LineAssembler,
  LogJoiner,
  omittedLine,
  recordOutput,
} from "./lines.js";
import {
  isSupportedClaudeCode,
  parseClaudeCodeVersion,
  ClaudeCodeVersionError,
  SUPPORTED_CLAUDE_CODE,
} from "./version.js";

const LIMIT = OUTPUT_LINE_MAX_CHARS;
const cut = (line: string) => ({ stream: "stdout" as const, line, cut: true as const });
const whole = (line: string) => ({ stream: "stdout" as const, line });
const texts = (lines: { text: string }[]) => lines.map((line) => line.text);

/** A JSON line of exactly `length` characters. */
function jsonLine(length: number, fill = "a"): string {
  const shell = JSON.stringify({ type: "assistant", text: "" });
  return JSON.stringify({ type: "assistant", text: fill.repeat(length - shell.length) });
}

/** Splits a line into the pieces AgentProcess would hand out. */
function pieces(line: string): string[] {
  const out: string[] = [];
  for (let at = 0; at < line.length; at += LIMIT) out.push(line.slice(at, at + LIMIT));
  return out;
}

describe("LineAssembler", () => {
  it("passes whole lines through", () => {
    const lines = new LineAssembler();
    expect(texts(lines.push(whole('{"a":1}')))).toEqual(['{"a":1}']);
  });

  it("puts a cut line back together at its shorter tail", () => {
    const line = jsonLine(LIMIT * 2 + 10);
    const lines = new LineAssembler();
    const [first, second, tail] = pieces(line);
    expect(lines.push(cut(first ?? ""))).toEqual([]);
    expect(lines.push(cut(second ?? ""))).toEqual([]);
    const done = lines.push(cut(tail ?? ""));
    expect(texts(done)).toEqual([line]);
    expect(done[0]?.value).toEqual(JSON.parse(line));
  });

  it("finds the end of a line whose length is an exact multiple of the limit (no tail piece)", () => {
    const one = jsonLine(LIMIT * 2);
    const two = jsonLine(LIMIT * 2, "b");
    const lines = new LineAssembler();
    const out = [...pieces(one), ...pieces(two)].flatMap((piece) => lines.push(cut(piece)));
    expect(texts(out)).toEqual([one, two]);
  });

  it("keeps collecting when a piece ends in a brace inside a string", () => {
    const line = JSON.stringify({
      type: "assistant",
      text: `${"x".repeat(LIMIT - 30)}}}}}}}}}}}}}}}}}}}}}${"y".repeat(100)}`,
    });
    const lines = new LineAssembler();
    const [first, rest] = [line.slice(0, LIMIT), line.slice(LIMIT)];
    expect(first.endsWith("}")).toBe(true);
    expect(lines.push(cut(first))).toEqual([]);
    expect(texts(lines.push(cut(rest)))).toEqual([line]);
  });

  it("hands out an unfinished cut line when a whole line follows it", () => {
    const lines = new LineAssembler();
    lines.push(cut("x".repeat(LIMIT)));
    expect(texts(lines.push(whole('{"b":2}')))).toEqual(["x".repeat(LIMIT), '{"b":2}']);
    expect(lines.flush()).toEqual([]);
  });

  it("drops a line longer than the bound and recovers at the next line", () => {
    const lines = new LineAssembler();
    const piece = "z".repeat(LIMIT);
    const count = ASSEMBLED_LINE_MAX_CHARS / LIMIT + 2;
    const out: string[] = [];
    for (let index = 0; index < count; index += 1) out.push(...texts(lines.push(cut(piece))));
    out.push(...texts(lines.push(cut("zzz}"))));
    expect(out).toEqual([]);
    expect(lines.dropped).toBe(1);
    expect(texts(lines.push(whole('{"c":3}')))).toEqual(['{"c":3}']);
    expect(texts(lines.push(cut('{"d":')))).toEqual([]);
    expect(texts(lines.push(cut("4}")))).toEqual(['{"d":4}']);
  });

  it("flushes what is left when the stream ends", () => {
    const lines = new LineAssembler();
    lines.push(cut('{"partial":'));
    expect(texts(lines.flush())).toEqual(['{"partial":']);
  });
});

describe("LogJoiner", () => {
  const SECRET = "sk-ant-DIWAN-LOG-SECRET-0123456789";
  const redact = (text: string) => text.replaceAll(SECRET, "[redacted]");
  /** Every write, redacted the way the runner redacts each RunContext.output call. */
  const logged = (writes: string[]) => writes.map(redact).join("\n");
  /** Each 10-character piece of the secret, to catch a fragment anywhere. */
  const fragments = Array.from({ length: SECRET.length - 9 }, (_, at) => SECRET.slice(at, at + 10));

  it("writes a cut line whole, so a secret across the cut is redacted", () => {
    const joiner = new LogJoiner();
    const line = `${"a".repeat(LIMIT - 10)}${SECRET}${"b".repeat(100)}`;
    const writes = [
      ...pieces(line).flatMap((piece) => joiner.push(cut(piece))),
      ...joiner.push(whole("next")),
    ];
    expect(writes).toEqual([line, "next"]);
    for (const fragment of fragments) expect(logged(writes)).not.toContain(fragment);
  });

  it("writes nothing of a line over the limit, only a note with its length", () => {
    for (const offset of [-8, 8, -LIMIT + 3]) {
      // A secret right at the old chunk boundaries (16 Mi, and 64 Ki before it).
      const before = ASSEMBLED_LINE_MAX_CHARS + offset;
      const line = `${"a".repeat(before)}${SECRET}${"b".repeat(LIMIT)}`;
      const joiner = new LogJoiner();
      const writes = [
        ...pieces(line).flatMap((piece) => joiner.push(cut(piece))),
        ...joiner.flush(),
      ];
      expect(writes).toEqual([omittedLine(line.length)]);
      for (const fragment of fragments) expect(logged(writes)).not.toContain(fragment);
    }
  });

  it("carries on normally after an omitted line", () => {
    const joiner = new LogJoiner();
    const big = "z".repeat(ASSEMBLED_LINE_MAX_CHARS + LIMIT);
    const writes = [
      ...pieces(big).flatMap((piece) => joiner.push(cut(piece))),
      ...joiner.push(whole("after")),
    ];
    expect(writes).toEqual([omittedLine(big.length), "after"]);
    expect([...joiner.push(cut("x")), ...joiner.flush()]).toEqual(["x"]);
  });
});

it("records the real child's complete log lines before the parser receives the next message", async () => {
  const output =
    `process.stdout.write("x".repeat(${String(LIMIT)}) + " tail\\nnext\\n");` +
    'process.stderr.write("last diagnostic");';
  const agent = await AgentProcess.start(process.execPath, ["-e", output], {
    cwd: process.cwd(),
    env: process.env,
  });
  const stdout: string[] = [];
  const stderr: string[] = [];
  let writing = false;
  const recorded = recordOutput(agent.output(), async (stream, line) => {
    expect(writing).toBe(false);
    writing = true;
    await setImmediate();
    (stream === "stdout" ? stdout : stderr).push(line);
    writing = false;
  });
  for await (const piece of recorded) {
    if (piece.stream === "stdout" && piece.line === "next") {
      expect(stdout.map((line) => line.length)).toEqual([LIMIT + 5, 4]);
      expect(stdout[0]?.endsWith(" tail")).toBe(true);
    }
  }
  expect(await agent.exited).toMatchObject({ code: 0 });
  expect(stdout.at(-1)).toBe("next");
  expect(stderr).toEqual(["last diagnostic"]);
});

describe("Claude Code version pin", () => {
  it("reads the version from `claude --version`", () => {
    expect(parseClaudeCodeVersion("2.1.319 (Claude Code)\n")).toBe("2.1.319");
    expect(parseClaudeCodeVersion("Claude Code")).toBeNull();
  });

  it("supports the pinned range only", () => {
    expect(SUPPORTED_CLAUDE_CODE).toEqual({ min: "2.1.319", below: "2.2.0" });
    expect(isSupportedClaudeCode("2.1.319")).toBe(true);
    expect(isSupportedClaudeCode("2.1.400")).toBe(true);
    expect(isSupportedClaudeCode("2.1.318")).toBe(false);
    expect(isSupportedClaudeCode("2.2.0")).toBe(false);
    expect(isSupportedClaudeCode("3.0.0")).toBe(false);
    expect(isSupportedClaudeCode("2.0.999")).toBe(false);
  });

  it("explains an unsupported version and what to do", () => {
    const error = new ClaudeCodeVersionError("2.0.5");
    expect(error).toBeInstanceOf(Error);
    expect(error.found).toBe("2.0.5");
    expect(error.message).toContain("Claude Code 2.0.5 isn’t supported");
    expect(error.message).toContain("claude install 2.1.319");
    expect(new ClaudeCodeVersionError(null).message).toContain("didn’t report its version");
  });
});
