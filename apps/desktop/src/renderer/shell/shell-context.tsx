import type { Owner, ProviderAccount, Run, Runner, Workspace } from "@diwan/contracts";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { api } from "../api.js";
import { useServerEvents } from "../api.js";
import { navigate } from "../route.js";
import { isLive } from "../present.js";

export type SidePanelTab = "inbox" | "assistant";
export type SideWorkspaceDock = "side" | "bottom" | "full";

export interface SideWorkspaceTabData {
  readonly id: string;
  readonly kind: "new" | "terminal" | "files" | "browser";
  readonly label: string;
  readonly runId?: string;
}

interface ShellContextValue {
  ownerName: string;
  owner: Owner | null;
  runs: Run[] | null;
  recentRuns: Run[];
  runners: Runner[];
  accounts: ProviderAccount[];
  /** Machines and accounts have both come back once, so the setup checklist can be worked out. */
  inventoryLoaded: boolean;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  setActiveWorkspaceId: (id: string) => void;
  failed: boolean;
  refresh: () => void;
  // Global overlays & controls
  sidePanel: SidePanelTab | null;
  setSidePanel: (panel: SidePanelTab | null) => void;
  sidePanelExpanded: boolean;
  setSidePanelExpanded: (expanded: boolean) => void;
  sideWorkspaceOpen: boolean;
  setSideWorkspaceOpen: (open: boolean) => void;
  sideWorkspaceDock: SideWorkspaceDock;
  setSideWorkspaceDock: (dock: SideWorkspaceDock) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  startRunOpen: boolean;
  setStartRunOpen: (open: boolean) => void;
  pauseConfirmOpen: boolean;
  setPauseConfirmOpen: (open: boolean) => void;
  toast: string | null;
  showToast: (message: string) => void;
  // Derived real status
  liveRunCount: number;
  pausedRunCount: number;
  needsYouRuns: Run[];
  onlineRunnerCount: number;
  globalPaused: boolean;
  pauseBusy: boolean;
  pauseAllLiveRuns: () => Promise<void>;
  resumeAllPausedRuns: () => Promise<void>;
}

const ShellContext = createContext<ShellContextValue | null>(null);

const byStart = (a: Run, b: Run): number => {
  const left = a.startedAt ?? "";
  const right = b.startedAt ?? "";
  if (left < right) return -1;
  return left > right ? 1 : 0;
};

export function ShellProvider({
  ownerName,
  children,
}: Readonly<{
  ownerName: string;
  children: ReactNode;
}>): React.JSX.Element {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [recentRuns, setRecentRuns] = useState<Run[]>([]);
  const [runners, setRunners] = useState<Runner[]>([]);
  const [accounts, setAccounts] = useState<ProviderAccount[]>([]);
  const [runnersLoaded, setRunnersLoaded] = useState(false);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>("");
  const [failed, setFailed] = useState(false);

  const [sidePanel, setSidePanelState] = useState<SidePanelTab | null>(null);
  const [sidePanelExpanded, setSidePanelExpanded] = useState(false);
  const [sideWorkspaceOpen, setSideWorkspaceOpenState] = useState(false);
  const [sideWorkspaceDock, setSideWorkspaceDock] = useState<SideWorkspaceDock>("side");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [startRunOpen, setStartRunOpen] = useState(false);
  const [pauseConfirmOpen, setPauseConfirmOpen] = useState(false);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  /**
   * Ask / Inbox / Side Workspace are mutually exclusive shell overlays.
   * Opening one closes the others. Command palette and modals use the top
   * layer (`<dialog>`) and stay independent.
   */
  const setSidePanel = useCallback((panel: SidePanelTab | null) => {
    if (panel !== null) {
      setSideWorkspaceOpenState(false);
    }
    setSidePanelState(panel);
    if (panel === null) {
      setSidePanelExpanded(false);
    }
  }, []);

  const setSideWorkspaceOpen = useCallback((open: boolean) => {
    if (open) {
      setSidePanelState(null);
      setSidePanelExpanded(false);
    }
    setSideWorkspaceOpenState(open);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 3500);
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);

  const refresh = useCallback(() => {
    void api.listRuns("active").then(
      (list) => {
        setRuns(list);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
    void api.listRuns("recent").then(setRecentRuns, () => undefined);
    void api.listRunners().then(
      (list) => {
        setRunners(list);
        setRunnersLoaded(true);
      },
      () => undefined,
    );
    void api.listProviderAccounts().then(
      (list) => {
        setAccounts(list);
        setAccountsLoaded(true);
      },
      () => undefined,
    );
    void api.listWorkspaces().then(
      (list) => {
        setWorkspaces(list);
        setActiveWorkspaceId((current) => {
          if (current && list.some((w) => w.id === current)) return current;
          return list[0]?.id ?? "";
        });
      },
      () => undefined,
    );
    void api.getOwner().then(setOwner, () => undefined);
  }, []);

  useEffect(refresh, [refresh]);

  useServerEvents((event) => {
    if (event.type === "run.updated") {
      const run = event.payload;
      setRuns((current) => {
        if (current === null) return current;
        const others = current.filter((each) => each.id !== run.id);
        const active = ["queued", "starting", "running", "waiting", "paused", "rate_limited"];
        return active.includes(run.state) ? [...others, run].sort(byStart) : others;
      });
      setRecentRuns((current) => {
        const others = current.filter((each) => each.id !== run.id);
        return [run, ...others];
      });
    }
    if (event.type === "runner.updated") {
      const runner = event.payload;
      setRunners((current) => [...current.filter((each) => each.id !== runner.id), runner]);
    }
    if (event.type === "provider_account.updated") {
      const account = event.payload;
      setAccounts((current) => [...current.filter((each) => each.id !== account.id), account]);
    }
  });

  // Keyboard shortcuts at the shell level (⌘K, ⌘J, ⌘⇧P)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === "k" && !event.shiftKey) {
        event.preventDefault();
        setCommandPaletteOpen((open) => !open);
      } else if (key === "j" && !event.shiftKey) {
        event.preventDefault();
        setSidePanelState((current) => {
          const next = current === "assistant" ? null : "assistant";
          if (next !== null) {
            setSideWorkspaceOpenState(false);
          } else {
            setSidePanelExpanded(false);
          }
          return next;
        });
      } else if (key === "p" && event.shiftKey) {
        event.preventDefault();
        setPauseConfirmOpen(true);
      } else if (key === "n" && !event.shiftKey) {
        event.preventDefault();
        navigate({ page: "new-project" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const activeList = runs ?? [];
  const liveRunCount = activeList.filter(isLive).length;
  const pausedRunCount = activeList.filter((r) => r.state === "paused").length;
  const needsYouRuns = useMemo(
    () => activeList.filter((r) => r.state === "waiting" || r.state === "failed"),
    [activeList],
  );
  const onlineRunnerCount = runners.filter((r) => r.state === "online").length;
  const globalPaused = liveRunCount === 0 && pausedRunCount > 0;
  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  const pauseAllLiveRuns = useCallback(async () => {
    const targets = (runs ?? []).filter(isLive);
    if (targets.length === 0) return;
    setPauseBusy(true);
    try {
      await Promise.all(targets.map((r) => api.pauseRun(r.id)));
      refresh();
    } finally {
      setPauseBusy(false);
      setPauseConfirmOpen(false);
    }
  }, [runs, refresh]);

  const resumeAllPausedRuns = useCallback(async () => {
    const targets = (runs ?? []).filter((r) => r.state === "paused");
    if (targets.length === 0) return;
    setPauseBusy(true);
    try {
      await Promise.all(targets.map((r) => api.resumeRun(r.id)));
      refresh();
    } finally {
      setPauseBusy(false);
      setPauseConfirmOpen(false);
    }
  }, [runs, refresh]);

  const value = useMemo<ShellContextValue>(
    () => ({
      ownerName,
      owner,
      runs,
      recentRuns,
      runners,
      accounts,
      inventoryLoaded: runnersLoaded && accountsLoaded,
      workspaces,
      activeWorkspace,
      setActiveWorkspaceId,
      failed,
      refresh,
      sidePanel,
      setSidePanel,
      sidePanelExpanded,
      setSidePanelExpanded,
      sideWorkspaceOpen,
      setSideWorkspaceOpen,
      sideWorkspaceDock,
      setSideWorkspaceDock,
      commandPaletteOpen,
      setCommandPaletteOpen,
      startRunOpen,
      setStartRunOpen,
      pauseConfirmOpen,
      setPauseConfirmOpen,
      toast,
      showToast,
      liveRunCount,
      pausedRunCount,
      needsYouRuns,
      onlineRunnerCount,
      globalPaused,
      pauseBusy,
      pauseAllLiveRuns,
      resumeAllPausedRuns,
    }),
    [
      ownerName,
      owner,
      runs,
      recentRuns,
      runners,
      accounts,
      runnersLoaded,
      accountsLoaded,
      workspaces,
      activeWorkspace,
      failed,
      refresh,
      sidePanel,
      setSidePanel,
      sidePanelExpanded,
      sideWorkspaceOpen,
      setSideWorkspaceOpen,
      sideWorkspaceDock,
      commandPaletteOpen,
      startRunOpen,
      pauseConfirmOpen,
      toast,
      showToast,
      liveRunCount,
      pausedRunCount,
      needsYouRuns,
      onlineRunnerCount,
      globalPaused,
      pauseBusy,
      pauseAllLiveRuns,
      resumeAllPausedRuns,
    ],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellContextValue {
  const ctx = useContext(ShellContext);
  if (ctx === null) {
    throw new Error("useShell must be used within ShellProvider");
  }
  return ctx;
}
