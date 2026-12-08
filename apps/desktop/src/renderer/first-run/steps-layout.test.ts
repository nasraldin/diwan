import { createElement } from "react";
import { describe, expect, it } from "vitest";

import type { ControlPlaneStatus } from "../../main/api.js";
import { type FlowState, type Step, initialState, reduce } from "./flow.js";
import { render, stubActions } from "./test-render.js";

const { StepsLayout, serverStatusLine } = await import("./steps-layout.js");
const { QuickSkipView } = await import("./chrome.js");
const { backTarget, canJumpToStep } = await import("./use-first-run.js");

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
    expect(html).toContain("Where should the app run?");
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
      "Something answers at this address, but it isn’t a Diwan server",
    );
    expect(
      prominent(server({ state: "reachable", url: "https://x", setupCodeRequired: true })),
    ).not.toContain("disabled");
    expect(server({ state: "taken", url: "https://x" })).toContain("Sign in instead");
  });

  it("B1: Continue is off until the form is complete, and sidebar shows background progress", () => {
    expect(prominent(page(at("owner")))).toContain("disabled");
    const starting = page(at("owner"), {
      phase: "starting",
      progress: { stage: "starting", percent: 68 },
    } as ControlPlaneStatus);
    expect(starting).toContain("Starting on this Mac");
    expect(starting).toContain("Starting the database and local service in the background…");
    expect(prominent(starting)).not.toContain('aria-busy="true"');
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

  it("B3: the presets, Fine-tune actions and Create workspace; Creating while busy", () => {
    const html = page(at("workspace"));
    expect(html).toContain("Fine-tune actions");
    expect(html).toContain("Almost done");
    expect(html).toContain("Supervised");
    expect(html).toContain("Autopilot");
    expect(html).toContain("Create workspace");
    expect(html).toContain("Recommended");
    const busy = page(at("workspace", { busy: true }));
    expect(busy).toContain("Creating “Home”…");
    expect(busy).toContain("Almost done");
  });

  it("B3b: the Fine-tune page (53:23484) with Building, Shipping and Protected; creating", () => {
    const html = page(at("freedom"));
    expect(html).toContain("Step 4 of 4 · Workspace “Home”");
    expect(html).toContain("How much freedom do agents get?");
    expect(html).toContain("Building");
    expect(html).toContain("Shipping");
    expect(html).toContain("Reset to Balanced");
    expect(html).toContain("Protected · Locked in every preset");
    expect(html).not.toContain("Only you can unlock them.");
    expect(html).toContain("Create “Home”");
    expect(html).toContain(">Back<");
    expect(html.indexOf("Run tests and CI")).toBeLessThan(html.indexOf("Open change requests"));
    const creating = page(at("freedom", { busy: true }));
    expect(creating).toContain("Creating “Home”…");
    const ar = page(
      at("freedom", { busy: true, workspace: { ...fresh().workspace, name: "المنزل" } }),
      ready,
      "ar",
    );
    expect(ar).toContain("التطوير");
    expect(ar).toContain("جارٍ إنشاء");
    const failed = page(at("workspace", { error: "error.workspace_exists" }));
    expect(failed).toContain("You already have a workspace with this name.");
  });

  it("allows going back from B2 to B1 when owner creation is deferred and supports QuickSkipView", () => {
    const deferredAbout = at("about", { ownerDeferred: true });
    expect(backTarget(deferredAbout)).toBe("owner");
    expect(canJumpToStep(deferredAbout, "owner")).toBe(true);
    expect(canJumpToStep(deferredAbout, "where")).toBe(true);
    expect(page(deferredAbout)).toContain(">Back<");

    const committedAbout = at("about", { ownerDeferred: false, recoveryCodes: [] });
    expect(backTarget(committedAbout)).toBeUndefined();
    expect(canJumpToStep(committedAbout, "owner")).toBe(false);

    const skipHtml = render(QuickSkipView, {
      toolbar: createElement("div"),
      initialName: "Nasr",
      busy: false,
      error: null,
      controlPlane: null,
      onSubmit: () => undefined,
      onBack: () => undefined,
      onRetryControlPlane: () => undefined,
    });
    expect(skipHtml).toContain("Just your name");
    expect(skipHtml).toContain("What should Diwan call you?");
    expect(skipHtml).toContain('value="Nasr"');
    expect(skipHtml).toContain("Start Diwan");
    expect(skipHtml).toContain("Customise setup");
    expect(skipHtml).not.toContain("Back to full setup");
    expect(prominent(skipHtml)).not.toContain("disabled");

    const starting = render(QuickSkipView, {
      toolbar: createElement("div"),
      initialName: "Nasr",
      busy: false,
      error: null,
      controlPlane: {
        phase: "starting",
        components: [],
        serverUrl: null,
        setupCodeAvailable: false,
        error: null,
        progress: { stage: "installing", percent: 38 },
      },
      onSubmit: () => undefined,
      onBack: () => undefined,
      onRetryControlPlane: () => undefined,
    });
    expect(starting).toContain("Starting on this Mac");
    expect(starting).toContain("38%");
    expect(prominent(starting)).toContain("disabled");

    // Ready alone is not enough: a name is still required before Start Diwan.
    const readyNeedsName = render(QuickSkipView, {
      toolbar: createElement("div"),
      initialName: "",
      busy: false,
      error: null,
      controlPlane: ready,
      onSubmit: () => undefined,
      onBack: () => undefined,
      onRetryControlPlane: () => undefined,
    });
    expect(readyNeedsName).toContain("Ready on this Mac");
    expect(readyNeedsName).toContain("Enter your name to open Diwan.");
    expect(prominent(readyNeedsName)).toContain("disabled");

    // Leaving Skip keeps the typed name so Customise setup / return to Skip restore it.
    const kept = [
      { type: "owner_field" as const, field: "fullName" as const, value: "Nasr Aldin" },
      { type: "owner_field" as const, field: "preferredName" as const, value: "Nasr Aldin" },
    ].reduce(reduce, fresh());
    expect(kept.owner.fullName).toBe("Nasr Aldin");
    expect(kept.owner.preferredName).toBe("Nasr Aldin");
    expect(kept.nameGiven).toBe(true);
  });
});
