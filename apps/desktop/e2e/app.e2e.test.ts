import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, type Page, _electron } from "playwright-core";
import { afterEach, describe, expect, it } from "vitest";

import type { DiwanDesktopApi } from "../src/main/api.js";
import type { ControlPlaneStatus } from "../src/node/status.js";
import { emptyAppDataDir, processesMentioning } from "../test/helpers.js";

/**
 * The page's globals (no DOM types in this package): the preload bridge and a test hook.
 * Functions given to `page.evaluate` run in the page, so each one casts `globalThis` itself.
 */
interface AppWindow {
  diwan: DiwanDesktopApi;
  recordPhase(phase: string): Promise<void>;
}

/**
 * The real app: Electron, its preload bridge and the node on this machine, on an empty data
 * folder (DIWAN_DATA_DIR). macOS and Linux (DIW-889); Windows is skipped, saying so, until
 * DIW-890. safeStorage needs the Keychain or a Secret Service keyring.
 */
const supported = process.platform !== "win32";
if (!supported) {
  console.warn(`app.e2e: skipped on ${process.platform} until DIW-890`);
}

// No trailing separator: on Windows a trailing backslash escapes the quote around the argument.
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;

const apps: ElectronApplication[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close().catch(() => undefined)));
});

/**
 * Each phase's own limit. The test launches the app twice, so its limit is the sum of two of
 * each plus its checks: a slow phase then fails naming itself and the last status, never as a
 * bare test timeout (which, at 120 s, used to be shorter than one launch's own limits).
 */
const LAUNCH_MS = 60_000;
/** The node's first start, including the PostgreSQL download, on a busy machine. */
const READY_MS = 300_000;
/** Quit: the Electron exit. The node keeps running (DIW-975). */
const QUIT_MS = 60_000;
/** Everything else the test does between the phases (HTTP calls, file reads). */
const CHECKS_MS = 30_000;
const TEST_MS = 2 * (LAUNCH_MS + READY_MS + QUIT_MS) + CHECKS_MS;

async function launch(dataDir: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [APP_DIR],
    env: { ...process.env, DIWAN_DATA_DIR: dataDir },
    timeout: LAUNCH_MS,
  });
  apps.push(app);
  const page = await app.firstWindow();
  return { app, page };
}

const getStatus = (page: Page): Promise<ControlPlaneStatus> =>
  page.evaluate(() => (globalThis as unknown as AppWindow).diwan.controlPlane.getStatus());

async function ready(page: Page): Promise<ControlPlaneStatus> {
  const deadline = Date.now() + READY_MS;
  for (;;) {
    const status = await getStatus(page);
    if (status.phase === "failed") throw new Error(JSON.stringify(status.error));
    if (status.phase === "ready") return status;
    if (Date.now() > deadline) {
      throw new Error(`not ready after ${String(READY_MS)} ms; last: ${JSON.stringify(status)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** Closes the app the way Quit does. The node is a system service and is left running. */
async function quit(app: ElectronApplication): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    app.close(),
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`the app did not close in ${String(QUIT_MS)} ms`));
      }, QUIT_MS);
    }),
  ]).finally(() => {
    clearTimeout(timer);
  });
  apps.splice(apps.indexOf(app), 1);
}

/** Removes the isolated node this run installed (`APPNODE_ROOT` under the data folder). */
function uninstallNode(dataDir: string): Promise<void> {
  const binary = join(APP_DIR, "dist", process.platform === "win32" ? "appnode.exe" : "appnode");
  return new Promise((resolve) => {
    execFile(
      binary,
      ["uninstall"],
      { env: { ...process.env, APPNODE_ROOT: join(dataDir, "node") } },
      () => {
        resolve();
      },
    );
  });
}

const OWNER = {
  fullName: "Layla Haddad",
  preferredName: "Layla",
  email: "layla@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
  device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
  credential: null,
};

describe.skipIf(!supported)("Diwan app on a fresh data folder", () => {
  it(
    "finds or installs the node, survives a restart, and leaves the node running after quit",
    async () => {
      const dataDir = await emptyAppDataDir();
      try {
        const first = await launch(dataDir);
        const pushed: string[] = [];
        await first.page.exposeFunction("recordPhase", (phase: string) => pushed.push(phase));
        await first.page.evaluate(() => {
          const page = globalThis as unknown as AppWindow;
          page.diwan.controlPlane.onStatus((status) => {
            void page.recordPhase(status.phase);
          });
        });

        // Nothing starts until the owner picks "On this Mac" (first run A2, docs/17 §3).
        // Match the node's data folder only: Electron helpers also mention DIWAN_DATA_DIR.
        expect((await getStatus(first.page)).phase).toBe("stopped");
        expect(await processesMentioning(join(dataDir, "node"))).toEqual([]);
        await first.page.evaluate(() =>
          (globalThis as unknown as AppWindow).diwan.connection.useThisMac(),
        );

        const status = await ready(first.page);
        expect(status.components.map((each) => each.state)).toEqual(["ready"]);
        expect(pushed).toContain("ready");
        const health = await fetch(`${status.serverUrl ?? ""}/v1/health`);
        expect(await health.json()).toMatchObject({ status: "ok", database: "up" });

        // This machine does not type a setup code: the node listens on loopback.
        expect(status.setupCodeAvailable).toBe(false);
        const setup = await first.page.evaluate(() =>
          (globalThis as unknown as AppWindow).diwan.controlPlane.getSetupCode(),
        );
        expect(setup).toBeNull();
        const created = await fetch(`${status.serverUrl ?? ""}/v1/owner`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...OWNER, setupCode: null }),
        });
        expect(created.status).toBe(201);

        await quit(first.app);

        // Same folder again: the choice is remembered, same API address, the owner is still there.
        const second = await launch(dataDir);
        const again = await ready(second.page);
        expect(again.serverUrl).toBe(status.serverUrl);
        expect(again.setupCodeAvailable).toBe(false);
        const auth = await fetch(`${again.serverUrl ?? ""}/v1/auth/status`);
        expect(await auth.json()).toEqual({ ownerExists: true, setupCodeRequired: false });
        await quit(second.app);

        // Quitting the app leaves the API answering.
        const still = await fetch(`${status.serverUrl ?? ""}/v1/health`);
        expect(still.status).toBe(200);

        const log = await readFile(join(dataDir, "node", "data", "logs", "node.log"), "utf8");
        expect(log).not.toContain(OWNER.password);
      } finally {
        await uninstallNode(dataDir);
      }
    },
    TEST_MS,
  );
});
