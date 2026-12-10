import { useMemo } from "react";

import { useT } from "../i18n.js";
import type { Route } from "../route.js";
import { signedInRouteChrome } from "./route-chrome.js";
import type { ShellChromeState } from "./shell-chrome.js";
import { useShell } from "./shell-context.js";

export function useSignedInShellDefaults(
  route: Route,
  runners: ReturnType<typeof useShell>["runners"],
  runs: ReturnType<typeof useShell>["runs"],
): ShellChromeState {
  const { t } = useT();
  const { activeWorkspace } = useShell();
  const workspaceName = activeWorkspace?.name;

  return useMemo(
    () => ({ ...signedInRouteChrome(route, t, workspaceName), runners, runs: runs ?? [] }),
    [route, t, workspaceName, runners, runs],
  );
}
