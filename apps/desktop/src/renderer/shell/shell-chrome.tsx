import type { Run, Runner } from "@diwan/contracts";
import type { BreadcrumbItem } from "@diwan/ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type { AppSectionId } from "./app-shell.js";

export interface ShellChromeState {
  trail?: readonly BreadcrumbItem[];
  home?: boolean;
  appLevel?: boolean;
  previewNavigation?: boolean;
  workspacePreview?: boolean;
  current?: AppSectionId;
  runners?: readonly Runner[];
  runs?: readonly Run[];
}

interface ShellChromeContextValue {
  chrome: ShellChromeState;
  setChrome: (patch: ShellChromeState) => void;
}

const ShellChromeContext = createContext<ShellChromeContextValue | null>(null);

/** Supplies breadcrumb and nav chrome for a single persistent {@link AppShell}. */
export function ShellChromeProvider({
  defaults,
  children,
}: Readonly<{ defaults: ShellChromeState; children: ReactNode }>): React.JSX.Element {
  const [override, setOverride] = useState<ShellChromeState>({});
  const defaultsKey = JSON.stringify(defaults);

  useEffect(() => {
    setOverride({});
  }, [defaultsKey]);

  const setChrome = useCallback((patch: ShellChromeState) => {
    setOverride((prev) => ({ ...prev, ...patch }));
  }, []);

  const chrome = useMemo(() => ({ ...defaults, ...override }), [defaults, override]);

  const value = useMemo(() => ({ chrome, setChrome }), [chrome, setChrome]);

  return <ShellChromeContext.Provider value={value}>{children}</ShellChromeContext.Provider>;
}

export function useShellChromeContext(): ShellChromeContextValue | null {
  return useContext(ShellChromeContext);
}

/**
 * Lets a page update breadcrumb / highlight state while the shell stays mounted
 * (for example Run when the task key finishes loading).
 */
export function useRegisterShellChrome(chrome: ShellChromeState): void {
  const ctx = useContext(ShellChromeContext);
  const setChrome = ctx?.setChrome;
  const patchKey = JSON.stringify(chrome);

  useEffect(() => {
    if (setChrome === undefined) return;
    setChrome(chrome);
    // Depend on the stable `setChrome` callback (not `ctx`, which changes whenever
    // `defaults` or `override` updates) so an exiting page never re-applies its
    // stale chrome over the incoming route.
  }, [setChrome, patchKey]);
}
