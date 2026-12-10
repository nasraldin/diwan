import {
  ApiError,
  type CreateWorkspaceRequest,
  Device,
  DeviceList,
  type DomainEvent,
  Health,
  Owner,
  type ProviderAccount,
  ProviderAccountList,
  Run,
  type RunEvent,
  RunEventPage,
  RunList,
  Runner,
  RunnerEnrollment,
  RunnerList,
  type StartRunRequest,
  type UpdateOwnerRequest,
  UsageSummary,
  Workspace,
  WorkspaceList,
} from "@diwan/contracts";
import { useCallback, useEffect, useRef, useState } from "react";

import type { PageOperation } from "../main/api-shapes.js";
import { desktop } from "./bridge.js";

/** A failed call: the API's error code (shown as `error.<code>`) and its issues. */
export class CallError extends Error {
  readonly error: ApiError;
  constructor(error: ApiError) {
    super(error.code);
    this.name = "CallError";
    this.error = error;
  }
}

async function call(
  operation: PageOperation,
  input: Parameters<typeof desktop.api.call>[1] = {},
): Promise<unknown> {
  const answer = await desktop.api.call(operation, input);
  if (answer.status >= 200 && answer.status < 300) return answer.body;
  const parsed = ApiError.safeParse(answer.body);
  throw new CallError(
    parsed.success ? parsed.data : { code: "internal", issues: [], retryAfterSeconds: null },
  );
}

/** The owner routes the page uses, parsed with their contracts. */
export const api = {
  getHealth: async (): Promise<Health> => Health.parse(await call("getHealth")),
  getOwner: async (): Promise<Owner> => Owner.parse(await call("getOwner")),
  listDevices: async (): Promise<Device[]> => DeviceList.parse(await call("listDevices")).devices,
  confirmDevice: async (deviceId: string): Promise<Device> =>
    Device.parse(await call("confirmDevice", { params: { deviceId } })),
  revokeDevice: async (deviceId: string): Promise<Device> =>
    Device.parse(await call("revokeDevice", { params: { deviceId } })),
  listRuns: async (scope: "active" | "recent"): Promise<Run[]> =>
    RunList.parse(await call("listRuns", { query: { scope } })).runs,
  getRun: async (runId: string): Promise<Run> =>
    Run.parse(await call("getRun", { params: { runId } })),
  listRunEvents: async (runId: string, after: number): Promise<RunEventPage> =>
    RunEventPage.parse(
      await call("listRunEvents", { params: { runId }, query: { after, limit: 500 } }),
    ),
  listRunners: async (): Promise<Runner[]> => RunnerList.parse(await call("listRunners")).runners,
  createRunnerEnrollment: async (): Promise<RunnerEnrollment> =>
    RunnerEnrollment.parse(await call("createRunnerEnrollment")),
  revokeRunner: async (runnerId: string): Promise<Runner> =>
    Runner.parse(await call("revokeRunner", { params: { runnerId } })),
  listProviderAccounts: async (): Promise<ProviderAccount[]> =>
    ProviderAccountList.parse(await call("listProviderAccounts")).accounts,
  startRun: async (body: StartRunRequest): Promise<Run> =>
    Run.parse(await call("startRun", { body })),
  pauseRun: async (runId: string): Promise<Run> =>
    Run.parse(await call("pauseRun", { params: { runId } })),
  resumeRun: async (runId: string): Promise<Run> =>
    Run.parse(await call("resumeRun", { params: { runId } })),
  stopRun: async (runId: string): Promise<Run> =>
    Run.parse(await call("stopRun", { params: { runId } })),
  getUsage: async (): Promise<UsageSummary> =>
    UsageSummary.parse(await call("getUsage", { query: { period: "today" } })),
  updateOwner: async (body: UpdateOwnerRequest): Promise<Owner> =>
    Owner.parse(await call("updateOwner", { body })),
  listWorkspaces: async (): Promise<Workspace[]> =>
    WorkspaceList.parse(await call("listWorkspaces")).workspaces,
  createWorkspace: async (body: CreateWorkspaceRequest): Promise<Workspace> =>
    Workspace.parse(await call("createWorkspace", { body })),
};

/** Subscribes to the event stream's run and machine changes while mounted. */
export function useServerEvents(listener: (event: DomainEvent) => void): void {
  const latest = useRef(listener);
  latest.current = listener;
  useEffect(
    () =>
      desktop.api.onEvent((event) => {
        latest.current(event);
      }),
    [],
  );
}

interface ConnectionState {
  connected: boolean;
  lastSynced: Date | null;
}

/** A live notification takes precedence over a slower initial IPC reply. */
export function subscribeConnection(update: (state: ConnectionState) => void): () => void {
  let active = true;
  let sawEvent = false;
  const off = desktop.api.onConnected((connected) => {
    sawEvent = true;
    update({ connected, lastSynced: new Date() });
  });
  void desktop.api.streamStatus().then(
    ({ connected, lastSynced }) => {
      if (active && !sawEvent)
        update({ connected, lastSynced: lastSynced === null ? null : new Date(lastSynced) });
    },
    () => {
      // Keep the initial offline state. A later stream notification can still bring it online.
    },
  );
  return () => {
    active = false;
    off();
  };
}

/** Whether the event stream is connected (false: Offline), and when it last was. */
export function useConnection(): ConnectionState {
  const [state, setState] = useState<ConnectionState>({ connected: false, lastSynced: null });
  useEffect(() => subscribeConnection(setState), []);
  return state;
}

export type Load<T> =
  { status: "loading" } | { status: "ready"; data: T } | { status: "error"; error: ApiError };

/** Loads once, again on `reload()`. */
export function useLoad<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    load().then(
      (data) => {
        if (live) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (live) setState({ status: "error", error: toApiError(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [...deps, tick]);
  const reload = useCallback(() => {
    setTick((value) => value + 1);
  }, []);
  return [state, reload];
}

export function toApiError(error: unknown): ApiError {
  return error instanceof CallError
    ? error.error
    : { code: "internal", issues: [], retryAfterSeconds: null };
}

/**
 * The message key for a failed call: the first issue's (a machine's refusal reason, a field
 * problem) when there is one, else the error code's. Kept as a key so it follows a live
 * language switch.
 */
export function problemKey(error: unknown): string {
  const apiError = toApiError(error);
  return apiError.issues[0]?.message ?? `error.${apiError.code}`;
}

/** A run's events, oldest first, kept live from the event stream. */
export function useRunEvents(runId: string): RunEvent[] {
  const [events, setEvents] = useState<RunEvent[]>([]);
  useEffect(() => {
    const mounted = { live: true };
    setEvents([]);
    void (async () => {
      let after = -1;
      for (;;) {
        const page = await api.listRunEvents(runId, after).catch(() => null);
        if (!mounted.live || page === null) return;
        setEvents((current) => merge(current, page.events));
        if (!page.hasMore) return;
        after = page.lastSeq;
      }
    })();
    return () => {
      mounted.live = false;
    };
  }, [runId]);
  useServerEvents((event) => {
    if (event.type === "run.event" && event.payload.runId === runId) {
      setEvents((current) => merge(current, [event.payload]));
    }
  });
  return events;
}

function merge(current: RunEvent[], incoming: readonly RunEvent[]): RunEvent[] {
  const bySeq = new Map(current.map((event) => [event.seq, event]));
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}
