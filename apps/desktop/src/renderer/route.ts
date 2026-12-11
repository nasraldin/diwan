import { useEffect, useState } from "react";

import {
  type DesktopWorkflowId,
  desktopWorkflowAt,
  desktopWorkflows,
  isDesktopWorkflowId,
} from "./workflow-routes.js";

export type Route =
  | { page: "home" }
  | { page: "overview" }
  | { page: "board"; workspaceId?: string; tab?: "board" | "list" | "dependencies" }
  | { page: "agents" }
  | { page: "usage" }
  | { page: "library" }
  | { page: "new-project" }
  | { page: "project"; projectId: string; section?: string }
  | { page: "run"; runId: string }
  | { page: "workspaces" }
  | { page: "system" }
  | { page: "members" }
  | { page: "machines" }
  | { page: "app-usage" }
  | { page: "app-settings" }
  | { page: "design"; screen?: string }
  | { page: "workflow"; screen: DesktopWorkflowId; section?: string }
  | { page: "lifecycle"; projectId?: string };

/** Design preview routes for app-wide navigation. */
export const installationPreviewRoutes = {
  workspaces: "app-level",
  machines: "app-level-machines",
  "app-usage": "app-level-usage",
  system: "system-controls",
  members: "members",
  "app-settings": "system-settings",
} as const;

export const lifecyclePreviewLabels = {
  security: "lifecycle.security.title",
  specifications: "lifecycle.spec.title",
  operations: "lifecycle.ops.title",
  automations: "lifecycle.automations.title",
  performance: "lifecycle.performance.title",
  discussion: "lifecycle.discussion.title",
} as const;

const RUN = /^#\/runs\/([0-9a-f-]{36})$/;
const PROJECT = /^#\/projects\/([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?$/;

const fixedRouteHashes = {
  home: "#/",
  overview: "#/overview",
  board: "#/board",
  agents: "#/agents",
  usage: "#/usage",
  library: "#/library",
  "new-project": "#/projects/new",
  workspaces: "#/workspaces",
  system: "#/system",
  members: "#/members",
  machines: "#/machines",
  "app-usage": "#/app/usage",
  "app-settings": "#/app/settings",
  lifecycle: "#/lifecycle",
} as const;

type FixedPage = keyof typeof fixedRouteHashes;

const fixedPages = new Map<string, FixedPage>(
  (Object.keys(fixedRouteHashes) as FixedPage[]).map((page) => [fixedRouteHashes[page], page]),
);

export function parseRoute(hash: string): Route {
  const [path = "", query] = hash.slice(1).split("?", 2);
  const workflow = desktopWorkflowAt(path);
  if (workflow !== undefined) {
    const section = new URLSearchParams(query).get("section");
    return section !== null && /^[a-z-]{1,32}$/.test(section)
      ? { page: "workflow", screen: workflow, section }
      : { page: "workflow", screen: workflow };
  }
  const page = fixedPages.get(hash);
  if (page !== undefined) return { page };
  if (hash === "#/design") return { page: "design" };
  const design = /^#\/design\/([a-z-]+)$/.exec(hash)?.[1];
  if (design !== undefined) return { page: "design", screen: design };

  const projectMatch = PROJECT.exec(hash);
  if (projectMatch?.[1] !== undefined) {
    return projectMatch[2] !== undefined
      ? { page: "project", projectId: projectMatch[1], section: projectMatch[2] }
      : { page: "project", projectId: projectMatch[1] };
  }

  const run = RUN.exec(hash);
  if (run?.[1] !== undefined) return { page: "run", runId: run[1] };
  return { page: "home" };
}

export function routeToHash(route: Route): string {
  switch (route.page) {
    case "project":
      return route.section !== undefined
        ? `#/projects/${route.projectId}/${route.section}`
        : `#/projects/${route.projectId}`;
    case "run":
      return `#/runs/${route.runId}`;
    case "design":
      return route.screen === undefined ? "#/design" : `#/design/${route.screen}`;
    case "workflow": {
      const query =
        route.section !== undefined
          ? `?${new URLSearchParams({ section: route.section }).toString()}`
          : "";
      return `#${desktopWorkflows[route.screen][0]}${query}`;
    }
    case "home":
    case "overview":
    case "board":
    case "agents":
    case "usage":
    case "library":
    case "new-project":
    case "workspaces":
    case "system":
    case "members":
    case "machines":
    case "app-usage":
    case "app-settings":
    case "lifecycle":
      return fixedRouteHashes[route.page];
  }
}

export function navigate(route: Route): void {
  window.location.hash = routeToHash(route);
}

/** Follow a link within a workflow without sending the user back to the design gallery. */
export function workflowDestination(screen: string): Route {
  return parseRoute(window.location.hash).page !== "design" && isDesktopWorkflowId(screen)
    ? { page: "workflow", screen }
    : { page: "design", screen };
}

export function navigateWithinWorkflow(screen: string): void {
  navigate(workflowDestination(screen));
}

/** The page's route lives in the hash, so the page URL (and the bridge's trust) never changes. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
    };
    window.addEventListener("hashchange", onChange);
    return () => {
      window.removeEventListener("hashchange", onChange);
    };
  }, []);
  return route;
}
