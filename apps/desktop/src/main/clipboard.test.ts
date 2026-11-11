import { describe, expect, it } from "vitest";

import { type ClipboardLike, copyWithExpiry } from "./clipboard.js";

function fake(): ClipboardLike & { text: string } {
  return {
    text: "",
    writeText(text) {
      this.text = text;
    },
    readText() {
      return this.text;
    },
    clear() {
      this.text = "";
    },
  };
}

describe("copyWithExpiry (S7)", () => {
  it("clears the copied codes after the delay", async () => {
    const clipboard = fake();
    let later: () => void = () => undefined;
    await copyWithExpiry(clipboard, "AAAAA-BBBBB", { ms: 1000, schedule: (run) => (later = run) });
    expect(clipboard.text).toBe("AAAAA-BBBBB");
    later();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(clipboard.text).toBe("");
  });

  it("leaves something the owner copied since", async () => {
    const clipboard = fake();
    let later: () => void = () => undefined;
    await copyWithExpiry(clipboard, "AAAAA-BBBBB", { ms: 1000, schedule: (run) => (later = run) });
    await clipboard.writeText("my own note");
    later();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(clipboard.text).toBe("my own note");
  });
});
