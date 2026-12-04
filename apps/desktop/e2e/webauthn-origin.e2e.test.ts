import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, _electron } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";

import { stopNode } from "../test/appnode.js";
import { emptyAppDataDir } from "../test/helpers.js";

/**
 * Chromium's own WebAuthn checks on the window's page, with no test authenticator installed
 * (first-run.e2e replaces `navigator.credentials` and so skips them). The page origin
 * `https://app.<rpId>` must be accepted for the RP ID and refused for any other: a
 * `SecurityError` means Chromium refused the origin/RP ID pair; anything else means it got past
 * that check (an unsigned build has no platform authenticator, so the request then ends with
 * `NotAllowedError`). The refusal of a custom-scheme origin (`diwan://`) and of the RP ID
 * `localhost` from `https://app.localhost` was a manual spike (HANDOFF), not this test.
 */
// No trailing separator: on Windows a trailing backslash escapes the quote around the argument.
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;

let app: ElectronApplication | undefined;
let dataDir: string | undefined;

afterAll(async () => {
  await app?.close();
  if (dataDir !== undefined) await stopNode(dataDir);
});

describe("WebAuthn on the page origin (S3)", () => {
  it("accepts the RP ID the page is served under and refuses any other", async () => {
    dataDir = await emptyAppDataDir();
    app = await _electron.launch({
      executablePath: ELECTRON,
      // An unrelated RP can trigger Chromium’s related-origin lookup. Resolve it
      // locally as unreachable so rejection is independent of public DNS and HTTPS.
      args: ["--host-resolver-rules=MAP example.com ~NOTFOUND", APP_DIR],
      env: {
        ...process.env,
        DIWAN_DATA_DIR: dataDir,
        DIWAN_RP_ID: "diwan.localhost",
      },
      timeout: 60_000,
    });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    expect(page.url()).toBe("https://app.diwan.localhost/index.html");
    const attempt = (rpId: string, waitForAuthenticator: boolean) =>
      page.evaluate(
        async ({ id, waitForAuthenticator }) => {
          const scope = globalThis as unknown as {
            navigator: { credentials: { get: (options: unknown) => Promise<unknown> } };
          };
          try {
            await scope.navigator.credentials.get({
              publicKey: {
                rpId: id,
                challenge: new Uint8Array(32),
                timeout: waitForAuthenticator ? 1000 : 60_000,
                userVerification: "required",
              },
              // Bound the authenticator prompt only for the accepted RP. For a rejected RP,
              // wait for Chromium to finish its origin check, including any related-origin lookup.
              ...(waitForAuthenticator ? { signal: AbortSignal.timeout(3000) } : {}),
            });
            return "credential";
          } catch (error) {
            return (error as { name: string }).name;
          }
        },
        { id: rpId, waitForAuthenticator },
      );
    expect(await attempt("localhost", false)).toBe("SecurityError");
    expect(await attempt("example.com", false)).toBe("SecurityError");
    expect(await attempt("other.diwan.localhost", false)).toBe("SecurityError");
    const own = await attempt("diwan.localhost", true);
    expect(own).not.toBe("SecurityError");
    expect(["NotAllowedError", "AbortError", "TimeoutError"]).toContain(own);
  }, 300_000);
});
