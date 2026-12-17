import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { randomUUID } from "node:crypto";
import { OwnerSession } from "./session.js";

// Only an opaque handle reaches disk. Each test owns its in-memory vault.
class MemoryKeyProtector {
  private readonly records = new Map<string, string>();
  isAvailable() {
    return Promise.resolve(true);
  }
  encrypt(plain: string) {
    const id = randomUUID();
    this.records.set(id, plain);
    return Promise.resolve(Buffer.from(id));
  }
  decrypt(handle: Buffer) {
    const plainText = this.records.get(handle.toString());
    if (!plainText) throw new Error("unknown handle");
    return Promise.resolve({ plainText, shouldReEncrypt: false });
  }
}
function problem(status: number, code: string) {
  const value = Buffer.concat([Buffer.from([10, code.length]), Buffer.from(code)]).toString(
    "base64",
  );
  return Response.json(
    {
      code: status === 401 ? "unauthenticated" : status === 409 ? "already_exists" : "internal",
      details: [{ type: "app.domain.v1.ApiError", value }],
    },
    { status },
  );
}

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
    transport: () => Promise.resolve(),
    dataDir,
    protector,
    device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
    onChange: () => undefined,
    fetch: (input, init) => {
      sent.push({
        url: input instanceof Request ? input.url : input.toString(),
        body: typeof init?.body === "string" ? init.body : "",
      });
      return Promise.resolve(Response.json({ tokens: tokens("n") }));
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
    expect(JSON.parse(toB.at(-1)?.body ?? "{}")).not.toHaveProperty("credential");
  });

  it("forgets place A's name and device when the saved file is A's and the session starts at B", async () => {
    const { session, sent } = await setup();
    await session.setServer(B.url, B.place);
    expect(session.state()).toEqual({
      status: "signed_out",
      reason: null,
      ownerName: null,
      passkeyHere: false,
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
      transport: () => Promise.resolve(),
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
        return Response.json({ tokens: tokens(url.startsWith(A.url) ? "a" : "n") });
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
      transport: () => Promise.resolve(),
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
        if (url.pathname === "/app.auth.v1.AuthService/CreateFirstAccount") {
          creates += 1;
          // The first try was created on the server, but its answer never arrived.
          if (creates === 1) return Promise.reject(new TypeError("fetch failed"));
          return Promise.resolve(problem(409, "owner_exists"));
        }
        if (url.pathname === "/app.owner.v1.OwnerService/GetOwner")
          return Promise.resolve(Response.json({ owner: signInResult.owner }));
        if (url.pathname === "/app.auth.v1.AuthService/SignInWithPassword") {
          return Promise.resolve(
            body.password === password
              ? Response.json({ signIn: { ...DEVICE, tokens: signInResult.tokens } })
              : problem(401, "unauthorized"),
          );
        }
        if (url.pathname === "/app.auth.v1.AuthService/RegenerateRecoveryCodes") {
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
      "/app.auth.v1.AuthService/CreateFirstAccount",
      "/app.auth.v1.AuthService/CreateFirstAccount",
      "/app.auth.v1.AuthService/SignInWithPassword",
      "/app.owner.v1.OwnerService/GetOwner",
      "/app.auth.v1.AuthService/RegenerateRecoveryCodes",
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
    expect(paths).not.toContain("/app.auth.v1.AuthService/RegenerateRecoveryCodes");
    expect(order).toEqual(["record after 4 requests"]);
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
      transport: () => Promise.resolve(),
      dataDir,
      protector,
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      fetch: (input, init) => {
        const url = input instanceof Request ? input.url : input.toString();
        sent.push({ url, authorization: new Headers(init?.headers).get("authorization") ?? "" });
        if (url.endsWith("/app.owner.v1.OwnerService/GetOwner") && url.startsWith(A.url)) {
          ownerCalls += 1;
          // The first owner call finds an expired access token: refresh, then retry.
          if (ownerCalls === 1) {
            return Promise.resolve(problem(401, "unauthorized"));
          }
        }
        return Promise.resolve(
          Response.json({ tokens: tokens(url.startsWith(A.url) ? "a" : "n") }),
        );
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

  function requestUrl(request: Parameters<typeof fetch>[0]) {
    return request instanceof Request ? request.url : request.toString();
  }
  function createdResponse(request: Parameters<typeof fetch>[0]) {
    const url = requestUrl(request);
    return Response.json(
      url.endsWith("/GetOwner")
        ? { owner: created.owner }
        : {
            signIn: {
              ...DEVICE,
              tokens: created.tokens,
              recoveryCodes: created.recoveryCodes.codes,
            },
          },
    );
  }
  async function make(
    record: (place: string) => Promise<void>,
    send: typeof fetch = (request) => Promise.resolve(createdResponse(request)),
    vault?: { dataDir: string; protector: MemoryKeyProtector },
  ) {
    const session = new OwnerSession({
      transport: () => Promise.resolve(),
      dataDir: vault?.dataDir ?? (await mkdtemp(join(tmpdir(), "diwan-session-"))),
      protector: vault?.protector ?? new MemoryKeyProtector(),
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      onOwnerCreated: record,
      fetch: send,
    });
    await session.setServer(A.url, "this_mac");
    return session;
  }

  it("saves the session before retrying a profile read without spending another recovery code", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const protector = new MemoryKeyProtector();
    let attempts = 0;
    let reads = 0;
    let saved = false;
    const session = await make(
      () => Promise.resolve(),
      async (request) => {
        if (requestUrl(request).endsWith("/SignInWithRecoveryCode")) attempts++;
        if (requestUrl(request).endsWith("/GetOwner") && ++reads === 1) {
          const file = await readFile(join(dataDir, "session.bin"));
          saved = (await protector.decrypt(file)).plainText.includes(created.tokens.refreshToken);
          throw new TypeError("offline");
        }
        return createdResponse(request);
      },
      { dataDir, protector },
    );
    expect(await session.signInWithRecoveryCode("ABCDE-FGHJK")).toEqual({ ok: true });
    expect(saved).toBe(true);
    expect(attempts).toBe(1);
    expect(reads).toBe(2);
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
  });

  it("returns the original recovery codes during a profile outage and restores the session after restart", async () => {
    const vault = {
      dataDir: await mkdtemp(join(tmpdir(), "diwan-session-")),
      protector: new MemoryKeyProtector(),
    };
    const session = await make(
      () => Promise.resolve(),
      (request) =>
        requestUrl(request).endsWith("/GetOwner")
          ? Promise.reject(new TypeError("offline"))
          : Promise.resolve(createdResponse(request)),
      vault,
    );
    expect(await session.createOwner(input, null)).toEqual({
      ok: true,
      recoveryCodes: created.recoveryCodes.codes,
    });
    expect(session.state()).toEqual({ status: "signed_in", ownerName: input.preferredName });
    const calls: string[] = [];
    const restored = await make(
      () => Promise.resolve(),
      (request) => {
        calls.push(requestUrl(request).split("/").at(-1) ?? "");
        return Promise.resolve(
          requestUrl(request).endsWith("/Refresh")
            ? Response.json({ tokens: tokens("r") })
            : createdResponse(request),
        );
      },
      vault,
    );
    expect(calls).toEqual(["Refresh", "GetOwner"]);
    expect(restored.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
  });

  it("does not revive a locked session on a profile read", async () => {
    const session = await make(
      () => Promise.resolve(),
      (request) =>
        Promise.resolve(
          requestUrl(request).endsWith("/GetOwner")
            ? problem(401, "session_locked")
            : createdResponse(request),
        ),
    );
    expect(await session.signInWithPassword(input.password)).toMatchObject({ ok: false });
    expect(session.state()).toMatchObject({ status: "signed_out", reason: "locked" });
    expect(await session.accessToken()).toBeNull();
  });

  it("does not retry the profile on a different server after moving", async () => {
    const requests: string[] = [];
    const session = await make(
      () => Promise.resolve(),
      async (request) => {
        const url = requestUrl(request);
        requests.push(url);
        if (url.endsWith("/GetOwner")) {
          await session.setServer(B.url, B.place);
          throw new TypeError("offline");
        }
        return createdResponse(request);
      },
    );
    expect(await session.signInWithRecoveryCode("ABCDE-FGHJK")).toMatchObject({ ok: false });
    expect(requests).toHaveLength(2);
    expect(requests.every((url) => url.startsWith(A.url))).toBe(true);
    expect(await session.accessToken()).toBeNull();
  });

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
        return Promise.resolve(createdResponse(request));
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
    expect(sent).toEqual([
      `${tailnet}/app.auth.v1.AuthService/CreateFirstAccount`,
      `${tailnet}/app.owner.v1.OwnerService/GetOwner`,
    ]);
    expect(checked.every((url) => url === tailnet)).toBe(true);
  });

  it("keeps challenge IDs and credentials private and consumes each challenge once", async () => {
    const challengeId = randomUUID();
    const assertion = {
      id: "dGVzdA",
      rawId: "dGVzdA",
      clientExtensionResults: {},
      type: "public-key" as const,
      response: { clientDataJSON: "YQ", authenticatorData: "YQ", signature: "YQ" },
    };
    const registration = {
      ...assertion,
      response: { clientDataJSON: "YQ", attestationObject: "YQ" },
    };
    const options = { challenge: "dGVzdA" };
    const register = {
      ...options,
      rp: { name: "Diwan" },
      user: { id: "YQ", name: "Owner", displayName: "Owner" },
      pubKeyCredParams: [{ alg: -7, type: "public-key" }],
    };
    const challenges: unknown[] = [];
    const session = await make(
      () => Promise.resolve(),
      (request, init) => {
        const url = request instanceof Request ? request.url : request.toString();
        if (url.endsWith("Options"))
          return Promise.resolve(
            Response.json({
              challenge: {
                challengeId,
                options: url.includes("Registration") ? register : options,
              },
            }),
          );
        if (url.endsWith("Passkey")) {
          const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
            challengeId: unknown;
          };
          challenges.push(body.challengeId);
        }
        if (url.endsWith("/AddPasskey"))
          return Promise.resolve(
            Response.json({
              passkey: {
                id: "YQ",
                name: "Mac",
                publicKey: "YQ",
                deviceType: "singleDevice",
                createdAt: new Date().toISOString(),
              },
            }),
          );
        return Promise.resolve(createdResponse(request));
      },
    );
    expect(await session.passkeySignInOptions()).toEqual({ ok: true, options });
    expect(await session.signInWithPasskey(assertion)).toEqual({ ok: true });
    expect(await session.signInWithPasskey(assertion)).toMatchObject({
      ok: false,
      code: "bad_request",
    });
    expect(await session.accessToken(B.url)).toBeNull();
    expect(await session.passkeyRegistrationOptions()).toEqual({ ok: true, options: register });
    expect(await session.addPasskey(registration)).toEqual({ ok: true });
    expect(await session.addPasskey(registration)).toMatchObject({
      ok: false,
      code: "bad_request",
    });
    expect(challenges).toEqual([challengeId, challengeId]);
  });

  it("writes the record for this place before answering ok", async () => {
    const recorded: string[] = [];
    const session = await make(async (place) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      recorded.push(place);
    });
    const outcome = await session.createOwner(input, null);
    expect(outcome).toEqual({ ok: true, recoveryCodes: created.recoveryCodes.codes });
    expect(session.state()).toEqual({
      status: "signed_in",
      ownerName: created.owner.preferredName,
    });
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
      transport: () => Promise.resolve(),
      dataDir,
      protector,
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: (state) => states.push(state),
      fetch: async (input) => {
        const url = input instanceof Request ? input.url : input.toString();
        if (url.startsWith(A.url) && url.endsWith("/app.auth.v1.AuthService/Refresh")) {
          refreshes += 1;
          // The first refresh gets the call its access token; the second is the one after the 401.
          if (refreshes === 1) return Response.json({ tokens: tokens("a") });
          if (options.hold === "refresh") await held;
          if (options.refresh !== undefined && options.refresh !== 200) {
            return problem(options.refresh, "internal");
          }
          return Response.json({ tokens: tokens("r") });
        }
        if (url.startsWith(A.url) && url.endsWith("/app.owner.v1.OwnerService/GetOwner")) {
          ownerCalls += 1;
          if (ownerCalls === 1) {
            return problem(401, "unauthorized");
          }
          if (options.hold === "retry") await held;
          return problem(401, "unauthorized");
        }
        return Response.json({ tokens: tokens("n") });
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
