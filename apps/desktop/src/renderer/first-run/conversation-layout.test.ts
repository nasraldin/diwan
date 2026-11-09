import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { type Action, type FlowState, initialState, reduce } from "./flow.js";
import { render, stubActions } from "./test-render.js";

const { ConversationLayout } = await import("./conversation-layout.js");

const props = (state: FlowState) => ({
  state,
  actions: stubActions(),
  toolbar: createElement("div"),
  controlPlane: null,
  connection: { kind: "none" as const },
  onSignIn: () => undefined,
});
const run = (...actions: Action[]): FlowState => actions.reduce(reduce, initialState("Asia/Dubai"));

describe("Conversation layout (S12)", () => {
  it("A2 asks inline with the choice cards and no panel (47:2234)", () => {
    const html = render(ConversationLayout, props(run({ type: "start" })));
    expect(html).toContain("Your Diwan so far");
    expect(html).toContain("First question: where should I run?");
    expect(html).toContain("On this Mac");
    expect(html).toContain("Recommended");
    expect(html).toContain("Waiting for your answer…");
    expect(html).toContain("Pick an answer, or ask me anything…");
    expect(html).toContain("↵ to send · 1–9 to pick an answer · works offline in basic mode");
    expect(html).toMatch(/Today \d\d:\d\d/u);
    expect(html).not.toContain("Opened by Diwan");
  });

  it("A2 server unreachable offers Check again (↵) and this Mac (2)", () => {
    const html = render(
      ConversationLayout,
      props(
        run(
          { type: "start" },
          { type: "choose_where", where: "server" },
          { type: "server_input", value: "https://diwan.tail4e2a.ts.net" },
          { type: "server_checked", status: { state: "unreachable", code: "unreachable" } },
        ),
      ),
    );
    expect(html).toContain("I can’t reach that address.");
    expect(html).toContain("Is Tailscale running on both machines?");
    expect(html).toContain("Check again");
    expect(html).toContain("Use this Mac instead");
    expect(html).toContain("My server · can’t connect");
  });

  it("B1 opens the owner panel once the name is given (49:7805)", () => {
    const html = render(
      ConversationLayout,
      props(
        run(
          { type: "start" },
          { type: "choose_where", where: "this_mac" },
          { type: "go", step: "owner" },
          { type: "give_name", fullName: "Nasr Aldin" },
        ),
      ),
    );
    expect(html).toContain("Nice to meet you, Nasr Aldin. ✓");
    expect(html).toContain("Opened by Diwan");
    expect(html).toContain("Create your owner account");
    expect(html).toContain("Nasr Aldin · waiting for email…");
    expect(html).toContain("⌘↵");
  });

  it("B3b in Arabic mirrors the copy and shows the create button (53:18269)", () => {
    const state = run(
      { type: "go", step: "freedom" },
      { type: "workspace", change: { name: "المنزل" } },
    );
    const html = render(ConversationLayout, props(state), "ar");
    expect(html).toContain("حرية الوكلاء");
    expect(html).toContain("اشرح لي الخيارات");
    expect(html).toContain("التخصيص لاحقًا");
    const creating = render(ConversationLayout, props(reduce(state, { type: "busy", busy: true })));
    expect(creating).toContain("Almost done");
    expect(creating).toContain("Creating “المنزل”…");
  });
});
