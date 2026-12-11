import { catalogs } from "@diwan/i18n";
import { describe, expect, it } from "vitest";

import { parseRoute } from "../route.js";
import { signedInRouteChrome } from "./route-chrome.js";

const workspace = "Release engineering";
const translate = (key: string) => catalogs.en[key as keyof typeof catalogs.en];

function chrome(hash: string, workspaceName: string | undefined = workspace) {
  return signedInRouteChrome(parseRoute(hash), translate, workspaceName);
}

describe("signed-in desktop route chrome", () => {
  it("keeps the correct workspace trail and highlights when following project and run links", () => {
    expect(chrome("#/projects/release-check/operations")).toMatchObject({
      current: "board",
      trail: [
        { id: "ws", content: workspace },
        { id: "board", content: translate("nav.board") },
      ],
    });
    expect(chrome("#/lifecycle")).toMatchObject({
      current: "overview",
      trail: [
        { id: "ws", content: workspace },
        { id: "overview", content: translate("nav.overview") },
      ],
    });
    const run = chrome("#/runs/01900000-0000-7000-8000-000000000001");
    expect(run.current).toBeUndefined();
    expect(run.trail.at(-1)).toEqual({ id: "run", content: translate("glossary.run") });
    expect(chrome("#/no-longer-exists")).toMatchObject({ current: "home", home: true });
  });

  it("retains installation navigation without switching live routes to the preview", () => {
    expect(chrome("#/system")).toMatchObject({
      current: "system",
      appLevel: true,
      previewNavigation: false,
      trail: [{ id: "system", content: translate("nav.system") }],
    });
    expect(chrome("#/system/controls?section=resources")).toMatchObject({
      current: "system",
      appLevel: true,
      previewNavigation: false,
    });
    expect(chrome("#/design/service")).toMatchObject({
      current: "system",
      appLevel: true,
      previewNavigation: true,
      trail: [
        { id: "system", content: translate("nav.system") },
        { id: "processes", content: translate("installation.processes") },
      ],
    });
  });

  it("keeps section-specific trails in the design gallery", () => {
    expect(chrome("#/design/languages")).toMatchObject({
      current: "app-settings",
      workspacePreview: true,
      trail: [
        { id: "ws", content: workspace },
        { id: "settings", content: translate("nav.settings") },
        { id: "languages", content: translate("languagesPreview.page.home") },
      ],
    });
    expect(chrome("#/design/operations")).toMatchObject({
      current: "board",
      workspacePreview: true,
      trail: [
        { id: "ws", content: workspace },
        { id: "project", content: "Ajrly" },
        { id: "screen", content: translate("lifecycle.ops.title") },
      ],
    });
    expect(chrome("#/design/run")).toMatchObject({ current: "agents", workspacePreview: true });
    expect(chrome("#/design")).toMatchObject({
      appLevel: false,
      workspacePreview: false,
      trail: [{ id: "design", content: translate("designPreview.title") }],
    });
  });

  it("keeps workspace settings and help workflows in workspace navigation", () => {
    expect(chrome("#/settings/details")).toMatchObject({
      current: "app-settings",
      appLevel: false,
      trail: [
        { id: "ws", content: workspace },
        { id: "workflow", content: translate("nav.settings") },
      ],
    });
    expect(chrome("#/help/cover")).toMatchObject({
      current: "home",
      appLevel: false,
      trail: [
        { id: "ws", content: workspace },
        { id: "workflow", content: translate("referencePreview.cover") },
      ],
    });
  });

  it("distinguishes installation settings from machine management inside the gallery", () => {
    expect(chrome("#/design/system-settings")).toMatchObject({
      current: "app-settings",
      trail: [
        { id: "settings", content: translate("nav.settings") },
        { id: "system", content: translate("nav.system") },
      ],
    });
    expect(chrome("#/design/app-level-machines")).toMatchObject({
      current: "machines",
      previewNavigation: true,
      trail: [{ id: "design", content: translate("shell.machines") }],
    });
    expect(chrome("#/design/workspace-account")).toMatchObject({
      current: "home",
      appLevel: false,
      trail: [
        { id: "workspaces", content: translate("nav.workspaces") },
        { id: "ws", content: workspace },
        { id: "overview", content: translate("dashboardPreview.setup.overview") },
      ],
    });
  });

  it.each([
    ["#/agents", "agents", "nav.agents"],
    ["#/usage", "usage", "nav.usage"],
    ["#/library", "library", "nav.library"],
    ["#/workspaces", "workspaces", "nav.workspaces"],
    ["#/members", "members", "nav.members"],
    ["#/machines", "machines", "shell.machines"],
    ["#/app/usage", "app-usage", "nav.usage"],
    ["#/app/settings", "app-settings", "nav.settings"],
  ])("gives sidebar destination %s one matching breadcrumb", (hash, current, label) => {
    expect(chrome(hash)).toMatchObject({
      current,
      trail: [{ id: current, content: translate(label) }],
    });
  });

  it("retains the navigation context when opening gallery examples", () => {
    expect(chrome("#/design/assistant")).toMatchObject({
      current: "home",
      trail: [
        { id: "home", content: translate("nav.home") },
        { id: "ws", content: workspace },
        { id: "today", content: translate("usage.today") },
      ],
    });
    expect(chrome("#/design/inbox")).toMatchObject({
      current: "home",
      trail: [{ id: "design", content: translate("designPreview.title") }],
    });
    expect(chrome("#/design/project-import")).toMatchObject({
      current: "home",
      trail: [
        { id: "workspaces", content: translate("nav.workspaces") },
        { id: "ws", content: workspace },
        { id: "overview", content: translate("nav.overview") },
      ],
    });
    expect(chrome("#/design/usage")).toMatchObject({
      current: "usage",
      trail: [
        { id: "ws", content: workspace },
        { id: "usage", content: translate("nav.usage") },
      ],
    });
  });

  it("uses the translated name until a workspace is loaded", () => {
    const route = parseRoute("#/overview");
    expect(signedInRouteChrome(route, translate).trail[0]).toEqual({
      id: "ws",
      content: translate("workspace.defaultName"),
    });
  });
});
