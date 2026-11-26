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
  accessToken?: () => Promise<string | null>;
  malformed?: string[];
  connected?: boolean[];
  /** The transport rule's verdict; allowed unless a test says otherwise. */
  allowed?: () => boolean;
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
    fetch: ((url: URL) => {
      probes.push(url.toString());
      return Promise.resolve(new Response(null, { status: options.probeStatus ?? 200 }));
    }) as unknown as typeof fetch,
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
