import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, _electron } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";

import { stopNode } from "../test/appnode.js";
import { emptyAppDataDir } from "../test/helpers.js";

/**
 * Exercise Chromium's origin and RP ID checks through the native WebAuthn API. Chromium's
 * virtual authenticator supplies a discoverable test credential without opening an interactive
 * platform prompt. A rejected RP ID still goes through Chromium's real origin checks.
 */
// No trailing separator: on Windows a trailing backslash escapes the quote around the argument.
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;

let app: ElectronApplication | undefined;
let dataDir: string | undefined;

afterAll(async () => {
  try {
    await app?.close();
  } finally {
    if (dataDir !== undefined) await stopNode(dataDir);
  }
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
        APP_DATA_DIR: dataDir,
        APP_RP_ID: "diwan.localhost",
      },
      timeout: 60_000,
    });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    expect(page.url()).toBe("https://app.diwan.localhost/index.html");
    const authenticator = await page.context().newCDPSession(page);
    await authenticator.send("WebAuthn.enable");
    const { authenticatorId } = await authenticator.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    try {
      const result = await page.evaluate(async () => {
        const scope = globalThis as unknown as {
          navigator: {
            credentials: {
              create: (options: unknown) => Promise<{ id: string } | null>;
              get: (options: unknown) => Promise<{ id: string } | null>;
            };
          };
        };
        const credentials = scope.navigator.credentials;
        const rpId = "diwan.localhost";
        const created = await credentials.create({
          publicKey: {
            rp: { id: rpId, name: "Diwan" },
            user: { id: new Uint8Array([1]), name: "owner@example.com", displayName: "Test Owner" },
            challenge: new Uint8Array(32).fill(1),
            pubKeyCredParams: [{ type: "public-key", alg: -7 }],
            authenticatorSelection: { residentKey: "required", userVerification: "required" },
          },
          signal: AbortSignal.timeout(10_000),
        });
        async function attempt(id: string) {
          try {
            const assertion = await credentials.get({
              publicKey: {
                rpId: id,
                challenge: new Uint8Array(32).fill(2),
                userVerification: "required",
              },
              signal: AbortSignal.timeout(10_000),
            });
            return assertion !== null && assertion.id === created?.id
              ? "same credential"
              : "unexpected credential";
          } catch (error) {
            return (error as { name: string }).name;
          }
        }
        return {
          accepted: await attempt(rpId),
          rejected: {
            localhost: await attempt("localhost"),
            unrelated: await attempt("example.com"),
            sibling: await attempt("other.diwan.localhost"),
          },
        };
      });
      expect(result).toEqual({
        accepted: "same credential",
        rejected: {
          localhost: "SecurityError",
          unrelated: "SecurityError",
          sibling: "SecurityError",
        },
      });
    } finally {
      await authenticator.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
      await authenticator.detach();
    }
  }, 300_000);
});
