import { EventStream, isPageOperation, PAGE_ROUTES } from "./index.js";
import { describe, expect, it, vi } from "vitest";

const base = "https://node.example.org";
function frame(value: unknown, end = false) {
  const payload = Buffer.from(JSON.stringify(value));
  const header = Buffer.alloc(5);
  header[0] = end ? 2 : 0;
  header.writeUInt32BE(payload.length, 1);
  return Buffer.concat([header, payload]);
}
function refusal(code: string) {
  const value = Buffer.concat([Buffer.from([10, code.length]), Buffer.from(code)]).toString(
    "base64",
  );
  return frame(
    { error: { code: "unauthenticated", details: [{ type: "app.domain.v1.ApiError", value }] } },
    true,
  );
}
function stream() {
  const ended = vi.fn(() => Promise.resolve());
  const malformed = vi.fn();
  const requests: {
    signal: AbortSignal | null | undefined;
    body: string;
    send: ReadableStreamDefaultController<Uint8Array>;
  }[] = [];
  const session = {
    accessToken: vi.fn((): Promise<string | null> => Promise.resolve("fixture")),
    transportAllowed: vi.fn(() => Promise.resolve(true)),
    ended,
  };
  const onEvent = vi.fn();
  const events = new EventStream({
    session,
    onConnected: () => undefined,
    onEvent,
    onMalformed: malformed,
    minBackoffMs: 5,
    maxBackoffMs: 10,
    cursor: { load: () => Promise.resolve(8), save: () => Promise.resolve() },
    fetch: (_url, init) =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>({
            start(send) {
              const body =
                init?.body instanceof Uint8Array
                  ? Buffer.from(init.body).subarray(5).toString()
                  : "";
              requests.push({ send, signal: init?.signal, body });
              init?.signal?.addEventListener(
                "abort",
                () => {
                  send.error(new Error("cancelled"));
                },
                {
                  once: true,
                },
              );
            },
          }),
          { headers: { "content-type": "application/connect+json" } },
        ),
      ),
  });
  events.setServer(base);
  return { requests, session, events, malformed, onEvent };
}

describe("generated desktop client", () => {
  it("publishes only page contracts of permitted services", () => {
    expect(Object.keys(PAGE_ROUTES).sort()).toEqual([
      "confirmDevice",
      "createRunnerEnrollment",
      "createWorkspace",
      "getHealth",
      "getOwner",
      "getRun",
      "getUsage",
      "listDevices",
      "listProviderAccounts",
      "listRunEvents",
      "listRunners",
      "listRuns",
      "listWorkspaces",
      "pauseRun",
      "resumeRun",
      "revokeDevice",
      "revokeRunner",
      "startRun",
      "stopRun",
      "updateOwner",
    ]);
    for (const op of [
      "enrollRunner",
      "getAuthStatus",
      "signInWithPassword",
      "refresh",
      "signOut",
      "streamEvents",
      "toString",
      "__proto__",
      null,
    ])
      expect(isPageOperation(op)).toBe(false);
  });
  it("waits for both a refreshed token and a permitted transport", async () => {
    const { requests, session, events } = stream();
    session.accessToken.mockResolvedValueOnce(null);
    session.transportAllowed.mockResolvedValueOnce(false);
    events.start();
    try {
      await expect.poll(() => requests.length).toBe(1);
      expect(session.accessToken).toHaveBeenCalledTimes(3);
      expect(session.transportAllowed).toHaveBeenCalledTimes(2);
      events.setServer(null);
      expect(requests[0]?.signal?.aborted).toBe(true);
    } finally {
      events.stop();
    }
  });
  it("ignores stale token lookups after switching servers", async () => {
    const { requests, session, events } = stream();
    const pending = Promise.withResolvers<string>();
    session.accessToken.mockReturnValueOnce(pending.promise);
    events.start();
    events.setServer(null);
    pending.resolve("old");
    await pending.promise;
    expect(requests).toHaveLength(0);
  });
  it.each([
    ["session_locked", "locked"],
    ["unauthorized", "expired"],
  ])("ends the session on %s", async (code, reason) => {
    const { requests, session, events } = stream();
    events.start();
    try {
      await expect.poll(() => requests.length).toBe(1);
      requests[0]?.send.enqueue(refusal(code));
      requests[0]?.send.close();
      await expect.poll(() => session.ended.mock.calls).toEqual([[reason]]);
    } finally {
      events.stop();
    }
  });
  it("cancels a sleeping stream and replays only unseen updates on wake", async () => {
    const { events, requests, onEvent } = stream();
    const at = "2026-12-17T08:00:00Z";
    const payload = {
      id: "00000000-0000-4000-8000-000000000001",
      fullName: "Test Owner",
      preferredName: "Test",
      email: "test@example.com",
      passkeys: [],
      timezone: "UTC",
      workingHours: { days: [1], start: "09:00", end: "17:00" },
      updatePreference: "balanced",
      twoStepEnabled: false,
      createdAt: at,
    };
    const update = (seq: number) => frame({ event: { seq, at, payload, type: "owner.updated" } });
    events.setLocalFetch(null);
    events.start();
    try {
      await expect.poll(() => requests.length).toBe(1);
      requests[0]?.send.enqueue(update(9));
      requests[0]?.send.enqueue(frame({ caughtUp: { lastSeq: "9" } }));
      await expect.poll(() => events.status().connected).toBe(true);
      expect(onEvent).not.toHaveBeenCalled();
      events.suspend();
      expect(requests[0]?.signal?.aborted).toBe(true);
      events.resume();
      await expect.poll(() => requests.length).toBe(2);
      expect(requests[1]?.body).toContain('"9"');
      requests[1]?.send.enqueue(update(9));
      requests[1]?.send.enqueue(update(10));
      requests[1]?.send.enqueue(frame({ caughtUp: { lastSeq: "10" } }));
      await expect.poll(() => events.status().connected).toBe(true);
      expect(onEvent).toHaveBeenCalledTimes(1);
      events.resume();
      await expect.poll(() => requests.length).toBe(3);
      expect(requests[2]?.body).toContain('"10"');
    } finally {
      events.stop();
    }
  });

  it("discards an advanced cursor, validates events and reconnects after EOF", async () => {
    const { requests, events, malformed } = stream();
    events.start();
    try {
      await expect.poll(() => requests.length).toBe(1);
      expect(requests[0]?.body).toContain('"8"');
      requests[0]?.send.enqueue(refusal("cursor_ahead"));
      requests[0]?.send.close();
      await expect.poll(() => requests.length).toBe(2);
      expect(requests[1]?.body).toBe("{}");
      requests[1]?.send.enqueue(frame({ event: { seq: 1 } }));
      requests[1]?.send.enqueue(frame({ heartbeat: {} }));
      requests[1]?.send.enqueue(frame({ caughtUp: { lastSeq: "2" } }));
      await expect.poll(() => events.status().connected).toBe(true);
      expect(malformed).toHaveBeenCalledOnce();
      requests[1]?.send.close();
      await expect.poll(() => requests.length).toBe(3);
      expect(requests[2]?.body).toContain('"2"');
    } finally {
      events.stop();
    }
  });
});
