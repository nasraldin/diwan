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
  it("never sends place A's tokens or device key to place B, even through no place (A → none → B)", async () => {
    const { session, sent } = await setup();
    await session.setServer(A.url, A.place);
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
    await session.signOut();
    // Connections.reset (A1 "I already have a Diwan" / A2 "Use a different server"): no place.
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

  async function owned(password: string) {
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-session-"));
    const paths: string[] = [];
    const session = new OwnerSession({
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
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toEqual({
      ok: true,
      recoveryCodes: CODES,
    });
    expect(paths).toEqual(["/v1/owner", "/v1/auth/sign-in/password", "/v1/auth/recovery-codes"]);
    expect(session.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
  });

  it("still says owner_exists when the password is not the owner's (someone else's Diwan)", async () => {
    const { session } = await owned("another owner's password");
    expect(await session.createOwner(input, "ABCD-EFGH-JKMN")).toMatchObject({
      ok: false,
      code: "owner_exists",
    });
  });
});
