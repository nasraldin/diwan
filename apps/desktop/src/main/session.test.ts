import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MemoryKeyProtector } from "../../test/helpers.js";
import { OwnerSession } from "./session.js";

const secret = (prefix: string, fill: string) => `${prefix}_${fill.repeat(43)}`;
const DEVICE = { deviceId: "6f1c2b9e-1a2b-4c3d-8e9f-0a1b2c3d4e5f", deviceKey: secret("dwd", "k") };
const A = { url: "http://127.0.0.1:4310", place: "https://a.example.ts.net" };
const B = { url: "http://127.0.0.1:4411", place: "https://b.example.ts.net" };

const tokens = (fill: string) => ({
  accessToken: secret("dwa", fill),
  accessExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  refreshToken: secret("dwr", fill),
  refreshExpiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
});

/** A session whose saved file belongs to place A, and every request it sends. */
async function setup() {
  const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
  const protector = new MemoryKeyProtector();
  const sent: { url: string; body: string }[] = [];
  const session = new OwnerSession({
    dataDir,
    protector,
    device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
    onChange: () => undefined,
    fetch: (input, init) => {
      sent.push({
        url: input instanceof Request ? input.url : input.toString(),
        body: typeof init?.body === "string" ? init.body : "",
      });
      return Promise.resolve(Response.json(tokens("n")));
    },
  });
  const saved = await protector.encrypt(
    JSON.stringify({
      version: 1,
      credential: DEVICE,
      refreshToken: secret("dwr", "a"),
      ownerName: "Nasr",
      place: A.place,
    }),
  );
  const { writeFile } = await import("node:fs/promises");
  await writeFile(join(dataDir, "session.bin"), saved);
  return { session, sent, dataDir, protector };
}

describe("OwnerSession places", () => {
  it("keeps sign-in on the selected local socket until switching to a remote server", async () => {
    const { session, sent, dataDir } = await setup();
    session.setLocalSocket(join(dataDir, "offline.sock"));
    await session.setServer(A.url, "this_mac");
    const offline = await session.signInWithPassword("test password");
    expect(offline.ok).toBe(false);
    expect(sent).toHaveLength(0);

    session.setLocalSocket(null);
    await session.setServer(B.url, B.place);
    await session.signInWithPassword("test password");
    expect(sent.map(({ url }) => new URL(url).origin)).toEqual([B.url]);
  });

  it("never sends place A's tokens or device key to place B, even through no place (A → none → B)", async () => {
    const { session, sent } = await setup();
    await session.setServer(A.url, A.place);
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
    await session.signOut();
    // Connections.reset (A1 "I already have a server" / A2 "Use a different server"): no place.
    await session.setServer(null, null);
    sent.length = 0;
    await session.setServer(B.url, B.place);
    await session.signInWithPassword("whatever it is");
    const toB = sent.filter((request) => request.url.startsWith(B.url));
    expect(toB.length).toBeGreaterThan(0);
    for (const request of toB) {
      expect(request.body).not.toContain(DEVICE.deviceKey);
      expect(request.body).not.toContain(secret("dwr", "a"));
    }
    expect(JSON.parse(toB.at(-1)?.body ?? "{}")).toMatchObject({ credential: null });
  });

  it("forgets place A's name and device when the saved file is A's and the session starts at B", async () => {
    const { session, sent } = await setup();
    await session.setServer(B.url, B.place);
    expect(session.state()).toEqual({
      status: "signed_out",
      reason: null,
      ownerName: null,
      passkeyHere: false,
      localUnlock: false,
    });
    expect(sent).toEqual([]);
  });

  it("keeps the remembered device when it comes back to the same place (A → none → A)", async () => {
    const { session, sent, dataDir, protector } = await setup();
    await session.setServer(A.url, A.place);
    await session.signOut();
    await session.setServer(null, null);
    await session.setServer(A.url, A.place);
    expect(session.state()).toEqual({
      status: "signed_out",
      reason: null,
      ownerName: "Nasr",
      passkeyHere: false,
      localUnlock: false,
    });
    sent.length = 0;
    await session.signInWithPassword("whatever it is");
    expect(JSON.parse(sent.at(-1)?.body ?? "{}")).toMatchObject({ credential: DEVICE });
    const file = await protector.decrypt(await readFile(join(dataDir, "session.bin")));
    expect(JSON.parse(file.plainText)).toMatchObject({ place: A.place });
  });
});

describe("OwnerSession place changes during a refresh (S1)", () => {
  it("never lets A's refresh, finishing after a move to B, bring A's credential or tokens to B", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const protector = new MemoryKeyProtector();
    const sent: { url: string; body: string; authorization: string }[] = [];
    let releaseRefresh: () => void = () => undefined;
    const refreshHeld = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    const session = new OwnerSession({
      dataDir,
      protector,
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      fetch: async (input, init) => {
        const url = input instanceof Request ? input.url : input.toString();
        const headers = new Headers(init?.headers);
        sent.push({
          url,
          body: typeof init?.body === "string" ? init.body : "",
          authorization: headers.get("authorization") ?? "",
        });
        // A's refresh is slow: it answers only after the session moved to B.
        if (url.startsWith(A.url)) await refreshHeld;
        return Response.json(tokens(url.startsWith(A.url) ? "a" : "n"));
      },
    });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      join(dataDir, "session.bin"),
      await protector.encrypt(
        JSON.stringify({
          version: 1,
          credential: DEVICE,
          refreshToken: secret("dwr", "s"),
          ownerName: "Nasr",
          place: A.place,
        }),
      ),
    );

    const atA = session.setServer(A.url, A.place);
    // Let A's refresh go out, then move to B while it is still in flight.
    await new Promise((resolve) => setTimeout(resolve, 10));
    const atB = session.setServer(B.url, B.place);
    releaseRefresh();
    await Promise.all([atA, atB]);

    expect(session.state()).toEqual({
      status: "signed_out",
      reason: null,
      ownerName: null,
      passkeyHere: false,
      localUnlock: false,
    });
    await session.signInWithPassword("whatever it is");
    const toB = sent.filter((request) => request.url.startsWith(B.url));
    expect(toB.length).toBeGreaterThan(0);
    for (const request of toB) {
      expect(request.body).not.toContain(DEVICE.deviceKey);
      expect(request.authorization).not.toContain(secret("dwa", "a"));
    }
    expect(await session.accessToken()).toBeNull();
    const file = await readFile(join(dataDir, "session.bin")).catch(() => null);
    if (file !== null) {
      const saved = JSON.parse((await protector.decrypt(file)).plainText) as { place: string };
      expect(saved.place).not.toBe(A.place);
    }
  });
});

describe("createOwner after a lost answer (S5)", () => {
  const now = new Date().toISOString();
  const signInResult = {
    owner: {
      id: "0c4f6a7e-1b2c-4d3e-8f90-123456789abc",
      fullName: "Nasr Aldin",
      preferredName: "Nasr",
      email: "nasr@example.com",
      passkeys: [],
      timezone: "Asia/Dubai",
      workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
      updatePreference: "balanced",
      createdAt: now,
      twoStepEnabled: false,
    },
    device: {
      id: DEVICE.deviceId,
      name: "Mac",
      platform: "macos",
      locale: "en",
      lastSeenAt: now,
      revokedAt: null,
      createdAt: now,
      confirmedAt: now,
    },
    session: {
      id: "5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b",
      deviceId: DEVICE.deviceId,
      createdAt: now,
      lastActiveAt: now,
      authenticatedAt: now,
      expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      idleLockMinutes: 30,
    },
    tokens: tokens("r"),
    deviceKey: DEVICE.deviceKey,
    recoveryCodesLeft: 10,
  };
  const CODES = Array.from({ length: 10 }, (_, index) =>
    `ABCDE-${String(10000 + index)}`.replace(/1/g, "Q"),
  );

  async function owned(
    password: string,
    hooks: Partial<
      Pick<
        ConstructorParameters<typeof OwnerSession>[0],
        "onOwnerCreated" | "onCreating" | "onCreateRefused"
      >
    > = {},
  ) {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const paths: string[] = [];
    let creates = 0;
    const session = new OwnerSession({
      ...hooks,
      dataDir,
      protector: new MemoryKeyProtector(),
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      fetch: (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        paths.push(url.pathname);
        const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
          password?: string;
        };
        if (url.pathname === "/v1/owner") {
          creates += 1;
          // The first try was created on the server, but its answer never arrived.
          if (creates === 1) return Promise.reject(new TypeError("fetch failed"));
          return Promise.resolve(
            Response.json(
              { code: "owner_exists", issues: [], retryAfterSeconds: null },
              { status: 409 },
            ),
          );
        }
        if (url.pathname === "/v1/auth/sign-in/password") {
          return Promise.resolve(
            body.password === password
              ? Response.json(signInResult)
              : Response.json(
                  { code: "unauthorized", issues: [], retryAfterSeconds: null },
                  { status: 401 },
                ),
          );
        }
        if (url.pathname === "/v1/auth/recovery-codes") {
          return Promise.resolve(Response.json({ codes: CODES }));
        }
        return Promise.resolve(Response.json({}, { status: 404 }));
      },
    });
    await session.setServer(A.url, "this_mac");
    return { session, paths };
  }

  const input = {
    fullName: "Nasr Aldin",
    preferredName: "Nasr",
    email: "nasr@example.com",
    password: "correct horse battery staple",
    timezone: "Asia/Dubai",
  };

  it("signs in with the same password and hands out new codes when the owner it created already exists", async () => {
    const { session, paths } = await owned(input.password);
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({
      ok: false,
      code: "unavailable",
    });
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toEqual({
      ok: true,
      recoveryCodes: CODES,
    });
    expect(paths).toEqual([
      "/v1/owner",
      "/v1/owner",
      "/v1/auth/sign-in/password",
      "/v1/auth/recovery-codes",
    ]);
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
  });

  it("records 'created here' before replacing the codes, and stops if it cannot (R4-2)", async () => {
    const order: string[] = [];
    const { session, paths } = await owned(input.password, {
      onOwnerCreated: () => {
        order.push(`record after ${String(paths.length)} requests`);
        return Promise.reject(new Error("disk full"));
      },
    });
    await session.createOwner(input, "ABCD-EFGH-JKMN");
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({
      ok: false,
      code: "internal",
    });
    // Tried to record before any codes were replaced, then stopped: no new codes, no session.
    expect(paths).not.toContain("/v1/auth/recovery-codes");
    expect(order).toEqual(["record after 3 requests"]);
    expect(session.state()).toMatchObject({ status: "signed_out" });
  });

  it("notes the intent to create before the request goes out (R4-3)", async () => {
    const events: string[] = [];
    const { session, paths } = await owned(input.password, {
      onCreating: () => {
        events.push(`intent before ${String(paths.length)} requests`);
        return Promise.resolve();
      },
    });
    await session.createOwner(input, "ABCD-EFGH-JKMN");
    expect(events).toEqual(["intent before 0 requests"]);
  });

  it("keeps the creating intent when the retry after a lost answer has another password", async () => {
    const cleared: string[] = [];
    const { session } = await owned(input.password, {
      onCreateRefused: (place) => {
        cleared.push(place);
        return Promise.resolve();
      },
    });
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({
      code: "unavailable",
    });
    // The owner may be ours (the lost request may have committed): ask for the earlier password.
    expect(
      await session.createOwner(
        { ...input, password: "a different long passphrase" },
        "ABCD-EFGH-JKMN",
      ),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    expect(cleared).toEqual([]);
    // The password used before still recovers it.
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({ ok: true });
  });

  it("after a lost answer, a password that does not sign in is refused, not called someone else's", async () => {
    // Without the lost answer this is plain owner_exists (real-server test "other device").
    const { session } = await owned("another owner's password");
    await session.createOwner(input, "ABCD-EFGH-JKMN");
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });
});

describe("a refresh whose save is still running when the session moves (N1)", () => {
  it("never sends A's access token to B", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const base = new MemoryKeyProtector();
    let holdSave: Promise<void> | null = null;
    let releaseSave: () => void = () => undefined;
    const protector = {
      isAvailable: () => base.isAvailable(),
      decrypt: (data: Buffer) => base.decrypt(data),
      encrypt: async (text: string) => {
        if (holdSave !== null) await holdSave;
        return base.encrypt(text);
      },
    };
    const sent: { url: string; authorization: string }[] = [];
    let ownerCalls = 0;
    const session = new OwnerSession({
      dataDir,
      protector,
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      fetch: (input, init) => {
        const url = input instanceof Request ? input.url : input.toString();
        sent.push({ url, authorization: new Headers(init?.headers).get("authorization") ?? "" });
        if (url.endsWith("/v1/owner") && url.startsWith(A.url)) {
          ownerCalls += 1;
          // The first owner call finds an expired access token: refresh, then retry.
          if (ownerCalls === 1) {
            return Promise.resolve(
              Response.json(
                { code: "unauthorized", issues: [], retryAfterSeconds: null },
                { status: 401 },
              ),
            );
          }
        }
        return Promise.resolve(Response.json(tokens(url.startsWith(A.url) ? "a" : "n")));
      },
    });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      join(dataDir, "session.bin"),
      await base.encrypt(
        JSON.stringify({
          version: 1,
          credential: DEVICE,
          refreshToken: secret("dwr", "s"),
          ownerName: "Nasr",
          place: A.place,
        }),
      ),
    );
    await session.setServer(A.url, A.place);
    sent.length = 0;
    // The next refresh's save waits; meanwhile the session moves to B.
    holdSave = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    const { getOwner } = await import("@diwan/contracts");
    const calling = session.call(getOwner, {});
    await new Promise((resolve) => setTimeout(resolve, 10));
    const moving = session.setServer(B.url, B.place);
    holdSave = null;
    releaseSave();
    await Promise.all([calling, moving]);
    await session.call(getOwner, {});
    for (const request of sent.filter((each) => each.url.startsWith(B.url))) {
      expect(request.authorization).not.toContain(secret("dwa", "a"));
    }
    expect(await session.accessToken()).toBeNull();
  });
});

describe("createOwner records 'created here' before it answers (R3-1)", () => {
  const created = {
    owner: {
      id: "0c4f6a7e-1b2c-4d3e-8f90-123456789abc",
      fullName: "Nasr Aldin",
      preferredName: "Nasr",
      email: "nasr@example.com",
      passkeys: [],
      timezone: "Asia/Dubai",
      workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
      updatePreference: "balanced",
      createdAt: new Date().toISOString(),
      twoStepEnabled: false,
    },
    device: {
      id: DEVICE.deviceId,
      name: "Mac",
      platform: "macos",
      locale: "en",
      lastSeenAt: new Date().toISOString(),
      revokedAt: null,
      createdAt: new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
    },
    session: {
      id: "5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b",
      deviceId: DEVICE.deviceId,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      authenticatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      idleLockMinutes: 30,
    },
    tokens: tokens("c"),
    deviceKey: DEVICE.deviceKey,
    recoveryCodesLeft: 10,
    recoveryCodes: { codes: Array.from({ length: 10 }, () => "ABCDE-FGHJK") },
  };
  const input = {
    fullName: "Nasr Aldin",
    preferredName: "Nasr",
    email: "nasr@example.com",
    password: "correct horse battery staple",
    timezone: "Asia/Dubai",
  };

  async function make(record: (place: string) => Promise<void>) {
    const session = new OwnerSession({
      dataDir: await mkdtemp(join(tmpdir(), "diwan-session-")),
      protector: new MemoryKeyProtector(),
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      onOwnerCreated: record,
      fetch: () => Promise.resolve(Response.json(created, { status: 201 })),
    });
    await session.setServer(A.url, "this_mac");
    return session;
  }

  it("sends no password or setup code when the transport rule refuses the server now", async () => {
    // A2 passed while Tailscale ran; it stopped before B1. Nothing may leave on plain http.
    const tailnet = "http://100.101.102.103:4100";
    const sent: string[] = [];
    let allowed = false;
    const checked: string[] = [];
    const session = new OwnerSession({
      dataDir: await mkdtemp(join(tmpdir(), "diwan-session-")),
      protector: new MemoryKeyProtector(),
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      transport: (url) => {
        checked.push(url);
        return allowed ? Promise.resolve() : Promise.reject(new Error("Tailscale is not running"));
      },
      fetch: (request) => {
        sent.push(request instanceof Request ? request.url : request.toString());
        return Promise.resolve(Response.json(created, { status: 201 }));
      },
    });
    await session.setServer(tailnet, tailnet);
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({
      ok: false,
      code: "unavailable",
    });
    expect(sent).toEqual([]);
    allowed = true;
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({ ok: true });
    expect(sent).toEqual([`${tailnet}/v1/owner`]);
    expect(checked.every((url) => url === tailnet)).toBe(true);
  });

  it("writes the record for this place before answering ok", async () => {
    const recorded: string[] = [];
    const session = await make(async (place) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      recorded.push(place);
    });
    const outcome = await session.createOwner(input, null);
    expect(outcome).toMatchObject({ ok: true });
    expect(recorded).toEqual(["this_mac"]);
  });

  it("fails visibly, without keeping the session, when the record cannot be written", async () => {
    const session = await make(() => Promise.reject(new Error("disk full")));
    expect(await session.createOwner(input, null)).toMatchObject({ ok: false, code: "internal" });
    expect(session.state()).toMatchObject({ status: "signed_out" });
  });
});

describe("a 401 whose refresh or retry ends after the session moved (N1)", () => {
  /**
   * A session signed in at A whose first owner call is refused as `unauthorized`. `hold` names
   * the request at A that waits for `release()`: the refresh after that 401, or the retried call.
   */
  async function refusedAtA(options: { hold: "refresh" | "retry" | null; refresh?: number }) {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const protector = new MemoryKeyProtector();
    const states: { status: string; reason?: string | null }[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let ownerCalls = 0;
    let refreshes = 0;
    const session = new OwnerSession({
      dataDir,
      protector,
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: (state) => states.push(state),
      fetch: async (input) => {
        const url = input instanceof Request ? input.url : input.toString();
        if (url.startsWith(A.url) && url.endsWith("/v1/auth/refresh")) {
          refreshes += 1;
          // The first refresh gets the call its access token; the second is the one after the 401.
          if (refreshes === 1) return Response.json(tokens("a"));
          if (options.hold === "refresh") await held;
          if (options.refresh !== undefined && options.refresh !== 200) {
            return Response.json(
              { code: "internal", issues: [], retryAfterSeconds: null },
              {
                status: options.refresh,
              },
            );
          }
          return Response.json(tokens("r"));
        }
        if (url.startsWith(A.url) && url.endsWith("/v1/owner")) {
          ownerCalls += 1;
          if (ownerCalls === 1) {
            return Response.json(
              { code: "unauthorized", issues: [], retryAfterSeconds: null },
              { status: 401 },
            );
          }
          if (options.hold === "retry") await held;
          return Response.json(
            { code: "unauthorized", issues: [], retryAfterSeconds: null },
            { status: 401 },
          );
        }
        return Response.json(tokens("n"));
      },
    });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      join(dataDir, "session.bin"),
      await protector.encrypt(
        JSON.stringify({
          version: 1,
          credential: DEVICE,
          refreshToken: secret("dwr", "s"),
          ownerName: "Nasr",
          place: A.place,
        }),
      ),
    );
    await session.setServer(A.url, A.place);
    const { getOwner } = await import("@diwan/contracts");
    return { session, states, release, getOwner, dataDir, protector };
  }

  for (const hold of ["refresh", "retry"] as const) {
    it(`a ${hold} that ends after the move refuses only that call, and never signs B out as expired`, async () => {
      const { session, states, release, getOwner } = await refusedAtA({ hold });
      const calling = session.call(getOwner, {});
      await new Promise((resolve) => setTimeout(resolve, 20));
      // The move starts while the held request is still in flight at A.
      const moving = session.setServer(B.url, B.place);
      await new Promise((resolve) => setTimeout(resolve, 20));
      release();
      const [answer] = await Promise.all([calling, moving]);
      expect(answer.status).toBe(401);
      // B is where the move left it: signed out with no reason, never "expired" by A's call.
      expect(states.at(-1)).toMatchObject({ status: "signed_out", reason: null });
      expect(states.some((state) => state.reason === "expired")).toBe(false);
    });
  }

  it("keeps the session when the refresh fails on the server (5xx), for the next call", async () => {
    const { session, states, getOwner, dataDir, protector } = await refusedAtA({
      hold: null,
      refresh: 503,
    });
    const before = states.length;
    const answer = await session.call(getOwner, {});
    expect(answer.status).toBe(401);
    expect(states.slice(before)).toEqual([]);
    const saved = JSON.parse(
      (await protector.decrypt(await readFile(join(dataDir, "session.bin")))).plainText,
    ) as { refreshToken: string | null };
    // The token the first refresh rotated to is still saved: the session was kept.
    expect(saved.refreshToken).toBe(secret("dwr", "a"));
  });

  it("signs out as expired when the refresh after the 401 is refused", async () => {
    const { session, states, getOwner, dataDir, protector } = await refusedAtA({
      hold: null,
      refresh: 401,
    });
    const answer = await session.call(getOwner, {});
    expect(answer.status).toBe(401);
    expect(states.at(-1)).toMatchObject({ status: "signed_out", reason: "expired" });
    const saved = JSON.parse(
      (await protector.decrypt(await readFile(join(dataDir, "session.bin")))).plainText,
    ) as { refreshToken: string | null };
    expect(saved.refreshToken).toBeNull();
  });

  it("still signs out when the retry after a successful refresh is refused again", async () => {
    const { session, states, getOwner } = await refusedAtA({ hold: null });
    const answer = await session.call(getOwner, {});
    expect(answer.status).toBe(401);
    expect(states.at(-1)).toMatchObject({ status: "signed_out", reason: "expired" });
  });
});

describe("quick-start local unlock after Sign out", () => {
  const passphrase = "quick-start-generated-passphrase";
  const created = {
    owner: {
      id: "0c4f6a7e-1b2c-4d3e-8f90-123456789abc",
      fullName: "Nasr",
      preferredName: "Nasr",
      email: "nasr@diwan.local",
      passkeys: [],
      timezone: "Asia/Dubai",
      workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
      updatePreference: "balanced",
      createdAt: new Date().toISOString(),
      twoStepEnabled: false,
    },
    device: {
      id: DEVICE.deviceId,
      name: "Mac",
      platform: "macos",
      locale: "en",
      lastSeenAt: new Date().toISOString(),
      revokedAt: null,
      createdAt: new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
    },
    session: {
      id: "5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b",
      deviceId: DEVICE.deviceId,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      authenticatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      idleLockMinutes: 30,
    },
    tokens: tokens("q"),
    deviceKey: DEVICE.deviceKey,
    recoveryCodesLeft: 10,
    recoveryCodes: { codes: Array.from({ length: 10 }, () => "ABCDE-FGHJK") },
  };

  async function quickStartSession() {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const protector = new MemoryKeyProtector();
    const passwords: string[] = [];
    const session = new OwnerSession({
      dataDir,
      protector,
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      fetch: (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
          password?: string;
          rememberLocalUnlock?: boolean;
        };
        if (url.pathname === "/v1/owner") {
          expect(body.rememberLocalUnlock).toBeUndefined();
          passwords.push(body.password ?? "");
          return Promise.resolve(Response.json(created, { status: 201 }));
        }
        if (url.pathname === "/v1/auth/sign-in/password") {
          passwords.push(body.password ?? "");
          return Promise.resolve(
            body.password === passphrase
              ? Response.json({
                  ...created,
                  tokens: tokens("u"),
                  recoveryCodes: undefined,
                })
              : Response.json(
                  { code: "unauthorized", issues: [], retryAfterSeconds: null },
                  { status: 401 },
                ),
          );
        }
        if (url.pathname === "/v1/auth/sign-out") {
          return Promise.resolve(Response.json(created.session));
        }
        return Promise.resolve(Response.json({}, { status: 404 }));
      },
    });
    await session.setServer(A.url, "this_mac");
    return { session, passwords, dataDir, protector };
  }

  it("remembers a quick-start secret, signs out with localUnlock, and Continues without a typed password", async () => {
    const { session, passwords, dataDir, protector } = await quickStartSession();
    expect(
      await session.createOwner(
        {
          fullName: "Nasr",
          preferredName: "Nasr",
          email: "nasr@diwan.local",
          password: passphrase,
          timezone: "Asia/Dubai",
          rememberLocalUnlock: true,
        },
        null,
      ),
    ).toMatchObject({ ok: true });
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });

    await session.signOut();
    expect(session.state()).toEqual({
      status: "signed_out",
      reason: null,
      ownerName: "Nasr",
      passkeyHere: false,
      localUnlock: true,
    });
    const saved = JSON.parse(
      (await protector.decrypt(await readFile(join(dataDir, "session.bin")))).plainText,
    ) as { localUnlockSecret: string | null; refreshToken: string | null };
    expect(saved.refreshToken).toBeNull();
    expect(saved.localUnlockSecret).toBe(passphrase);

    expect(await session.continueLocalUnlock()).toEqual({ ok: true });
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
    expect(passwords).toEqual([passphrase, passphrase]);
  });

  it("does not offer local unlock when the owner chose the password", async () => {
    const { session } = await quickStartSession();
    expect(
      await session.createOwner(
        {
          fullName: "Nasr",
          preferredName: "Nasr",
          email: "nasr@diwan.local",
          password: passphrase,
          timezone: "Asia/Dubai",
        },
        null,
      ),
    ).toMatchObject({ ok: true });
    await session.signOut();
    expect(session.state()).toMatchObject({ localUnlock: false });
    expect(await session.continueLocalUnlock()).toEqual({
      ok: false,
      code: "unauthorized",
      retryAfterSeconds: null,
    });
  });
});
