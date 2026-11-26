import { createElement } from "react";
import { describe, expect, it } from "vitest";

import type { ControlPlaneStatus } from "../../main/api.js";
import { type FlowState, type Step, initialState } from "./flow.js";
import { render, stubActions } from "./test-render.js";

const { StepsLayout, daysSummary, serverStatusLine, stepValue } = await import("./steps-layout.js");

const t = (key: string, values?: Record<string, unknown>) =>
  `${key}${values === undefined ? "" : JSON.stringify(values)}`;
const fresh = (): FlowState => initialState("Asia/Dubai");
const at = (step: Step, change: Partial<FlowState> = {}): FlowState => ({
  ...fresh(),
  step,
  where: "this_mac",
  ...change,
});
const ready = { phase: "ready" } as ControlPlaneStatus;

const page = (state: FlowState, controlPlane: ControlPlaneStatus | null = ready, locale?: "ar") =>
  render(
    StepsLayout,
    {
      state,
      actions: stubActions(),
      toolbar: createElement("div"),
      controlPlane,
      connection: { kind: "this_mac" },
      onSignIn: () => undefined,
    },
    locale,
  );

/** The Prominent footer button's tag. */
const prominent = (html: string) =>
  /<button[^>]*data-variant="prominent"[^>]*>/.exec(html)?.[0] ?? "";

describe("Step by step helpers", () => {
  it("summarises the working days", () => {
    const { about } = fresh();
    expect(daysSummary(t, "en", about)).toBe("firstRun.about.sunThu");
    expect(daysSummary(t, "en", { ...about, days: "custom", customDays: [5, 7, 1] })).toBe(
      "Sun, Mon, Fri",
    );
  });

  it("shows done answers under the Step Items", () => {
    const state = at("workspace", { recoveryCodes: ["A", "B"], touchId: "added" });
    expect(stepValue(t, "en", state, 1)).toBe("firstRun.sidebar.thisMac");
    expect(stepValue(t, "en", state, 2)).toBe('firstRun.sidebar.accountTouchId{"count":2}');
    expect(stepValue(t, "en", { ...state, touchId: "skipped" }, 2)).toBe(
      'firstRun.sidebar.accountPassword{"count":2}',
    );
    expect(stepValue(t, "en", { ...state, recoveryCodes: [] }, 2)).toBeUndefined();
    expect(stepValue(t, "en", state, 3)).toBe(
      'firstRun.sidebar.aboutValue{"days":"firstRun.about.sunThu","hours":"09:00–18:00"}',
    );
  });

  it("gives every server check outcome a Field Status line", () => {
    expect(serverStatusLine({ state: "idle" })).toBeNull();
    expect(serverStatusLine({ state: "checking" })?.state).toBe("Checking");
    expect(serverStatusLine({ state: "taken", url: "x" })?.state).toBe("Taken");
    expect(serverStatusLine({ state: "unreachable", code: "tls_failed" })).toEqual({
      state: "Error",
      key: "firstRun.server.error.tls_failed",
    });
  });
});

describe("Step by step pages", () => {
  it("A2: On this Mac by default, with Back and no promise of a later change (U7)", () => {
    const html = page({ ...fresh(), step: "where" });
    expect(html).toContain("Step 1 of 4");
    expect(html).toContain("About two minutes left");
    expect(html).toContain("Where should Moca Studio run?");
    expect(html).not.toContain("You can change this later.");
    expect(html).not.toContain("ask me");
    expect(html).toContain("Back");
    expect(prominent(html)).not.toContain("disabled");
  });

  it("A2 server: Continue waits for a reachable server; an owner means Sign in instead", () => {
    const server = (status: FlowState["server"]) =>
      page({
        ...fresh(),
        step: "where",
        where: "server",
        serverInput: "https://x",
        server: status,
      });
    expect(prominent(server({ state: "unreachable", code: "not_app_server" }))).toContain(
      "disabled",
    );
    expect(server({ state: "unreachable", code: "not_app_server" })).toContain(
      "Something answers at this address, but it isn’t a Moca Studio server",
    );
    expect(
      prominent(server({ state: "reachable", url: "https://x", setupCodeRequired: true })),
    ).not.toContain("disabled");
    expect(server({ state: "taken", url: "https://x" })).toContain("Sign in instead");
  });

  it("B1: Continue is off until the form is complete, and waits for Moca Studio to start", () => {
    expect(prominent(page(at("owner")))).toContain("disabled");
    const starting = page(at("owner"), { phase: "starting" } as ControlPlaneStatus);
    expect(starting).toContain("Moca Studio is starting…");
    expect(prominent(starting)).toContain('aria-busy="true"');
  });

  it("B1b: Skip and Set up Touch ID; only Skip when Touch ID is unavailable", () => {
    const offer = page(at("touch_id"));
    expect(offer).toContain("Skip for now");
    expect(offer).toContain("Set up Touch ID");
    const unavailable = page(at("touch_id", { touchId: "unavailable" }));
    expect(prominent(unavailable)).toBeTruthy();
    expect(unavailable).not.toContain("Set up Touch ID");
    expect(unavailable).toContain("Skip for now");
  });

  it("B1c: Continue only once the codes are saved; no Back once they were shown", () => {
    const unsaved = page(at("recovery", { recoveryCodes: ["ABCDE-FGHJK"] }));
    expect(prominent(unsaved)).toContain("disabled");
    expect(unsaved).not.toContain("dw-fr-page__back");
    const saved = page(at("recovery", { recoveryCodes: ["ABCDE-FGHJK"], codesSaved: true }));
    expect(prominent(saved)).not.toContain("disabled");
  });

  it("B2: the title greets the owner and the step list marks steps 1–2 done", () => {
    const html = page(at("about", { owner: { ...fresh().owner, preferredName: "Nasr" } }));
    expect(html).toContain("About you, Nasr");
    expect(html).toContain("About a minute left");
    expect(html).toContain("You can change this later.");
    expect(html).not.toContain("Settings");
    expect(html.match(/data-state="done"/g)).toHaveLength(2);
    expect(html).toContain('aria-current="step"');
  });

  it("B3: the presets and Create workspace, no Fine-tune page (U8); Creating while busy", () => {
    const html = page(at("workspace"));
    expect(html).not.toContain("Fine-tune actions");
    expect(html).toContain("Almost done");
    expect(html).toContain("Supervised");
    expect(html).toContain("Autopilot");
    expect(html).toContain("Create workspace");
    expect(html).toContain("Recommended");
    const busy = page(at("workspace", { busy: true }));
    expect(busy).toContain("Creating “Home”…");
    expect(busy).toContain("Almost done");
  });

  it("B3b from the Conversation shows B3 (no page of its own), creating, in both languages", () => {
    const creating = page(at("freedom", { busy: true }));
    expect(creating).toContain("Create your first workspace");
    expect(creating).toContain("Creating “Home”…");
    const ar = page(
      at("freedom", { busy: true, workspace: { ...fresh().workspace, name: "المنزل" } }),
      ready,
      "ar",
    );
    expect(ar).toContain("جارٍ إنشاء");
    const failed = page(at("workspace", { error: "error.workspace_exists" }));
    expect(failed).toContain("You already have a workspace with this name.");
  });
});
