import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";

import type {
  ConnectionState,
  ControlPlaneStatus,
  FirstRunProgress,
  FlowLayout,
  SessionState,
} from "../main/api.js";
import { api } from "./api.js";
import { desktop } from "./bridge.js";
import { FirstRun } from "./first-run/first-run.js";
import { type FlowState, initialState, resumeState } from "./first-run/flow.js";
import { SessionCover } from "./first-run/session-cover.js";
import { Home } from "./home.js";
import { SCREEN_TRANSITION } from "./motion.js";
import { type Route, navigate, useRoute } from "./route.js";
import { RunView } from "./run-view.js";
import { AgentsScreen } from "./screens/agents.js";
import { BoardScreen } from "./screens/board.js";
import { DesignPreviewScreen, DesktopWorkflowScreen } from "./screens/design-preview/index.js";
import { MemberSignInExample } from "./screens/design-preview/installation.js";
import { LibraryScreen } from "./screens/library.js";
import { NewProjectWizardScreen } from "./screens/new-project.js";
import { OverviewScreen } from "./screens/overview.js";
import { InstallationScreen, InstallationSettingsScreen, SystemScreen } from "./screens/system.js";
import { WorkflowLinks, workflowArea } from "./screens/workflow-links.js";
import { AppShell } from "./shell/app-shell.js";
import { ShellChromeProvider } from "./shell/shell-chrome.js";
import { useSignedInShellDefaults } from "./shell/route-shell.js";
import { ShellProvider, useShell } from "./shell/shell-context.js";
import { SignIn, StartingSurface, UnreachableSurface } from "./sign-in.js";
import { UsageView } from "./usage-view.js";

/** The Mac's own timezone, for B1 and B2 (the owner can change it in B2). */
const systemTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * What the window shows, decided once the place Diwan runs, the API and the session are known:
 * - first run (S12) while there is no owner, or the owner has no workspace yet (resumes at B2);
 * - Sign in when the owner exists and this Mac is signed out;
 * - the shell otherwise.
 * A first run started in this window stays on screen until its workspace exists, even though
 * the session signs in at B1.
 */
type Screen =
  | { kind: "loading" }
  | { kind: "first_run"; initial: FlowState }
  | { kind: "sign_in" }
  | { kind: "shell" }
  /** The API did not answer while deciding; `message` is the i18n key of why. */
  | { kind: "unreachable"; message: string };

async function screenForSignedIn(
  connection: Exclude<ConnectionState, { kind: "none" }>,
  session: Extract<SessionState, { status: "signed_in" }>,
  progress: FirstRunProgress | null,
): Promise<Screen> {
  const where = connection.kind;
  const workspaces = await api.listWorkspaces().catch((error: unknown) => {
    console.error("listing workspaces failed", error);
    return null;
  });
  if (workspaces === null) return { kind: "unreachable", message: "error.unavailable" };
  if (workspaces.length > 0) return { kind: "shell" };
  const place = where === "server" ? connection.url : "this_mac";
  // Only what this Mac recorded for this place counts.
  const resumeProgress = progress !== null && progress.place === place ? progress : null;
  return {
    kind: "first_run",
    initial: resumeState(systemTimeZone(), {
      signedIn: true,
      where,
      ownerName: session.ownerName,
      progress: resumeProgress,
    }),
  };
}

async function screenForSignedOut(
  connection: Exclude<ConnectionState, { kind: "none" }>,
): Promise<Screen> {
  const where = connection.kind;
  const auth = await desktop.connection.authStatus();
  if (auth === null) {
    return {
      kind: "unreachable",
      message: where === "server" ? "firstRun.server.error.unreachable" : "error.unavailable",
    };
  }
  if (auth.ownerExists) return { kind: "sign_in" };
  return {
    kind: "first_run",
    initial: resumeState(systemTimeZone(), { signedIn: false, where }),
  };
}

async function decideAppScreen(
  connection: Exclude<ConnectionState, { kind: "none" }>,
  session: SessionState,
  progress: FirstRunProgress | null,
  run: { cancelled: boolean },
  setScreen: (screen: Screen) => void,
): Promise<void> {
  const next =
    session.status === "signed_in"
      ? await screenForSignedIn(connection, session, progress)
      : await screenForSignedOut(connection);
  if (!run.cancelled) setScreen(next);
}

function isApiReady(
  connection: ConnectionState | null,
  status: ControlPlaneStatus | null,
): boolean {
  if (connection?.kind === "server") return true;
  if (connection?.kind !== "this_mac" || status === null) return false;
  return status.phase === "ready" || status.phase === "degraded";
}

/**
 * Signing out leaves the shell for Sign in. A successful Continue stays on Sign in until the
 * next screen is known, so the startup surface does not appear as a second gate.
 */
function screenAfterSessionChange(screen: Screen, session: SessionState | null): Screen | null {
  if (screen.kind === "shell" && session?.status === "signed_out") return { kind: "sign_in" };
  return null;
}

export function App(): React.JSX.Element {
  const [status, setStatus] = useState<ControlPlaneStatus | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [connection, setConnection] = useState<ConnectionState | null>(null);
  const [layout, setLayout] = useState<FlowLayout>("conversation");
  const [progress, setProgress] = useState<FirstRunProgress | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  /** Bumped by Try again: decides the screen again. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void desktop.controlPlane.getStatus().then(setStatus);
    void desktop.session.get().then(setSession);
    void desktop.connection.get().then(setConnection);
    void desktop.preferences.get().then((saved) => {
      setLayout(saved.layout);
      setProgress(saved.firstRun);
    });
    const offStatus = desktop.controlPlane.onStatus(setStatus);
    const offSession = desktop.session.onChange(setSession);
    const offConnection = desktop.connection.onChange(setConnection);
    return () => {
      offStatus();
      offSession();
      offConnection();
    };
  }, []);

  const changeLayout = useCallback((next: FlowLayout) => {
    setLayout(next);
    void desktop.preferences.setLayout(next);
  }, []);

  const apiReady = isApiReady(connection, status);

  // Decide the screen, unless a first run is on screen (it ends itself).
  useEffect(() => {
    if (screen.kind !== "loading" || connection === null || session === null) return;
    if (connection.kind === "none") {
      setScreen({ kind: "first_run", initial: initialState(systemTimeZone()) });
      return;
    }
    // Decide once the saved session has been checked against the API.
    if (!apiReady || session.status === "restoring") return;
    const run = { cancelled: false };
    void decideAppScreen(connection, session, progress, run, setScreen);
    return () => {
      run.cancelled = true;
    };
  }, [screen.kind, connection, session, apiReady, attempt, progress]);

  useEffect(() => {
    const next = screenAfterSessionChange(screen, session);
    if (next !== null) setScreen(next);
  }, [screen.kind, session]);

  // Unlock finished: choose Home or first run without showing the startup screen in between.
  useEffect(() => {
    if (screen.kind !== "sign_in" || session?.status !== "signed_in" || connection === null) return;
    if (connection.kind === "none" || !apiReady) return;
    const run = { cancelled: false };
    void decideAppScreen(connection, session, progress, run, setScreen);
    return () => {
      run.cancelled = true;
    };
  }, [screen.kind, session, connection, apiReady, progress]);

  const content = renderAppScreen({
    screen,
    session,
    connection,
    status,
    layout,
    changeLayout,
    setScreen,
    setAttempt,
  });

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={screen.kind}
        className="dw-motion-screen"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={SCREEN_TRANSITION}
      >
        {content}
      </motion.div>
    </AnimatePresence>
  );
}

function changeServerAction(
  connection: ConnectionState | null,
  session: SessionState | null,
  setScreen: (screen: Screen) => void,
): (() => void) | null {
  if (connection?.kind !== "server" || session?.status === "signed_in") return null;
  return () => {
    void desktop.connection.reset().then(() => {
      setScreen({ kind: "loading" });
    });
  };
}

function renderAppScreen(args: {
  screen: Screen;
  session: SessionState | null;
  connection: ConnectionState | null;
  status: ControlPlaneStatus | null;
  layout: FlowLayout;
  changeLayout: (next: FlowLayout) => void;
  setScreen: (screen: Screen) => void;
  setAttempt: React.Dispatch<React.SetStateAction<number>>;
}): React.JSX.Element {
  const { screen, session, connection, status, layout, changeLayout, setScreen, setAttempt } = args;
  if (screen.kind === "first_run") {
    return (
      <FirstRunScreen
        screen={screen}
        session={session}
        connection={connection}
        status={status}
        layout={layout}
        changeLayout={changeLayout}
        setScreen={setScreen}
      />
    );
  }
  if (screen.kind === "unreachable") {
    return (
      <UnreachableSurface
        message={screen.message}
        onRetry={() => {
          setScreen({ kind: "loading" });
          setAttempt((count) => count + 1);
        }}
        onChangeServer={changeServerAction(connection, session, setScreen)}
      />
    );
  }
  if (screen.kind === "sign_in" && session?.status === "signed_out") {
    return (
      <SignIn
        reason={session.reason}
        ownerName={session.ownerName}
        passkeyHere={session.passkeyHere}
        localUnlock={session.localUnlock}
        host={connection?.kind === "server" ? connection.host : null}
      />
    );
  }
  if (screen.kind === "shell" && session?.status === "signed_in") {
    return <SignedIn ownerName={session.ownerName} />;
  }
  return <StartingSurface status={connection?.kind === "server" ? null : status} />;
}

function FirstRunScreen({
  screen,
  session,
  connection,
  status,
  layout,
  changeLayout,
  setScreen,
}: Readonly<{
  screen: Extract<Screen, { kind: "first_run" }>;
  session: SessionState | null;
  connection: ConnectionState | null;
  status: ControlPlaneStatus | null;
  layout: FlowLayout;
  changeLayout: (next: FlowLayout) => void;
  setScreen: (screen: Screen) => void;
}>): React.JSX.Element {
  // The session ended during first run (idle lock, expiry): sign in again over the flow,
  // which stays at its step (U4).
  const ended = session?.status === "signed_out" && session.reason !== null ? session : null;
  return (
    <SessionCover
      flow={
        <FirstRun
          initial={screen.initial}
          layout={layout}
          onLayout={changeLayout}
          controlPlane={status}
          connection={connection ?? { kind: "none" }}
          onDone={() => {
            setScreen({ kind: "shell" });
          }}
          onSignIn={() => {
            setScreen({ kind: "sign_in" });
          }}
        />
      }
      cover={
        ended === null ? null : (
          <SignIn
            reason={ended.reason}
            ownerName={ended.ownerName}
            passkeyHere={ended.passkeyHere}
            localUnlock={ended.localUnlock}
            host={connection?.kind === "server" ? connection.host : null}
          />
        )
      }
    />
  );
}

/** Runs and machines, kept live from the event stream, for the shell and its pages. */
function SignedIn({ ownerName }: Readonly<{ ownerName: string }>): React.JSX.Element {
  return (
    <ShellProvider ownerName={ownerName}>
      <SignedInRoutes />
    </ShellProvider>
  );
}

const overviewRoute = { page: "overview" } as const satisfies Route;

function SignedInRoutes(): React.JSX.Element {
  const route = useRoute();
  const { activeWorkspace, ownerName, runs, runners, failed, refresh } = useShell();
  const wizardOpen = route.page === "new-project";
  const pageRoute = wizardOpen ? overviewRoute : route;
  const shellDefaults = useSignedInShellDefaults(pageRoute, runners, runs);
  const area = workflowArea(pageRoute);

  if (route.page === "design" && route.screen === "member-sign-in") return <MemberSignInExample />;
  if (route.page === "workflow" && route.screen === "member-sign-in") {
    return <MemberSignInExample inWorkflow />;
  }

  const routeKey =
    pageRoute.page === "run"
      ? `run-${pageRoute.runId}`
      : pageRoute.page === "workflow"
        ? `workflow-${pageRoute.screen}-${pageRoute.section ?? ""}`
        : pageRoute.page;
  let page: React.JSX.Element;
  if (pageRoute.page === "overview") page = <OverviewScreen />;
  else if (route.page === "board") page = <BoardScreen />;
  else if (route.page === "agents") page = <AgentsScreen />;
  else if (route.page === "library") page = <LibraryScreen />;
  else if (route.page === "design") page = <DesignPreviewScreen screen={route.screen} />;
  else if (route.page === "workflow")
    page = <DesktopWorkflowScreen screen={route.screen} section={route.section} />;
  else if (route.page === "system") page = <SystemScreen />;
  else if (route.page === "workspaces" || route.page === "machines" || route.page === "members") {
    page = <InstallationScreen page={route.page} />;
  } else if (route.page === "app-settings") page = <InstallationSettingsScreen />;
  else if (route.page === "project") page = <BoardScreen />;
  else if (route.page === "lifecycle") page = <OverviewScreen />;
  else if (route.page === "run") {
    page = <RunView runId={route.runId} runners={runners} activeRuns={runs ?? []} />;
  } else if (route.page === "usage" || route.page === "app-usage") {
    page = (
      <UsageView runners={runners} activeRuns={runs ?? []} appLevel={route.page === "app-usage"} />
    );
  } else {
    page = (
      <Home ownerName={ownerName} runs={runs} failed={failed} onRetry={refresh} runners={runners} />
    );
  }

  return (
    <ShellChromeProvider defaults={shellDefaults}>
      <AppShell>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={routeKey}
            className="dw-motion-page"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={SCREEN_TRANSITION}
          >
            {area !== undefined && (
              <div className="dw-workflow-toolbar dw-workflow-toolbar--entry">
                <WorkflowLinks area={area} />
              </div>
            )}
            {page}
          </motion.div>
        </AnimatePresence>
        <NewProjectWizardScreen
          key={activeWorkspace?.id}
          open={wizardOpen}
          onClose={() => {
            navigate(overviewRoute);
          }}
        />
      </AppShell>
    </ShellChromeProvider>
  );
}
