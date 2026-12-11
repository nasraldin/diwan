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

import { api, subscribeConnection, useServerEvents } from "../api.js";
import { navigate } from "../route.js";
import { isActive, isLive, needsAttention } from "../present.js";
import { createInventoryRefresh } from "./inventory-refresh.js";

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
  inventoryFailed: boolean;
  attentionStatus: "loading" | "ready" | "error";
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  setActiveWorkspaceId: (id: string) => void;
  failed: boolean;
  refresh: () => void;
  refreshRuns: () => Promise<void>;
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
  confirmResume: boolean;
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
  pauseFailed: boolean;
  pauseAllLiveRuns: () => Promise<void>;
  resumeAllPausedRuns: () => Promise<void>;
}

type FetchStatus = "loading" | "ready" | "error";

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
  const [runnerStatus, setRunnerStatus] = useState<FetchStatus>("loading");
  const [accountStatus, setAccountStatus] = useState<FetchStatus>("loading");
  const [recentStatus, setRecentStatus] = useState<FetchStatus>("loading");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>("");
  const [failed, setFailed] = useState(false);

  const [sidePanelState, setSidePanelState] = useState<SidePanelTab | null>(null);
  const [sidePanelExpanded, setSidePanelExpanded] = useState(false);
  const [sideWorkspaceOpenState, setSideWorkspaceOpenState] = useState(false);
  const [sideWorkspaceDock, setSideWorkspaceDock] = useState<SideWorkspaceDock>("side");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [startRunOpen, setStartRunOpen] = useState(false);
  const [bulkOperation, setBulkOperation] = useState<"pause" | "resume" | null>(null);
  const [pauseFailed, setPauseFailed] = useState(false);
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

  const inventory = useMemo(
    () =>
      createInventoryRefresh(
        { runners: api.listRunners, accounts: api.listProviderAccounts },
        {
          onRunners: (result) => {
            if (result.status === "ready") setRunners(result.items);
            setRunnerStatus(result.status);
          },
          onAccounts: (result) => {
            if (result.status === "ready") setAccounts(result.items);
            setAccountStatus(result.status);
          },
        },
      ),
    [],
  );

  const refreshRuns = useCallback(() => {
    const activeRuns = api.listRuns("active").then(
      (list) => {
        setRuns(list);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
    void api.listRuns("recent").then(
      (list) => {
        setRecentRuns(list);
        setRecentStatus("ready");
      },
      () => {
        setRecentStatus("error");
      },
    );
    return activeRuns;
  }, []);

  const refresh = useCallback(() => {
    void refreshRuns();
    void inventory.load();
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
  }, [inventory, refreshRuns]);

  useEffect(() => {
    refresh();
    let connected = false;
    return subscribeConnection((state) => {
      if (state.connected && !connected) refresh();
      connected = state.connected;
    });
  }, [refresh]);

  useServerEvents((event) => {
    if (event.type === "run.updated") {
      const run = event.payload;
      setRuns((current) => {
        if (current === null) return current;
        const others = current.filter((each) => each.id !== run.id);
        return isActive(run) ? [...others, run].sort(byStart) : others;
      });
      setRecentRuns((current) => {
        const others = current.filter((each) => each.id !== run.id);
        return [run, ...others];
      });
    }
    if (event.type === "runner.updated") {
      const runner = event.payload;
      void inventory.recordRunner(runner);
      if (runner.state !== "offline") {
        setRunners((current) => [...current.filter((each) => each.id !== runner.id), runner]);
      }
    }
    if (event.type === "provider_account.updated") {
      const account = event.payload;
      inventory.recordAccount(account);
      setAccounts((current) => [...current.filter((each) => each.id !== account.id), account]);
    }
  });

  const liveRunCount = (runs ?? []).filter(isLive).length;
  const pausedRunCount = (runs ?? []).filter((run) => run.state === "paused").length;
  const globalPaused = liveRunCount === 0 && pausedRunCount > 0;
  const setPauseConfirmOpen = useCallback(
    (open: boolean) => {
      if (pauseBusy) return;
      setPauseFailed(false);
      const operation = globalPaused ? "resume" : "pause";
      setBulkOperation((current) => (open ? (current ?? operation) : null));
    },
    [globalPaused, pauseBusy],
  );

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
  }, [setPauseConfirmOpen]);

  const needsYouRuns = useMemo(() => needsAttention(runs ?? [], recentRuns), [runs, recentRuns]);
  const loadedAttentionStatus = runs === null ? "loading" : recentStatus;
  const attentionStatus = failed || recentStatus === "error" ? "error" : loadedAttentionStatus;
  const onlineRunnerCount = runners.filter((r) => r.state === "online").length;
  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  const changeRuns = useCallback(
    async (targets: Run[], change: (id: string) => Promise<Run>) => {
      if (targets.length === 0) return;
      setPauseBusy(true);
      setPauseFailed(false);
      try {
        const settled = await Promise.allSettled(targets.map(({ id }) => change(id)));
        const failed = settled.some((result) => result.status === "rejected");
        setPauseFailed(failed);
        if (!failed) setBulkOperation(null);
      } finally {
        await refreshRuns();
        setPauseBusy(false);
      }
    },
    [refreshRuns],
  );
  const pauseAllLiveRuns = useCallback(
    () => changeRuns((runs ?? []).filter(isLive), api.pauseRun),
    [changeRuns, runs],
  );
  const resumeAllPausedRuns = useCallback(
    () =>
      changeRuns(
        (runs ?? []).filter((run) => run.state === "paused"),
        api.resumeRun,
      ),
    [changeRuns, runs],
  );

  const value = useMemo<ShellContextValue>(
    () => ({
      ownerName,
      owner,
      runs,
      recentRuns,
      runners,
      accounts,
      inventoryLoaded: runnerStatus === "ready" && accountStatus === "ready",
      inventoryFailed: runnerStatus === "error" || accountStatus === "error",
      attentionStatus,
      workspaces,
      activeWorkspace,
      setActiveWorkspaceId,
      failed,
      refresh,
      refreshRuns,
      sidePanel: sidePanelState,
      setSidePanel,
      sidePanelExpanded,
      setSidePanelExpanded,
      sideWorkspaceOpen: sideWorkspaceOpenState,
      setSideWorkspaceOpen,
      sideWorkspaceDock,
      setSideWorkspaceDock,
      commandPaletteOpen,
      setCommandPaletteOpen,
      startRunOpen,
      setStartRunOpen,
      pauseConfirmOpen: bulkOperation !== null,
      confirmResume: bulkOperation === "resume",
      setPauseConfirmOpen,
      toast,
      showToast,
      liveRunCount,
      pausedRunCount,
      needsYouRuns,
      onlineRunnerCount,
      globalPaused,
      pauseBusy,
      pauseFailed,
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
      runnerStatus,
      accountStatus,
      attentionStatus,
      workspaces,
      activeWorkspace,
      failed,
      refresh,
      refreshRuns,
      sidePanelState,
      setSidePanel,
      sidePanelExpanded,
      sideWorkspaceOpenState,
      setSideWorkspaceOpen,
      sideWorkspaceDock,
      commandPaletteOpen,
      startRunOpen,
      bulkOperation,
      setPauseConfirmOpen,
      toast,
      showToast,
      liveRunCount,
      pausedRunCount,
      needsYouRuns,
      onlineRunnerCount,
      globalPaused,
      pauseBusy,
      pauseFailed,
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
