import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { brand } from "@diwan/contracts/brand";
import { catalogs } from "@diwan/i18n";
import { type ElectronApplication, type Page, _electron } from "playwright-core";
import { afterEach, describe, expect, it } from "vitest";

import type { DesktopApi } from "../src/main/api.js";
import type { ControlPlaneStatus } from "../src/node/status.js";
import { releaseNodeFixture, uninstallNode } from "../test/appnode.js";
import { emptyAppDataDir, processesMentioning } from "../test/helpers.js";

/**
 * The page's globals (no DOM types in this package): the preload bridge and a test hook.
 * Functions given to `page.evaluate` run in the page, so each one casts `globalThis` itself.
 */
interface AppWindow {
  app: DesktopApi;
  recordPhase(phase: string): Promise<void>;
}

/**
 * The real app: Electron, its preload bridge and the node on this machine, on an empty data
 * folder (APP_DATA_DIR). Each guest uses its native credential store.
 */

// No trailing separator: on Windows a trailing backslash escapes the quote around the argument.
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;
const runElectron = promisify(execFile);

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
    env: { ...process.env, APP_DATA_DIR: dataDir },
    timeout: LAUNCH_MS,
  });
  apps.push(app);
  const page = await app.firstWindow();
  return { app, page };
}

const getStatus = (page: Page): Promise<ControlPlaneStatus> =>
  page.evaluate(() => (globalThis as unknown as AppWindow).app.controlPlane.getStatus());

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

const OWNER = {
  fullName: "Layla Haddad",
  preferredName: "Layla",
  email: "layla@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
  device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
  credential: null,
};

it.runIf(process.platform === "darwin")(
  "opens About from the macOS menu and copies the running version information",
  async () => {
    const dataDir = await emptyAppDataDir();
    const { app, page } = await launch(dataDir);
    const info = await app.evaluate(({ app: electron }) => ({
      name: electron.name,
      version: electron.getVersion(),
      runtime: process.versions.electron,
    }));
    const waitForAbout = async (locale: "en" | "ar"): Promise<string> => {
      const labels = catalogs[locale];
      const about = labels["appMenu.about"].replace("{brand}", brand.name[locale]);
      const updates = labels["appMenu.checkUpdates"];
      // Electron's default menu can already have an About item. The app installs its
      // own menu, including Check for Updates, after the renderer reports its locale.
      await expect
        .poll(
          () =>
            app.evaluate(
              ({ Menu }, [aboutLabel, updatesLabel]) => {
                return (
                  Menu.getApplicationMenu()?.items.some((item) => {
                    const labels = item.submenu?.items.map((option) => option.label);
                    return labels?.includes(aboutLabel) && labels.includes(updatesLabel);
                  }) ?? false
                );
              },
              [about, updates] as const,
            ),
          { timeout: CHECKS_MS },
        )
        .toBe(true);
      return about;
    };
    const openAbout = (aboutLabel: string) =>
      app.evaluate(({ BrowserWindow, Menu }, label) => {
        const menuItem = Menu.getApplicationMenu()
          ?.items.flatMap((item) => item.submenu?.items ?? [])
          .find((item) => item.label === label);
        if (menuItem === undefined) throw new Error("About menu item is unavailable");
        const focused = BrowserWindow.getFocusedWindow();
        Reflect.apply(menuItem.click, menuItem, [{}, focused, focused?.webContents]);
      }, aboutLabel);
    const expectVersionOnClipboard = () =>
      expect
        .poll(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).split("\n")))
        .toEqual(expect.arrayContaining([`Version: ${info.version}`, `Electron: ${info.runtime}`]));

    try {
      const aboutLabel = await waitForAbout("en");
      const opening = app.waitForEvent("window", { timeout: LAUNCH_MS });
      await openAbout(aboutLabel);
      const about = await opening;
      await about.getByRole("heading", { name: info.name, exact: true }).waitFor();
      await about.getByText(`Version ${info.version}`, { exact: true }).waitFor();
      expect(await about.locator("img.icon").getAttribute("src")).toMatch(
        /^data:image\/png;base64,/,
      );

      await openAbout(aboutLabel);
      expect(app.windows()).toHaveLength(2);
      expect(app.windows()).toEqual(expect.arrayContaining([page, about]));

      await app.evaluate(({ clipboard }) => {
        clipboard.clear();
      });
      await about.getByRole("button", { name: "Copy version info", exact: true }).click();
      await about
        .getByRole("button", { name: catalogs.en["firstRun.codes.copied"], exact: true })
        .waitFor();
      await expectVersionOnClipboard();
      await app.evaluate(({ clipboard }) => {
        clipboard.clear();
      });

      await about.close();
      await page.locator(".dw-locale-menu__trigger").first().click();
      await page.getByRole("menuitemradio", { name: /العربية/u }).click();
      const arabicAbout = await waitForAbout("ar");
      const reopening = app.waitForEvent("window", { timeout: LAUNCH_MS });
      await openAbout(arabicAbout);
      const reopened = await reopening;
      await reopened.getByRole("heading", { name: info.name, exact: true }).waitFor();
      expect(await reopened.locator("html").getAttribute("dir")).toBe("rtl");
      await reopened
        .getByText(`${catalogs.ar["about.version"]} ${info.version}`, { exact: true })
        .waitFor();
      const copy = reopened.getByRole("button", {
        name: catalogs.ar["about.copyVersion"],
        exact: true,
      });
      await copy.click();
      await reopened
        .getByRole("button", { name: catalogs.ar["firstRun.codes.copied"], exact: true })
        .waitFor();
      await expectVersionOnClipboard();
      await app.evaluate(({ clipboard }) => {
        clipboard.clear();
      });
    } finally {
      try {
        await quit(app);
      } finally {
        await releaseNodeFixture(dataDir);
      }
    }
  },
  TEST_MS,
);

describe("Diwan app on a fresh data folder", () => {
  it.runIf(process.platform === "darwin")(
    "reopens the hidden macOS window when Diwan is launched with the same data folder",
    async () => {
      const dataDir = await emptyAppDataDir();
      const { app, page } = await launch(dataDir);
      const windowState = () =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().map((window) => ({
            id: window.webContents.id,
            visible: window.isVisible(),
          })),
        );
      try {
        const original = await windowState();
        expect(original).toMatchObject([{ visible: true }]);
        expect(await getStatus(page)).toMatchObject({ phase: "stopped" });
        await app.evaluate(({ BrowserWindow }) => {
          BrowserWindow.getAllWindows()[0]?.close();
        });
        await expect.poll(windowState).toMatchObject([{ visible: false }]);

        await runElectron(ELECTRON, [APP_DIR], {
          env: { ...process.env, APP_DATA_DIR: dataDir },
          timeout: LAUNCH_MS,
        });
        await expect.poll(windowState).toEqual(original);
        expect(await getStatus(page)).toMatchObject({ phase: "stopped" });
        expect(await processesMentioning(join(dataDir, "node"))).toEqual([]);
      } finally {
        await quit(app);
      }
    },
    2 * LAUNCH_MS + QUIT_MS + CHECKS_MS,
  );

  it(
    "finds or installs the node, survives a restart, and leaves the node running after quit",
    async () => {
      const dataDir = await emptyAppDataDir();
      try {
        await expect(releaseNodeFixture(join(dataDir, "nested"))).rejects.toThrow(
          "Cannot release a node outside this Electron test run",
        );
        const first = await launch(dataDir);
        const pushed: string[] = [];
        await first.page.exposeFunction("recordPhase", (phase: string) => pushed.push(phase));
        await first.page.evaluate(() => {
          const page = globalThis as unknown as AppWindow;
          page.app.controlPlane.onStatus((status) => {
            void page.recordPhase(status.phase);
          });
        });

        // Nothing starts until the owner picks "On this Mac" (first run A2, docs/17 §3).
        // Match the node's data folder only: Electron helpers also mention APP_DATA_DIR.
        expect((await getStatus(first.page)).phase).toBe("stopped");
        expect(await processesMentioning(join(dataDir, "node"))).toEqual([]);
        await first.page.evaluate(() =>
          (globalThis as unknown as AppWindow).app.connection.useThisMac(),
        );

        const status = await ready(first.page);
        expect(status.components.map((each) => each.state)).toEqual(["ready"]);
        expect(pushed).toContain("ready");
        const health = await fetch(`${status.serverUrl ?? ""}/v1/health`);
        expect(await health.json()).toMatchObject({ status: "ok", database: "up" });

        // This machine does not type a setup code: the node listens on loopback.
        expect(status.setupCodeAvailable).toBe(false);
        const setup = await first.page.evaluate(() =>
          (globalThis as unknown as AppWindow).app.controlPlane.getSetupCode(),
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

        const nodeData = join(dataDir, "node", "data");
        const logPath = join(nodeData, "logs", "node.log");
        const log = await readFile(logPath, "utf8");
        expect(log).not.toContain(OWNER.password);
        expect(await readdir(nodeData)).toContain("postgres");

        await releaseNodeFixture(dataDir);
        const retained = await readdir(nodeData);
        expect(retained).toContain("supervisor");
        expect(retained).not.toContain("postgres");
        expect(retained).not.toContain("cache");
        expect(await readFile(logPath, "utf8")).toContain(log);
      } finally {
        await uninstallNode(dataDir);
      }
    },
    TEST_MS,
  );
});
