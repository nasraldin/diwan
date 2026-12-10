import { useMemo } from "react";

import { useT } from "../i18n.js";
import { installationPreviewRoutes, lifecyclePreviewLabels, type Route } from "../route.js";
import { desktopWorkflows } from "../workflow-routes.js";
import { useShell } from "./shell-context.js";
import type { AppSectionId } from "./app-shell.js";
import type { ShellChromeState } from "./shell-chrome.js";

/** Default breadcrumb and nav highlight for each signed-in route. */
export function useSignedInShellDefaults(
  route: Route,
  runners: ReturnType<typeof useShell>["runners"],
  runs: ReturnType<typeof useShell>["runs"],
): ShellChromeState {
  const { t } = useT();
  const { activeWorkspace } = useShell();

  return useMemo(() => {
    const workspaceName = activeWorkspace?.name ?? t("workspace.defaultName");
    let current: AppSectionId | undefined;
    let home = false;
    let appLevel = false;
    let workspacePreview = false;
    let trail = [{ id: "home", content: t("nav.home") }];

    switch (route.page) {
      case "home":
        home = true;
        current = "home";
        break;
      case "overview":
      case "lifecycle":
      case "new-project":
        current = "overview";
        trail = [
          { id: "ws", content: workspaceName },
          { id: "overview", content: t("nav.overview") },
        ];
        break;
      case "board":
      case "project":
        current = "board";
        trail = [
          { id: "ws", content: workspaceName },
          { id: "board", content: t("nav.board") },
        ];
        break;
      case "agents":
        current = "agents";
        trail = [{ id: "agents", content: t("nav.agents") }];
        break;
      case "usage":
        current = "usage";
        trail = [{ id: "usage", content: t("nav.usage") }];
        break;
      case "library":
        current = "library";
        trail = [{ id: "library", content: t("nav.library") }];
        break;
      case "design": {
        const labels = {
          workspaces: "nav.workspaces",
          machines: "shell.machines",
          "app-usage": "nav.usage",
          system: "nav.system",
          members: "nav.members",
          "app-settings": "nav.settings",
        } as const;
        const preview = (
          Object.keys(installationPreviewRoutes) as (keyof typeof installationPreviewRoutes)[]
        ).find((id) => installationPreviewRoutes[id] === route.screen);
        appLevel = preview !== undefined || route.screen === "service";
        workspacePreview =
          route.screen !== undefined &&
          [
            "home",
            "palette",
            "assistant",
            "approval",
            "approval-deny",
            "inbox",
            "workspace-setup",
            "workspace-account",
          ].includes(route.screen);
        const previewProject =
          route.screen !== undefined &&
          [
            "board",
            "board-list",
            "task",
            "plan",
            "plan-feature",
            "security",
            "specifications",
            "operations",
            "discussion",
          ].includes(route.screen);
        const previewAgents =
          route.screen !== undefined &&
          (["agents", "automations", "performance", "run", "terminal"].includes(route.screen) ||
            route.screen.startsWith("agent-"));
        current = workspacePreview
          ? "home"
          : previewProject
            ? "board"
            : previewAgents
              ? "agents"
              : route.screen === "service"
                ? "system"
                : preview;
        trail = [
          {
            id: "design",
            content: t(preview === undefined ? "designPreview.title" : labels[preview]),
          },
        ];
        if (route.screen === "home" || route.screen === "palette" || route.screen === "assistant") {
          trail = [
            { id: "home", content: t("nav.home") },
            { id: "ws", content: workspaceName },
            { id: "today", content: t("usage.today") },
          ];
        }
        if (route.screen === "service") {
          trail = [
            { id: "system", content: t("nav.system") },
            { id: "processes", content: t("installation.processes") },
          ];
        }
        if (route.screen === "languages" || route.screen?.startsWith("settings") === true) {
          workspacePreview = true;
          current = "app-settings";
          trail = [
            { id: "ws", content: workspaceName },
            { id: "settings", content: t("nav.settings") },
            ...(route.screen === "languages"
              ? [{ id: "languages", content: t("languagesPreview.page.home") }]
              : []),
          ];
        }
        if (route.screen === "usage") {
          workspacePreview = true;
          current = "usage";
          trail = [
            { id: "ws", content: workspaceName },
            { id: "usage", content: t("nav.usage") },
          ];
        }
        if (route.screen === "system-settings") {
          trail = [
            { id: "settings", content: t("nav.settings") },
            { id: "system", content: t("nav.system") },
          ];
        }
        if (
          route.screen === "project-start" ||
          route.screen === "project-creation" ||
          route.screen === "project-import" ||
          route.screen === "provisioning"
        ) {
          workspacePreview = true;
          current = "home";
          trail = [
            { id: "workspaces", content: t("nav.workspaces") },
            { id: "ws", content: workspaceName },
            { id: "overview", content: t("nav.overview") },
          ];
        }
        if (route.screen === "workspace-setup" || route.screen === "workspace-account") {
          trail = [
            { id: "workspaces", content: t("nav.workspaces") },
            { id: "ws", content: activeWorkspace?.name ?? t("projectFrames.workspaceName") },
            { id: "overview", content: t("dashboardPreview.setup.overview") },
          ];
        }
        const lifecycleLabel =
          route.screen !== undefined && Object.hasOwn(lifecyclePreviewLabels, route.screen)
            ? lifecyclePreviewLabels[route.screen as keyof typeof lifecyclePreviewLabels]
            : undefined;
        if (previewAgents) {
          trail = [
            { id: "ws", content: workspaceName },
            { id: "agents", content: t("nav.agents") },
            ...(lifecycleLabel !== undefined ? [{ id: "screen", content: t(lifecycleLabel) }] : []),
          ];
          workspacePreview = true;
        }
        if (previewProject) {
          trail = [
            { id: "ws", content: workspaceName },
            { id: "project", content: "Ajrly" },
            {
              id: "screen",
              content: t(
                lifecycleLabel ??
                  (route.screen === "board" ||
                  route.screen === "board-list" ||
                  route.screen === "task"
                    ? "nav.board"
                    : "designPreview.plan"),
              ),
            },
          ];
          workspacePreview = true;
        }
        break;
      }
      case "workflow": {
        const [, area, label] = desktopWorkflows[route.screen];
        appLevel =
          area === "system" ||
          area === "workspaces" ||
          area === "machines" ||
          area === "members" ||
          area === "app-usage" ||
          area === "app-settings";
        current = area === "help" ? "home" : area === "settings" ? "app-settings" : area;
        trail = [
          ...(!appLevel ? [{ id: "ws", content: workspaceName }] : []),
          { id: "workflow", content: t(label) },
        ];
        break;
      }
      case "system":
      case "workspaces":
      case "machines":
      case "members":
      case "app-usage":
      case "app-settings": {
        appLevel = true;
        current = route.page;
        const labels = {
          system: "nav.system",
          workspaces: "nav.workspaces",
          machines: "shell.machines",
          members: "nav.members",
          "app-usage": "nav.usage",
          "app-settings": "nav.settings",
        } as const;
        trail = [{ id: route.page, content: t(labels[route.page]) }];
        break;
      }
      case "run":
        trail = [
          { id: "home", content: t("nav.home") },
          { id: "task", content: "" },
          { id: "run", content: t("glossary.run") },
        ];
        break;
      default:
        home = true;
        current = "home";
        break;
    }

    return {
      trail,
      home,
      appLevel,
      previewNavigation: appLevel && route.page === "design",
      workspacePreview,
      ...(current === undefined ? {} : { current }),
      runners,
      runs: runs ?? [],
    };
  }, [route, activeWorkspace?.name, t, runners, runs]);
}
