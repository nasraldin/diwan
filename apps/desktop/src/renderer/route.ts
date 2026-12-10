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

export function parseRoute(hash: string): Route {
  const [path = "", query] = hash.slice(1).split("?", 2);
  const workflow = desktopWorkflowAt(path);
  if (workflow !== undefined) {
    const section = new URLSearchParams(query).get("section");
    return section !== null && /^[a-z-]{1,32}$/.test(section)
      ? { page: "workflow", screen: workflow, section }
      : { page: "workflow", screen: workflow };
  }
  if (hash === "#/overview") return { page: "overview" };
  if (hash === "#/board") return { page: "board" };
  if (hash === "#/agents") return { page: "agents" };
  if (hash === "#/usage") return { page: "usage" };
  if (hash === "#/library") return { page: "library" };
  if (hash === "#/projects/new") return { page: "new-project" };
  if (hash === "#/workspaces") return { page: "workspaces" };
  if (hash === "#/system") return { page: "system" };
  if (hash === "#/members") return { page: "members" };
  if (hash === "#/machines") return { page: "machines" };
  if (hash === "#/app/usage") return { page: "app-usage" };
  if (hash === "#/app/settings") return { page: "app-settings" };
  if (hash === "#/design") return { page: "design" };
  const design = /^#\/design\/([a-z-]+)$/.exec(hash)?.[1];
  if (design !== undefined) return { page: "design", screen: design };
  if (hash === "#/lifecycle") return { page: "lifecycle" };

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
    case "home":
      return "#/";
    case "overview":
      return "#/overview";
    case "board":
      return "#/board";
    case "agents":
      return "#/agents";
    case "usage":
      return "#/usage";
    case "library":
      return "#/library";
    case "new-project":
      return "#/projects/new";
    case "project":
      return route.section !== undefined
        ? `#/projects/${route.projectId}/${route.section}`
        : `#/projects/${route.projectId}`;
    case "run":
      return `#/runs/${route.runId}`;
    case "workspaces":
      return "#/workspaces";
    case "system":
      return "#/system";
    case "members":
      return "#/members";
    case "machines":
      return "#/machines";
    case "app-usage":
      return "#/app/usage";
    case "app-settings":
      return "#/app/settings";
    case "design":
      return route.screen === undefined ? "#/design" : `#/design/${route.screen}`;
    case "workflow": {
      const query =
        route.section !== undefined
          ? `?${new URLSearchParams({ section: route.section }).toString()}`
          : "";
      return `#${desktopWorkflows[route.screen][0]}${query}`;
    }
    case "lifecycle":
      return "#/lifecycle";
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
