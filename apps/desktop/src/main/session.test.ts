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
    expect(session.state()).toEqual({ status: "signed_out", reason: null, ownerName: null });
    expect(sent).toEqual([]);
  });

  it("keeps the remembered device when it comes back to the same place (A → none → A)", async () => {
    const { session, sent, dataDir, protector } = await setup();
    await session.setServer(A.url, A.place);
    await session.signOut();
    await session.setServer(null, null);
    await session.setServer(A.url, A.place);
    expect(session.state()).toEqual({ status: "signed_out", reason: null, ownerName: "Nasr" });
    sent.length = 0;
    await session.signInWithPassword("whatever it is");
    expect(JSON.parse(sent.at(-1)?.body ?? "{}")).toMatchObject({ credential: DEVICE });
    const file = await protector.decrypt(await readFile(join(dataDir, "session.bin")));
    expect(JSON.parse(file.plainText)).toMatchObject({ place: A.place });
  });
});
