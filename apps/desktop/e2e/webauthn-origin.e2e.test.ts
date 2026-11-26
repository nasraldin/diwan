import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, _electron } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";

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

afterAll(async () => {
  await app?.close();
});

describe("WebAuthn on the page origin (S3)", () => {
  it("accepts the RP ID the page is served under and refuses any other", async () => {
    app = await _electron.launch({
      executablePath: ELECTRON,
      // An unrelated RP can trigger Chromium's related-origin HTTPS lookup. Make
      // that lookup fail locally so DNS availability cannot race the abort signal.
      args: ["--host-resolver-rules=MAP unrelated.test ~NOTFOUND", APP_DIR],
      env: {
        ...process.env,
        DIWAN_DATA_DIR: await emptyAppDataDir(),
        DIWAN_RP_ID: "diwan.localhost",
      },
      timeout: 60_000,
    });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    expect(page.url()).toBe("https://app.diwan.localhost/index.html");
    // Exercise Chromium's origin checks without opening the host authenticator's modal UI.
    // With no virtual devices registered, even an accepted RP cannot supply a credential.
    const cdp = await app.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable", { enableUI: false });
    const attempt = (rpId: string) =>
      page.evaluate(async (id) => {
        const scope = globalThis as unknown as {
          navigator: { credentials: { get: (options: unknown) => Promise<unknown> } };
        };
        try {
          await scope.navigator.credentials.get({
            publicKey: {
              rpId: id,
              challenge: new Uint8Array(32),
              timeout: 1000,
              userVerification: "required",
            },
            signal: AbortSignal.timeout(3000),
          });
          return "credential";
        } catch (error) {
          return (error as { name: string }).name;
        }
      }, rpId);
    expect(await attempt("localhost")).toBe("SecurityError");
    expect(await attempt("unrelated.test")).toBe("SecurityError");
    expect(await attempt("other.diwan.localhost")).toBe("SecurityError");
    const own = await attempt("diwan.localhost");
    expect(own).not.toBe("SecurityError");
    expect(["NotAllowedError", "AbortError", "TimeoutError"]).toContain(own);
  }, 120_000);
});
