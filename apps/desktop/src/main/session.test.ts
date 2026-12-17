import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it } from "vitest";

import { MemoryKeyProtector } from "../../test/helpers.js";
import { OwnerSession } from "./session.js";

it("keeps sign-in on the selected local socket until switching to a remote server", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "diwan-socket-session-"));
  const sent: string[] = [];
  const session = new OwnerSession({
    dataDir,
    protector: new MemoryKeyProtector(),
    device: () => ({ name: "Mac", platform: "macos", locale: "en" }),
    onChange: () => undefined,
    fetch: (input, init) => {
      expect(new Headers(init?.headers).get("accept-encoding")).toBe("identity");
      sent.push(input instanceof Request ? input.url : input.toString());
      return Promise.resolve(Response.json({}));
    },
  });
  session.setLocalSocket(join(dataDir, "offline.sock"));
  await session.setServer("http://127.0.0.1:4310", "this_mac");
  expect((await session.signInWithPassword("test password")).ok).toBe(false);
  expect(sent).toHaveLength(0);
  session.setLocalSocket(null);
  const remote = "https://b.example.org";
  await session.setServer(remote, remote);
  await session.signInWithPassword("test password");
  expect(sent).toEqual([remote + "/app.auth.v1.AuthService/SignInWithPassword"]);
});
