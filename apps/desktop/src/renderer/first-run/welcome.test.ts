import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { initialState } from "./flow.js";
import { flowKey } from "./keys.js";
import { render, stubActions } from "./test-render.js";

const { Welcome } = await import("./welcome.js");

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
  it("greets with the character name from Diwan and offers two actions with no footer", () => {
    const en = render(Welcome, props("conversation"));
    expect(en).toContain("Hi, I’m Robot from Diwan.");
    expect(en).toContain(
      "What are you working on? I’ll help your AI agents work together on it. Let’s get set up.",
    );
    expect(en).toContain("Let’s start");
    expect(en).toContain("I already have a server");
    expect(en).not.toContain("تحدث معي بالعربية");
    expect(en).not.toContain("dw-flow__footer");
    expect(en).toMatch(/dw-fr-welcome__hint"[^>]*><svg/);
    const ar = render(Welcome, props("conversation"), "ar");
    expect(ar).toContain("مرحبًا، أنا ⁨الروبوت⁩ من ديوان.");
    expect(ar).toContain(
      "ما الذي تعمل عليه؟ سأساعدك على تنسيق العمل بين وكلاء الذكاء الاصطناعي لديك. لنبدأ الإعداد معًا.",
    );
    expect(ar).toContain("لنبدأ");
    expect(ar).toContain("لديّ خادم بالفعل");
    expect(ar).not.toContain("Talk to me in English");
    expect(ar).not.toContain("dw-flow__footer");
  });

  it("autofocuses the Prominent button with its key hint", () => {
    const html = render(Welcome, props("conversation"));
    expect(html).toMatch(
      /autofocus=""[^>]*data-variant="prominent"|data-variant="prominent"[^>]*autofocus=""/,
    );
    expect(html).toContain("↵");
  });

  it("uses the standardized lead copy and two actions in Step by step without a language picker or footer", () => {
    const html = render(Welcome, props("step-by-step"));
    expect(html).toContain(
      "What are you working on? I’ll help your AI agents work together on it. Let’s get set up.",
    );
    expect(html).toContain("Let’s start");
    expect(html).toContain("I already have a server");
    expect(html).not.toContain("Choose your language");
    expect(html).not.toContain("اختر لغتك");
    expect(html).not.toContain("dw-flow__footer");
    expect(html).toMatch(/dw-fr-welcome__hint"[^>]*><svg/);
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
