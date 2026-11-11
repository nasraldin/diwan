import type { DomainEvent, Run, Runner } from "@diwan/contracts";
import { useCallback, useEffect, useState } from "react";

import type {
  ConnectionState,
  ControlPlaneStatus,
  FirstRunProgress,
  FlowLayout,
  SessionState,
} from "../main/api.js";
import { api, useServerEvents } from "./api.js";
import { desktop } from "./bridge.js";
import { FirstRun } from "./first-run/first-run.js";
import { type FlowState, initialState, resumeState } from "./first-run/flow.js";
import { SessionCover } from "./first-run/session-cover.js";
import { Home } from "./home.js";
import { useRoute } from "./route.js";
import { RunView } from "./run-view.js";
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

export function App(): React.JSX.Element {
  const [status, setStatus] = useState<ControlPlaneStatus | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [connection, setConnection] = useState<ConnectionState | null>(null);
  const [layout, setLayoutState] = useState<FlowLayout>("conversation");
  const [progress, setProgress] = useState<FirstRunProgress | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  /** Bumped by Try again: decides the screen again. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void desktop.controlPlane.getStatus().then(setStatus);
    void desktop.session.get().then(setSession);
    void desktop.connection.get().then(setConnection);
    void desktop.preferences.get().then((saved) => {
      setLayoutState(saved.layout);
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

  const setLayout = useCallback((next: FlowLayout) => {
    setLayoutState(next);
    void desktop.preferences.setLayout(next);
  }, []);

  const apiReady =
    connection?.kind === "server" ||
    (connection?.kind === "this_mac" &&
      status !== null &&
      (status.phase === "ready" || status.phase === "degraded"));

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
    void (async () => {
      const where = connection.kind;
      if (session.status === "signed_in") {
        const workspaces = await api.listWorkspaces().catch((error: unknown) => {
          console.error("listing workspaces failed", error);
          return null;
        });
        if (run.cancelled) return;
        if (workspaces === null) {
          setScreen({ kind: "unreachable", message: "error.unavailable" });
          return;
        }
        setScreen(
          workspaces.length === 0
            ? {
                kind: "first_run",
                initial: resumeState(systemTimeZone(), {
                  signedIn: true,
                  where,
                  ownerName: session.ownerName,
                  // Only what this Mac recorded for this place counts.
                  progress:
                    progress !== null &&
                    progress.place === (where === "server" ? connection.url : "this_mac")
                      ? progress
                      : null,
                }),
              }
            : { kind: "shell" },
        );
        return;
      }
      const auth = await desktop.connection.authStatus();
      if (run.cancelled) return;
      if (auth === null) {
        setScreen({
          kind: "unreachable",
          message: where === "server" ? "firstRun.server.error.unreachable" : "error.unavailable",
        });
        return;
      }
      setScreen(
        auth.ownerExists
          ? { kind: "sign_in" }
          : {
              kind: "first_run",
              initial: resumeState(systemTimeZone(), { signedIn: false, where }),
            },
      );
    })();
    return () => {
      run.cancelled = true;
    };
  }, [screen.kind, connection, session, apiReady, attempt, progress]);

  // Signing out (or the server ending the session) leaves the shell for Sign in; signing in
  // decides again (a workspace may still be missing).
  useEffect(() => {
    if (screen.kind === "shell" && session?.status === "signed_out") setScreen({ kind: "sign_in" });
    if (screen.kind === "sign_in" && session?.status === "signed_in") {
      setScreen({ kind: "loading" });
    }
  }, [screen.kind, session]);

  if (screen.kind === "first_run") {
    // The session ended during first run (idle lock, expiry): sign in again over the flow,
    // which stays at its step (U4).
    const ended = session?.status === "signed_out" && session.reason !== null ? session : null;
    return (
      <SessionCover
        flow={
          <FirstRun
            initial={screen.initial}
            layout={layout}
            onLayout={setLayout}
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
              host={connection?.kind === "server" ? connection.host : null}
            />
          )
        }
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
        onChangeServer={
          connection?.kind === "server" && session?.status !== "signed_in"
            ? () => {
                void desktop.connection.reset().then(() => {
                  setScreen({ kind: "loading" });
                });
              }
            : null
        }
      />
    );
  }
  if (screen.kind === "sign_in" && session?.status === "signed_out") {
    return (
      <SignIn
        reason={session.reason}
        ownerName={session.ownerName}
        passkeyHere={session.passkeyHere}
        host={connection?.kind === "server" ? connection.host : null}
      />
    );
  }
  if (screen.kind === "shell" && session?.status === "signed_in") {
    return <SignedIn ownerName={session.ownerName} />;
  }
  return <StartingSurface status={connection?.kind === "server" ? null : status} />;
}

/** Runs and machines, kept live from the event stream, for the shell and its pages. */
function SignedIn({ ownerName }: { ownerName: string }): React.JSX.Element {
  const route = useRoute();
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [runners, setRunners] = useState<Runner[]>([]);
  const [failed, setFailed] = useState(false);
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
    void api.listRunners().then(setRunners, () => undefined);
  }, []);
  useEffect(refresh, [refresh]);
  useServerEvents((event: DomainEvent) => {
    if (event.type === "run.updated") {
      const run = event.payload;
      setRuns((current) => {
        if (current === null) return current;
        const others = current.filter((each) => each.id !== run.id);
        const active = ["queued", "starting", "running", "waiting", "paused", "rate_limited"];
        return active.includes(run.state) ? [...others, run].sort(byStart) : others;
      });
    }
    if (event.type === "runner.updated") {
      const runner = event.payload;
      setRunners((current) => [...current.filter((each) => each.id !== runner.id), runner]);
    }
  });
  return route.page === "run" ? (
    <RunView runId={route.runId} runners={runners} activeRuns={runs ?? []} />
  ) : route.page === "usage" ? (
    <UsageView runners={runners} activeRuns={runs ?? []} />
  ) : (
    <Home ownerName={ownerName} runs={runs} failed={failed} onRetry={refresh} runners={runners} />
  );
}

const byStart = (a: Run, b: Run) => (a.startedAt ?? "").localeCompare(b.startedAt ?? "");
