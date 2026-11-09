import { describe, expect, it } from "vitest";

import { AgentProcess, OUTPUT_LINE_MAX_CHARS, type OutputLine } from "../process.js";
import { JSONL_LINE_MAX_CHARS, JsonlAssembler, type JsonlLine } from "./lines.js";

const cut = (line: string): OutputLine => ({ stream: "stdout", line, cut: true });
const whole = (line: string): OutputLine => ({ stream: "stdout", line });

function feed(pieces: OutputLine[]): JsonlLine[] {
  const assembler = new JsonlAssembler();
  return [...pieces.flatMap((piece) => assembler.push(piece)), ...assembler.flush()];
}

describe("JsonlAssembler", () => {
  it("passes whole lines through", () => {
    expect(feed([whole('{"type":"turn.started"}')])).toEqual([
      { kind: "line", text: '{"type":"turn.started"}' },
    ]);
  });

  it("joins the pieces of a cut line where its object closes, braces in strings included", () => {
    const event = JSON.stringify({
      type: "item.completed",
      item: { text: 'a }} " \\ ]] b', more: 'q" }} z' },
    });
    const pieces = [event.slice(0, 10), event.slice(10, 31), event.slice(31)].map(cut);
    expect(feed([...pieces, whole('{"type":"turn.started"}')])).toEqual([
      { kind: "line", text: event },
      { kind: "line", text: '{"type":"turn.started"}' },
    ]);
  });

  it("ends a cut line at the next whole line when its newline fell on a piece boundary", () => {
    expect(feed([cut('{"a":'), cut('"b"'), whole("{}")])).toEqual([
      { kind: "line", text: '{"a":"b"' },
      { kind: "line", text: "{}" },
    ]);
  });

  it("skips a line longer than the bound without holding it", () => {
    const piece = "x".repeat(OUTPUT_LINE_MAX_CHARS);
    const pieces = [
      cut(`{"t":"${piece}`),
      ...Array.from({ length: 8 }, () => cut(piece)),
      cut('"}'),
    ];
    const result = feed([...pieces, whole("{}")]);
    expect(result[0]).toMatchObject({ kind: "skipped" });
    expect((result[0] as { chars: number }).chars).toBeGreaterThan(JSONL_LINE_MAX_CHARS);
    expect(result[1]).toEqual({ kind: "line", text: "{}" });
  });

  it("puts back a 3 Mi character event a real process printed in cut pieces", async () => {
    const text = "y".repeat(3 * OUTPUT_LINE_MAX_CHARS);
    const script = `process.stdout.write(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:${JSON.stringify("")}+"y".repeat(${String(text.length)})}})+"\\n"+'{"type":"turn.started"}\\n')`;
    const agent = await AgentProcess.start(process.execPath, ["-e", script], {
      cwd: process.cwd(),
      env: { PATH: process.env["PATH"] ?? "" },
    });
    const assembler = new JsonlAssembler();
    const lines: JsonlLine[] = [];
    let cutPieces = 0;
    for await (const piece of agent.output()) {
      if (piece.cut === true) cutPieces += 1;
      if (piece.stream === "stdout") lines.push(...assembler.push(piece));
    }
    lines.push(...assembler.flush());
    await agent.terminate();
    expect(cutPieces).toBeGreaterThan(1);
    expect(lines).toHaveLength(2);
    expect(JSON.parse((lines[0] as { text: string }).text)).toEqual({
      type: "item.completed",
      item: { type: "agent_message", text },
    });
    expect(lines[1]).toEqual({ kind: "line", text: '{"type":"turn.started"}' });
  });
});
