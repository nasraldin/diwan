import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { render } from "./test-render.js";

const { SessionCover } = await import("./session-cover.js");
const { flowOwnsKey } = await import("./keys.js");

describe("SessionCover (UI-N1)", () => {
  it("makes the flow inert and the cover a labelled modal dialog while the session is over", () => {
    const html = render(SessionCover, {
      flow: createElement("button", null, "Create “Home”"),
      cover: createElement("input", { "aria-label": "Password" }),
    });
    expect(html).toMatch(/<div class="dw-flow-host" inert="" data-flow-blocked="">/);
    expect(html).toMatch(/<dialog class="dw-flow-reauth" open=""/);
    expect(html).toContain('aria-modal="true"');
    expect(html).toMatch(/aria-labelledby="[^"]+"/);
    expect(html).toContain("Sign in again to carry on setting up Moca Studio");
  });

  it("leaves the flow alone when the session is fine", () => {
    const html = render(SessionCover, { flow: createElement("button", null, "Go"), cover: null });
    expect(html).not.toContain("inert");
    expect(html).not.toContain("<dialog");
  });
});

describe("flowOwnsKey (UI-N1)", () => {
  const press = (target: unknown) => ({ target }) as unknown as KeyboardEvent;

  it("stands down while the flow is blocked, and for keys pressed inside a dialog", () => {
    const blocked = { querySelector: () => ({}) };
    const open = { querySelector: () => null };
    vi.stubGlobal(
      "Element",
      class FakeElement {
        closest(): unknown {
          return {};
        }
      },
    );
    vi.stubGlobal("document", blocked);
    expect(flowOwnsKey(press(null))).toBe(false);
    vi.stubGlobal("document", open);
    expect(flowOwnsKey(press(null))).toBe(true);
    const inDialog = new (globalThis as unknown as { Element: new () => object }).Element();
    expect(flowOwnsKey(press(inDialog))).toBe(false);
    vi.unstubAllGlobals();
  });
});
