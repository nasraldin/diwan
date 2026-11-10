import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import {
  MemoryKeyProtector,
  emptyDataDir,
  testControlPlane,
  waitForStatus,
} from "../../test/helpers.js";
import { listDevices } from "@diwan/contracts";

import { OwnerSession } from "./session.js";

/**
 * Creating the owner when one already exists, against the real embedded server (Postgres,
 * argon2, recovery codes) (N2 / UI-N3, decision in HANDOFF): new codes are handed out only when
 * this window's own earlier create went unanswered; an owner made elsewhere keeps its codes.
 */
const OWNER = {
  fullName: "Nasr Aldin",
  preferredName: "Nasr",
  email: "nasr@example.com",
  password: "correct horse battery staple",
  timezone: "Asia/Dubai",
};

let controlPlane: EmbeddedControlPlane;
let serverUrl: string;

/** A fresh embedded control plane (no owner yet) for one describe block. */
function freshServer(): void {
  beforeAll(async () => {
    controlPlane = testControlPlane(await emptyDataDir());
    void controlPlane.start();
    const status = await waitForStatus(controlPlane, (each) => each.phase === "ready");
    serverUrl = status.serverUrl ?? "";
  }, 180_000);
  afterAll(async () => {
    await controlPlane.stop();
  });
}

/** A session on its own data folder; `lose` makes the next owner creation look unanswered. */
async function mac(options: { lose?: boolean } = {}) {
  let lose = options.lose ?? false;
  const session = new OwnerSession({
    dataDir: await mkdtemp(join(tmpdir(), "diwan-mac-")),
    protector: new MemoryKeyProtector(),
    device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
    onChange: () => undefined,
    fetch: async (input, init) => {
      const response = await fetch(input, init);
      const url = input instanceof Request ? input.url : input.toString();
      if (lose && url.endsWith("/v1/owner") && init?.method === "POST") {
        // The server created the owner, but the answer never arrived (timeout, quit).
        lose = false;
        throw new TypeError("fetch failed");
      }
      return response;
    },
  });
  await session.setServer(serverUrl, "this_mac");
  return session;
}

/** Signs in with a recovery code from a separate device: true if the server took it. */
async function codeWorks(code: string): Promise<boolean> {
  const response = await fetch(`${serverUrl}/v1/auth/sign-in/recovery-code`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      recoveryCode: code,
      device: { name: "Phone", platform: "ios", locale: "en" },
      credential: null,
    }),
  });
  return response.status === 200;
}

describe("createOwner when the owner already exists (real server)", () => {
  freshServer();

  it("other device: an owner made elsewhere keeps its codes; this Mac is told to sign in", async () => {
    const setupCode = controlPlane.setupCode()?.code ?? null;
    const phone = await fetch(`${serverUrl}/v1/owner`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...OWNER,
        setupCode,
        device: { name: "Phone", platform: "ios", locale: "en" },
        credential: null,
      }),
    });
    expect(phone.status).toBe(201);
    const { recoveryCodes } = (await phone.json()) as { recoveryCodes: { codes: string[] } };

    const here = await mac();
    expect(await here.createOwner(OWNER, setupCode)).toMatchObject({
      ok: false,
      code: "owner_exists",
    });
    expect(here.state()).toMatchObject({ status: "signed_out" });
    // The codes saved on the other device still work.
    expect(await codeWorks(recoveryCodes.codes[0] ?? "")).toBe(true);

    // Second-Mac resume: signing in there does not rotate the codes either.
    expect(await here.signInWithPassword(OWNER.password)).toEqual({ ok: true });
    expect(await codeWorks(recoveryCodes.codes[1] ?? "")).toBe(true);

    // Re-authenticating (first run's step-up prompt) signs in again as the same device: the
    // server replaces that device's session, so no session is left behind (review nit).
    expect(await here.signInWithPassword(OWNER.password)).toEqual({ ok: true });
    const devices = await here.call(listDevices, {});
    const macs = (
      devices.body as { devices: { name: string; revokedAt: string | null }[] }
    ).devices.filter((device) => device.name === "Mac");
    expect(macs).toHaveLength(1);
  }, 120_000);
});

describe("createOwner after its own answer was lost (real server)", () => {
  freshServer();

  it("signs in with the same password and replaces the codes that were never shown", async () => {
    const setupCode = controlPlane.setupCode()?.code ?? null;
    const here = await mac({ lose: true });
    expect(await here.createOwner(OWNER, setupCode)).toMatchObject({
      ok: false,
      code: "unavailable",
    });
    const retried = await here.createOwner(OWNER, setupCode);
    expect(retried).toMatchObject({ ok: true });
    expect(here.state()).toEqual({ status: "signed_in", ownerName: "Nasr" });
    const codes = retried.ok ? retried.recoveryCodes : [];
    expect(codes).toHaveLength(10);
    expect(await codeWorks(codes[0] ?? "")).toBe(true);
  }, 120_000);
});

describe("the app dies between the server's commit and the final record (R4-3, real server)", () => {
  freshServer();

  it("resumes from the 'creating' intent: sign in, then new codes replace the ones never shown", async () => {
    const { PreferencesStore } = await import("./preferences.js");
    const { resumeState } = await import("../renderer/first-run/flow.js");
    const dataDir = await mkdtemp(join(tmpdir(), "diwan-mac-"));
    const preferences = new PreferencesStore(dataDir, ["en"]);
    const setupCode = controlPlane.setupCode()?.code ?? null;
    const first = new OwnerSession({
      dataDir,
      protector: new MemoryKeyProtector(),
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
      onCreating: async (place) => {
        await preferences.setFirstRunProgress({
          place,
          codesSaved: false,
          touchIdDecided: false,
          creating: true,
        });
      },
      // The process dies after the server committed and before the final record.
      onOwnerCreated: () => Promise.reject(new Error("killed")),
    });
    await first.setServer(serverUrl, "this_mac");
    expect(await first.createOwner(OWNER, setupCode)).toMatchObject({
      ok: false,
      code: "internal",
    });

    // Relaunch: a new session on the same folder; the record says "creating".
    const progress = (await new PreferencesStore(dataDir, ["en"]).get()).firstRun;
    expect(progress).toEqual({
      place: "this_mac",
      codesSaved: false,
      touchIdDecided: false,
      creating: true,
    });
    const again = new OwnerSession({
      dataDir,
      protector: new MemoryKeyProtector(),
      device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
      onChange: () => undefined,
    });
    await again.setServer(serverUrl, "this_mac");
    expect(again.state()).toMatchObject({ status: "signed_out" });
    expect(await again.signInWithPassword(OWNER.password)).toEqual({ ok: true });
    // First run resumes on the safe path: B1b, then B1c with new codes (never "elsewhere").
    expect(
      resumeState("Asia/Dubai", { signedIn: true, where: "this_mac", ownerName: "Nasr", progress }),
    ).toMatchObject({ step: "touch_id", codesElsewhere: false });
    const fresh = await again.regenerateRecoveryCodes();
    expect(fresh).toMatchObject({ ok: true });
    expect(await codeWorks(fresh.ok ? (fresh.codes[0] ?? "") : "")).toBe(true);
  }, 120_000);
});
