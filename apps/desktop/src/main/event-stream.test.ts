import { describe, expect, it } from "vitest";

import { EventStream, type StreamCursor } from "./event-stream.js";

/** A WebSocket double: records the URL, and lets the test deliver frames. */
class FakeSocket extends EventTarget {
  static last: FakeSocket | undefined;
  readonly url: URL;
  constructor(url: URL | string) {
    super();
    this.url = new URL(url);
    FakeSocket.last = this;
  }
  frame(data: string): void {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
  close(): void {
    // The stream closes it on stop; nothing to deliver.
  }
}

const SERVER = "http://127.0.0.1:4100";

function stream(options: {
  cursor?: StreamCursor;
  probeStatus?: number;
  probe?: typeof fetch;
  accessToken?: () => Promise<string | null>;
  malformed?: string[];
  connected?: boolean[];
  /** The transport rule's verdict; allowed unless a test says otherwise. */
  allowed?: () => boolean | Promise<boolean>;
}) {
  const probes: string[] = [];
  const events = new EventStream({
    session: {
      accessToken: options.accessToken ?? (() => Promise.resolve("dwa_test")),
      transportAllowed: () => Promise.resolve(options.allowed?.() ?? true),
      ended: () => Promise.resolve(),
    },
    ...(options.allowed === undefined ? {} : { minBackoffMs: 10, maxBackoffMs: 20 }),
    onEvent: () => undefined,
    onConnected: (value) => options.connected?.push(value),
    onMalformed: (detail) => options.malformed?.push(detail),
    webSocket: FakeSocket as unknown as typeof WebSocket,
    fetch:
      options.probe ??
      (((url: URL) => {
        probes.push(url.toString());
        return Promise.resolve(new Response(null, { status: options.probeStatus ?? 200 }));
      }) as unknown as typeof fetch),
    ...(options.cursor === undefined ? {} : { cursor: options.cursor }),
  });
  return { events, probes };
}

async function connected(): Promise<FakeSocket> {
  FakeSocket.last = undefined;
  await expect.poll(() => FakeSocket.last).toBeDefined();
  return FakeSocket.last as unknown as FakeSocket;
}

describe("EventStream (DIW-113 R8)", () => {
  it("sends no token while the transport rule refuses the server, and connects once it passes", async () => {
    let allowed = false;
    const { events, probes } = stream({ allowed: () => allowed });
    FakeSocket.last = undefined;
    events.setServer(SERVER);
    events.start();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(FakeSocket.last).toBeUndefined();
    expect(probes).toEqual([]);
    allowed = true;
    await connected();
    events.stop();
  });

  it("reconnects when an offline token refresh becomes available", async () => {
    let available = false;
    const { events } = stream({
      accessToken: () => Promise.resolve(available ? "dwa_test" : null),
    });
    events.setServer(SERVER);
    events.start();
    available = true;
    try {
      const socket = await connected();
      socket.frame(JSON.stringify({ kind: "caught_up", lastSeq: 0 }));
      expect(events.status().connected).toBe(true);
    } finally {
      events.stop();
    }
  });

  it("logs and ignores a malformed frame, and keeps reading", async () => {
    const malformed: string[] = [];
    const flags: boolean[] = [];
    const { events } = stream({ malformed, connected: flags });
    FakeSocket.last = undefined;
    events.setServer(SERVER);
    events.start();
    const socket = await connected();
    expect(() => {
      socket.frame("{not json");
    }).not.toThrow();
    socket.frame(JSON.stringify({ kind: "nonsense" }));
    expect(malformed).toHaveLength(2);
    socket.frame(JSON.stringify({ kind: "caught_up", lastSeq: 7 }));
    expect(flags.at(-1)).toBe(true);
    events.stop();
  });

  it("starts from the saved cursor instead of reading the whole log, and saves where it is", async () => {
    const saved: number[] = [];
    const cursor: StreamCursor = {
      load: () => Promise.resolve(41),
      save: (_server, seq) => {
        saved.push(seq);
        return Promise.resolve();
      },
    };
    const { events, probes } = stream({ cursor });
    FakeSocket.last = undefined;
    events.setServer(SERVER);
    events.start();
    const socket = await connected();
    expect(probes[0]).toBe(`${SERVER}/v1/events?after=41&limit=1`);
    expect(socket.url.searchParams.get("after")).toBe("41");
    socket.frame(JSON.stringify({ kind: "caught_up", lastSeq: 50 }));
    await expect.poll(() => saved).toEqual([50]);
    events.stop();
  });

  it("keeps the remote connection when a previous local transport finishes starting", async () => {
    const localToken = Promise.withResolvers<string>();
    let requests = 0;
    const { events } = stream({
      accessToken: () => (++requests === 1 ? localToken.promise : Promise.resolve("dwa_test")),
    });
    events.setLocalSocket("unused-local-endpoint");
    events.setServer(SERVER);
    events.start();
    try {
      events.setLocalSocket("unused-local-endpoint");
      expect(requests).toBe(1);
      events.setLocalSocket(null);
      const remote = await connected();
      localToken.resolve("dwa_test");
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(FakeSocket.last).toBe(remote);
      expect(requests).toBe(2);
    } finally {
      events.stop();
    }
  });

  it("discards a transport decision that arrives after switching servers", async () => {
    const pending = Promise.withResolvers<boolean>();
    let checks = 0;
    const { events, probes } = stream({
      allowed: () => (++checks === 1 ? pending.promise : true),
      cursor: { load: () => Promise.resolve(12), save: () => Promise.resolve() },
    });
    events.setServer(SERVER);
    events.start();
    try {
      await expect.poll(() => checks).toBe(1);
      const remote = "https://example.org";
      events.setServer(remote);
      const active = await connected();
      pending.resolve(true);
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(probes).toEqual([`${remote}/v1/events?after=12&limit=1`]);
      expect(active.url.origin).toBe("wss://example.org");
      expect(FakeSocket.last).toBe(active);
    } finally {
      events.stop();
    }
  });

  it("retries a failed cursor probe before joining the stream", async () => {
    let available = false;
    const { events, probes } = stream({
      allowed: () => true,
      cursor: { load: () => Promise.resolve(23), save: () => Promise.resolve() },
      get probeStatus() {
        return available ? 200 : 503;
      },
    });
    FakeSocket.last = undefined;
    events.setServer(SERVER);
    events.start();
    try {
      await expect.poll(() => probes.length).toBeGreaterThan(0);
      expect(FakeSocket.last).toBeUndefined();
      available = true;
      const socket = await connected();
      expect(socket.url.searchParams.get("after")).toBe("23");
    } finally {
      events.stop();
    }
  });

  it("discards a pending cursor load when the same server is stopped and restarted", async () => {
    const oldLoad = Promise.withResolvers<number>();
    let loads = 0;
    const { events, probes } = stream({
      cursor: {
        load: () => (++loads === 1 ? oldLoad.promise : Promise.resolve(17)),
        save: () => Promise.resolve(),
      },
    });
    events.setServer(SERVER);
    events.start();
    try {
      await expect.poll(() => loads).toBe(1);
      events.stop();
      events.start();
      const active = await connected();
      expect(active.url.searchParams.get("after")).toBe("17");
      oldLoad.resolve(41);
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(probes).toEqual([`${SERVER}/v1/events?after=17&limit=1`]);
      expect(FakeSocket.last).toBe(active);
    } finally {
      events.stop();
    }
  });

  it("aborts the old cursor probe and ignores a late HTTP response", async () => {
    const started = Promise.withResolvers<AbortSignal>();
    const response = Promise.withResolvers<Response>();
    const remote = "https://example.org";
    const { events } = stream({
      cursor: {
        load: (server) => Promise.resolve(server === remote ? 0 : 41),
        save: () => Promise.resolve(),
      },
      probe: (_input, init) => {
        if (!init?.signal) throw new Error("missing cursor probe signal");
        started.resolve(init.signal);
        return response.promise;
      },
    });
    events.setServer(SERVER);
    events.start();
    try {
      const signal = await started.promise;
      events.setServer(remote);
      const active = await connected();
      expect(signal.aborted).toBe(true);
      response.resolve(new Response(null));
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(FakeSocket.last).toBe(active);
      expect(active.url.searchParams.get("after")).toBe("0");
    } finally {
      events.stop();
    }
  });

  it("starts from 0 when the saved cursor is past the log's end (the log was reset)", async () => {
    const cursor: StreamCursor = {
      load: () => Promise.resolve(900),
      save: () => Promise.resolve(),
    };
    const { events } = stream({ cursor, probeStatus: 409 });
    FakeSocket.last = undefined;
    events.setServer(SERVER);
    events.start();
    const socket = await connected();
    expect(socket.url.searchParams.get("after")).toBe("0");
    events.stop();
  });
});
