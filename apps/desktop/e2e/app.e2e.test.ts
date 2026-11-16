import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, type Page, _electron } from "playwright-core";
import { afterEach, describe, expect, it } from "vitest";

import type { DiwanDesktopApi } from "../src/main/api.js";
import type { ControlPlaneStatus } from "../src/control-plane/status.js";
import { dataLayout } from "../src/control-plane/layout.js";
import { emptyAppDataDir, eventually, processesMentioning } from "../test/helpers.js";

/**
 * The page's globals (no DOM types in this package): the preload bridge and a test hook.
 * Functions given to `page.evaluate` run in the page, so each one casts `globalThis` itself.
 */
interface AppWindow {
  diwan: DiwanDesktopApi;
  recordPhase(phase: string): Promise<void>;
}

/**
 * The real app: Electron, its preload bridge, the Keychain (safeStorage) and the vendored
 * Node.js, on an empty data folder (DIWAN_DATA_DIR). macOS only: the embedded control plane is
 * the Mac mode (docs/13), and safeStorage needs the Keychain. Elsewhere it is skipped, saying so.
 */
const onMac = process.platform === "darwin";
// Linux runs the suites too (DIW-889); Windows waits for DIW-890.
const supported = process.platform !== "win32";
if (!onMac) {
  console.warn(`app.e2e: skipped on ${process.platform}; the embedded control plane is macOS-only`);
}

const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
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
/** The control plane's start, Postgres → Temporal → API, on a busy machine. */
const READY_MS = 120_000;
/**
 * Quit: the ordered stop, the Electron exit (about 10 s of it is Node's inspector waiting for
 * Playwright to detach) and every child process gone.
 */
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

/** Closes the app the way Quit does and waits until none of its processes is left. */
async function quit(app: ElectronApplication, dataDir: string): Promise<void> {
  const deadline = Date.now() + QUIT_MS;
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
  await eventually(
    async () => (await processesMentioning(dataDir)).length === 0,
    Math.max(0, deadline - Date.now()),
  );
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
    "starts everything with no Docker, survives a restart, and leaves nothing running",
    async () => {
      const dataDir = await emptyAppDataDir();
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
      expect((await getStatus(first.page)).phase).toBe("stopped");
      expect(await processesMentioning(join(dataDir, "control-plane"))).toEqual([]);
      await first.page.evaluate(() =>
        (globalThis as unknown as AppWindow).diwan.connection.useThisMac(),
      );

      const status = await ready(first.page);
      expect(status.components.map((each) => each.state)).toEqual(["ready", "ready", "ready"]);
      expect(pushed).toContain("ready");
      const health = await fetch(`${status.serverUrl ?? ""}/v1/health`);
      expect(await health.json()).toMatchObject({ status: "ok", database: "up" });

      // The setup code reaches the window over IPC; without it, loopback cannot create the owner.
      expect(status.setupCodeAvailable).toBe(true);
      const setup = await first.page.evaluate(() =>
        (globalThis as unknown as AppWindow).diwan.controlPlane.getSetupCode(),
      );
      expect(setup?.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
      const create = (setupCode: string | null) =>
        fetch(`${status.serverUrl ?? ""}/v1/owner`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...OWNER, setupCode }),
        });
      expect((await create(null)).status).toBe(403);
      expect((await create(setup?.code ?? null)).status).toBe(201);

      // The secret key exists only encrypted by the Keychain-held key (safeStorage).
      const layout = dataLayout(dataDir);
      const encrypted = await readFile(layout.secretKeyFile);
      expect(encrypted.length).toBeGreaterThan(32);
      expect(encrypted.toString("latin1")).not.toMatch(/^[A-Za-z0-9+/]{43}=$/);

      const children = await processesMentioning(dataDir);
      expect(children.length).toBeGreaterThanOrEqual(5);
      await quit(first.app, dataDir);

      // Same folder again: the choice is remembered, same API address, the owner is still there.
      const second = await launch(dataDir);
      const again = await ready(second.page);
      expect(again.serverUrl).toBe(status.serverUrl);
      expect(again.setupCodeAvailable).toBe(false);
      const auth = await fetch(`${again.serverUrl ?? ""}/v1/auth/status`);
      expect(await auth.json()).toEqual({ ownerExists: true, setupCodeRequired: false });
      await quit(second.app, dataDir);

      const log = await readFile(join(layout.logsDir, "control-plane.log"), "utf8");
      const lines = log
        .split("\n")
        .filter((line) =>
          /"msg":"(control plane phase|component state|app ready|app quitting)"/.test(line),
        );
      // Evidence for the PR: the status transitions of both runs.
      console.info(lines.join("\n"));
      for (const secret of [setup?.code ?? "", OWNER.password]) expect(log).not.toContain(secret);
    },
    TEST_MS,
  );
});
