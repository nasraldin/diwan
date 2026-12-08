import { useMemo } from "react";

import { useT } from "../i18n.js";
import type { Route } from "../route.js";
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
    let trail = [{ id: "home", content: t("nav.home") }];

    switch (route.page) {
      case "home":
        home = true;
        current = "home";
        break;
      case "overview":
      case "lifecycle":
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
      case "new-project":
        trail = [
          { id: "workspaces", content: t("nav.workspaces") },
          { id: "new-project", content: t("wizard.title") },
        ];
        break;
      case "system":
      case "workspaces":
      case "machines":
      case "members":
        current = "system";
        trail = [{ id: "system", content: t("nav.system") }];
        break;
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
      ...(current === undefined ? {} : { current }),
      runners,
      runs: runs ?? [],
    };
  }, [route, activeWorkspace?.name, t, runners, runs]);
}
