import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { initialState } from "./flow.js";
import { flowKey } from "./keys.js";
import { render, stubActions } from "./test-render.js";

const { Welcome, otherLocale } = await import("./welcome.js");

const props = (layout: "conversation" | "step-by-step") => ({
  state: initialState("Asia/Dubai"),
  actions: stubActions(),
  toolbar: createElement("div"),
  controlPlane: null,
  connection: { kind: "none" as const },
  onSignIn: () => undefined,
  layout,
});

describe("A1 Welcome", () => {
  it("offers the other language in its own words", () => {
    expect(otherLocale("en")).toBe("ar");
    expect(otherLocale("ar")).toBe("en");
    const en = render(Welcome, props("conversation"));
    expect(en).toContain("Hi, I’m Moca Studio.");
    expect(en).toContain('lang="ar"');
    expect(en).toContain("تحدث معي بالعربية");
    expect(en).toContain("I already have a server");
    const ar = render(Welcome, props("conversation"), "ar");
    expect(ar).toContain("مرحبًا، أنا موكا استوديو.");
    expect(ar).toContain("Talk to me in English");
  });

  it("autofocuses the Prominent button with its key hint", () => {
    const html = render(Welcome, props("conversation"));
    expect(html).toMatch(
      /autofocus=""[^>]*data-variant="prominent"|data-variant="prominent"[^>]*autofocus=""/,
    );
    expect(html).toContain("↵");
  });

  it("shows the bilingual language picker in Step by step", () => {
    const html = render(Welcome, props("step-by-step"));
    expect(html).toContain("Choose your language");
    expect(html).toContain("اختر لغتك");
    expect(html).toContain("English");
    expect(html).toContain("العربية");
    expect(html).toContain("Get started");
    expect(html).toContain("Moca Studio · Private · Runs on your machines");
  });
});

describe("first-run keys", () => {
  const key = (init: Partial<Parameters<typeof flowKey>[0]>) =>
    flowKey({
      key: "",
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      target: null,
      ...init,
    });

  it("reads ⌘↵, ↵ and digits, and nothing else", () => {
    expect(key({ key: "Enter", metaKey: true })).toEqual({ kind: "submit" });
    expect(key({ key: "Enter", ctrlKey: true })).toEqual({ kind: "submit" });
    expect(key({ key: "Enter" })).toEqual({ kind: "enter" });
    expect(key({ key: "2" })).toEqual({ kind: "digit", digit: 2 });
    expect(key({ key: "0" })).toBeNull();
    expect(key({ key: "2", metaKey: true })).toBeNull();
    expect(key({ key: "Enter", shiftKey: true })).toBeNull();
    expect(key({ key: "Enter", isComposing: true })).toBeNull();
  });
});
