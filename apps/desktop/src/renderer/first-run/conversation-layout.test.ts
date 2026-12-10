import { createElement } from "react";
import { describe, expect, it } from "vitest";

import type { ControlPlaneStatus } from "../../main/api.js";
import { type Action, type FlowState, initialState, reduce } from "./flow.js";
import { render, stubActions } from "./test-render.js";

const { ConversationLayout } = await import("./conversation-layout.js");

const props = (state: FlowState, controlPlane: ControlPlaneStatus | null = null) => ({
  state,
  actions: stubActions(),
  toolbar: createElement("div"),
  controlPlane,
  connection: { kind: "none" as const },
  onSignIn: () => undefined,
});
const run = (...actions: Action[]): FlowState => actions.reduce(reduce, initialState("Asia/Dubai"));
const status = (phase: ControlPlaneStatus["phase"]): ControlPlaneStatus => ({
  phase,
  components: [],
  serverUrl: null,
  setupCodeAvailable: false,
  error:
    phase === "failed"
      ? {
          code: "port_unavailable",
          component: null,
          messageKey: "controlPlane.error.port_unavailable",
        }
      : null,
});

describe("Conversation layout (S12)", () => {
  it("A2 asks inline with the choice cards and no panel (47:2234)", () => {
    const html = render(ConversationLayout, props(run({ type: "start" })));
    expect(html).toContain(">So far<");
    expect(html).toContain("First question: where should I run?");
    expect(html).toContain("On this Mac");
    expect(html).toContain("Recommended");
    expect(html).toContain("Waiting for your answer…");
    // Nothing promises an assistant that answers free questions (docs/17 L1, P2); basic mode
    // needs no AI, so the hint can say it works offline.
    expect(html).toContain("Type or pick an answer…");
    expect(html).toContain("↵ to send · 1–9 to pick an answer · works offline in basic mode</p>");
    expect(html).not.toMatch(/ask me/u);
    expect(html).toMatch(/Today \d\d:\d\d/u);
    expect(html).not.toContain("Opened by the assistant");
  });

  it("A2 server unreachable offers Check again (↵) and this Mac (2)", () => {
    const html = render(
      ConversationLayout,
      props(
        run(
          { type: "start" },
          { type: "choose_where", where: "server" },
          { type: "server_input", value: "https://diwan.tailnet.example" },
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
        status("ready"),
      ),
    );
    expect(html).toContain("Nice to meet you, Nasr Aldin. ✓");
    expect(html).toContain("Opened by the assistant");
    expect(html).toContain("Create your owner account");
    expect(html).toContain('<bdi class="dw-so-far-item__value">Nasr Aldin</bdi>');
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

  describe("background service progress in the sidebar (non-blocking B1)", () => {
    const named = run(
      { type: "start" },
      { type: "choose_where", where: "this_mac" },
      { type: "go", step: "owner" },
      { type: "give_name", fullName: "Nasr Aldin" },
    );
    it("shows live stage progress in the sidebar without blocking Continue", () => {
      const html = render(
        ConversationLayout,
        props(named, {
          ...status("starting"),
          progress: { stage: "installing", percent: 38 },
        }),
      );
      expect(html).toContain("Starting on this Mac");
      expect(html).toContain("38%");
      expect(html).toContain("Downloading and setting up the local database…");
      expect(html).not.toContain("Diwan is starting…");
    });

    it("shows why it failed with Try again in both the sidebar and form", () => {
      const html = render(ConversationLayout, props(named, status("failed")));
      expect(html).toContain("Could not start on this Mac");
      expect(html).toContain("Diwan can’t find a free port on this Mac.");
      expect(html).toContain("Try again");
    });

    it("shows Ready on this Mac once running", () => {
      const html = render(ConversationLayout, props(named, status("ready")));
      expect(html).toContain("Ready on this Mac");
      expect(html).toContain("Active in the background. You’re all set.");
    });

    it("offers Back in Conversation panel after entering user info", () => {
      const deferredAbout = {
        ...named,
        step: "about" as const,
        furthestStep: "about" as const,
        ownerDeferred: true,
      };
      const html = render(ConversationLayout, props(deferredAbout, status("starting")));
      expect(html).toContain(">Back<");
      expect(html).toContain("dw-fr-hear__card");
      expect(html).toContain('data-tone="amber"');
    });
  });
});
