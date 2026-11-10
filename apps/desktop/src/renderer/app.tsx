import type { DomainEvent, Run, Runner } from "@diwan/contracts";
import { useCallback, useEffect, useState } from "react";

import type { ControlPlaneStatus, SessionState } from "../main/api.js";
import { api, useServerEvents } from "./api.js";
import { desktop } from "./bridge.js";
import { Home } from "./home.js";
import { useRoute } from "./route.js";
import { RunView } from "./run-view.js";
import { SignIn, StartingSurface } from "./sign-in.js";
import { UsageView } from "./usage-view.js";

/**
 * The window: the embedded control plane must be running, then the owner signed in on this
 * Mac (tokens stay in the main process), then the shell with Home or a run.
 */
export function App(): React.JSX.Element {
  const [status, setStatus] = useState<ControlPlaneStatus | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  useEffect(() => {
    void desktop.controlPlane.getStatus().then(setStatus);
    void desktop.session.get().then(setSession);
    const offStatus = desktop.controlPlane.onStatus(setStatus);
    const offSession = desktop.session.onChange(setSession);
    return () => {
      offStatus();
      offSession();
    };
  }, []);
  const ready = status !== null && (status.phase === "ready" || status.phase === "degraded");
  if (!ready || session === null) return <StartingSurface status={status} />;
  if (session.status === "signed_out") return <SignIn reason={session.reason} />;
  return <SignedIn ownerName={session.ownerName} />;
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
