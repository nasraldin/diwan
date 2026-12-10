import type { Translator } from "../i18n.js";
import { installationPreviewRoutes, lifecyclePreviewLabels, type Route } from "../route.js";
import { type DesktopWorkflowArea, desktopWorkflows } from "../workflow-routes.js";
import type { AppSectionId } from "./app-shell.js";
import type { ShellChromeState } from "./shell-chrome.js";

type Translate = Translator["t"];
type RouteChrome = Omit<ShellChromeState, "runners" | "runs" | "trail"> &
  Required<Pick<ShellChromeState, "trail">>;
type RouteSection = Pick<RouteChrome, "current" | "trail">;

const installationLabels = {
  workspaces: "nav.workspaces",
  machines: "shell.machines",
  "app-usage": "nav.usage",
  system: "nav.system",
  members: "nav.members",
  "app-settings": "nav.settings",
} as const;

type InstallationPage = keyof typeof installationLabels;

function isInstallationPage(page: string): page is InstallationPage {
  return Object.hasOwn(installationLabels, page);
}

const installationPreviews = new Map<string, InstallationPage>(
  (Object.keys(installationPreviewRoutes) as InstallationPage[]).map((page) => [
    installationPreviewRoutes[page],
    page,
  ]),
);

const projectPreviews = new Set([
  "board",
  "board-list",
  "task",
  "plan",
  "plan-feature",
  "security",
  "specifications",
  "operations",
  "discussion",
]);
const boardPreviews = new Set(["board", "board-list", "task"]);
const agentPreviews = new Set(["agents", "automations", "performance", "run", "terminal"]);
const homePreviews = new Set(["home", "palette", "assistant"]);
const attentionPreviews = new Set(["approval", "approval-deny", "inbox"]);
const setupPreviews = new Set(["workspace-setup", "workspace-account"]);
const projectSetupPreviews = new Set([
  "project-start",
  "project-creation",
  "project-import",
  "provisioning",
]);

function lifecycleLabel(screen: string): string | undefined {
  if (!Object.hasOwn(lifecyclePreviewLabels, screen)) return undefined;
  return lifecyclePreviewLabels[screen as keyof typeof lifecyclePreviewLabels];
}

function workspaceDesignRoute(
  screen: string,
  t: Translate,
  workspaceName: string,
  activeName: string | undefined,
): RouteSection | undefined {
  const ws = { id: "ws", content: workspaceName };
  const label = lifecycleLabel(screen);

  if (homePreviews.has(screen)) {
    return {
      current: "home",
      trail: [
        { id: "home", content: t("nav.home") },
        ws,
        { id: "today", content: t("usage.today") },
      ],
    };
  }
  if (attentionPreviews.has(screen)) {
    return { current: "home", trail: [{ id: "design", content: t("designPreview.title") }] };
  }
  if (setupPreviews.has(screen)) {
    return {
      current: "home",
      trail: [
        { id: "workspaces", content: t("nav.workspaces") },
        { id: "ws", content: activeName ?? t("projectFrames.workspaceName") },
        { id: "overview", content: t("dashboardPreview.setup.overview") },
      ],
    };
  }
  if (projectSetupPreviews.has(screen)) {
    return {
      current: "home",
      trail: [
        { id: "workspaces", content: t("nav.workspaces") },
        ws,
        { id: "overview", content: t("nav.overview") },
      ],
    };
  }
  if (projectPreviews.has(screen)) {
    const screenLabel = label ?? (boardPreviews.has(screen) ? "nav.board" : "designPreview.plan");
    return {
      current: "board",
      trail: [ws, { id: "project", content: "Ajrly" }, { id: "screen", content: t(screenLabel) }],
    };
  }
  if (agentPreviews.has(screen) || screen.startsWith("agent-")) {
    return {
      current: "agents",
      trail: [
        ws,
        { id: "agents", content: t("nav.agents") },
        ...(label === undefined ? [] : [{ id: "screen", content: t(label) }]),
      ],
    };
  }
  if (screen === "languages" || screen.startsWith("settings")) {
    return {
      current: "app-settings",
      trail: [
        ws,
        { id: "settings", content: t("nav.settings") },
        ...(screen === "languages"
          ? [{ id: "languages", content: t("languagesPreview.page.home") }]
          : []),
      ],
    };
  }
  if (screen === "usage") {
    return { current: "usage", trail: [ws, { id: "usage", content: t("nav.usage") }] };
  }
  return undefined;
}

function installationDesignRoute(screen: string, t: Translate): RouteSection | undefined {
  if (screen === "service") {
    return {
      current: "system",
      trail: [
        { id: "system", content: t("nav.system") },
        { id: "processes", content: t("installation.processes") },
      ],
    };
  }
  if (screen === "system-settings") {
    return {
      current: "app-settings",
      trail: [
        { id: "settings", content: t("nav.settings") },
        { id: "system", content: t("nav.system") },
      ],
    };
  }
  const section = installationPreviews.get(screen);
  if (section === undefined) return undefined;
  return { current: section, trail: [{ id: "design", content: t(installationLabels[section]) }] };
}

const defaultFlags = {
  home: false,
  appLevel: false,
  previewNavigation: false,
  workspacePreview: false,
};

function designChrome(
  screen: string,
  t: Translate,
  workspaceName: string,
  activeName: string | undefined,
): RouteChrome {
  const installation = installationDesignRoute(screen, t);
  if (installation !== undefined) {
    return { ...defaultFlags, ...installation, appLevel: true, previewNavigation: true };
  }
  const workspace = workspaceDesignRoute(screen, t, workspaceName, activeName);
  if (workspace !== undefined) {
    return { ...defaultFlags, ...workspace, workspacePreview: true };
  }
  return { ...defaultFlags, trail: [{ id: "design", content: t("designPreview.title") }] };
}

function workflowSection(area: DesktopWorkflowArea): AppSectionId {
  if (area === "help") return "home";
  if (area === "settings") return "app-settings";
  return area;
}

function liveChrome(
  page: Exclude<Route["page"], "design" | "workflow">,
  t: Translate,
  workspaceName: string,
): RouteChrome {
  if (isInstallationPage(page)) {
    return {
      ...defaultFlags,
      current: page,
      appLevel: true,
      trail: [{ id: page, content: t(installationLabels[page]) }],
    };
  }
  const ws = { id: "ws", content: workspaceName };
  switch (page) {
    case "overview":
    case "lifecycle":
    case "new-project":
      return {
        ...defaultFlags,
        current: "overview",
        trail: [ws, { id: "overview", content: t("nav.overview") }],
      };
    case "board":
    case "project":
      return {
        ...defaultFlags,
        current: "board",
        trail: [ws, { id: "board", content: t("nav.board") }],
      };
    case "agents":
    case "usage":
    case "library":
      return { ...defaultFlags, current: page, trail: [{ id: page, content: t(`nav.${page}`) }] };
    case "run":
      return {
        ...defaultFlags,
        trail: [
          { id: "home", content: t("nav.home") },
          { id: "task", content: "" },
          { id: "run", content: t("glossary.run") },
        ],
      };
    case "home":
      return {
        ...defaultFlags,
        current: "home",
        home: true,
        trail: [{ id: "home", content: t("nav.home") }],
      };
  }
}

/** Breadcrumbs and sidebar selection for a signed-in desktop route. */
export function signedInRouteChrome(route: Route, t: Translate, activeName?: string): RouteChrome {
  const workspaceName = activeName ?? t("workspace.defaultName");
  if (route.page === "design") {
    return designChrome(route.screen ?? "", t, workspaceName, activeName);
  }
  if (route.page === "workflow") {
    const [, area, label] = desktopWorkflows[route.screen];
    const appLevel = isInstallationPage(area);
    return {
      ...defaultFlags,
      current: workflowSection(area),
      appLevel,
      trail: [
        ...(!appLevel ? [{ id: "ws", content: workspaceName }] : []),
        { id: "workflow", content: t(label) },
      ],
    };
  }
  return liveChrome(route.page, t, workspaceName);
}
