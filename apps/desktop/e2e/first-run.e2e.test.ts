import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, type Page, _electron } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";

import type { DesktopApi } from "../src/main/api.js";
import { stopNode } from "../test/appnode.js";
import { emptyAppDataDir } from "../test/helpers.js";
import { collectRendererCoverage } from "../test/renderer-coverage.js";

/**
 * Functional end-to-end tests for first-run onboarding and password sign-in.
 * Asserts component structure, behavioral state transitions, RTL/LTR switching,
 * persistence, and token hygiene rather than brittle copy strings.
 */
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;
const RP_ID = "diwan.localhost";

interface AppWindow {
  app: DesktopApi;
}

const OWNER = {
  fullName: "Nasr Aldin",
  preferredName: "Nasr",
  email: "nasr@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
  device: { name: "Test Mac", platform: "macos", locale: "en" },
  credential: null,
};

const running: ElectronApplication[] = [];
const coverage = new Map<ElectronApplication, () => Promise<void>>();

async function launch(dataDir: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [APP_DIR],
    env: { ...process.env, APP_DATA_DIR: dataDir, APP_RP_ID: RP_ID },
    timeout: 60_000,
  });
  running.push(app);
  const page = await app.firstWindow();
  const saveCoverage = await collectRendererCoverage(page);
  if (saveCoverage !== undefined) coverage.set(app, saveCoverage);
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  await page.waitForLoadState("load");
  return { app, page };
}

async function close(app: ElectronApplication): Promise<void> {
  try {
    const saveCoverage = coverage.get(app);
    coverage.delete(app);
    await saveCoverage?.();
  } finally {
    await app.close();
    const at = running.indexOf(app);
    if (at !== -1) running.splice(at, 1);
  }
}

async function finish(app: ElectronApplication, dataDir: string): Promise<void> {
  try {
    await close(app);
  } finally {
    await stopNode(dataDir);
  }
}

async function waitNodeReady(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const api = (globalThis as unknown as AppWindow).app;
    const deadline = Date.now() + 300_000;
    for (;;) {
      const status = await api.controlPlane.getStatus();
      if (status.phase === "ready" && status.serverUrl !== null) return status.serverUrl;
      if (status.phase === "failed") {
        throw new Error(status.error?.code ?? "control plane failed");
      }
      if (Date.now() > deadline) throw new Error("control plane not ready in time");
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  });
}

const pageDir = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { dir: string } } }).document
        .documentElement.dir,
  );

describe("first run & sign-in", () => {
  afterAll(async () => {
    await Promise.all(running.splice(0).map((app) => close(app).catch(() => undefined)));
  });

  it("completes onboarding on this Mac and enters the main app shell", async () => {
    const dataDir = await emptyAppDataDir();
    const { app, page } = await launch(dataDir);
    try {
      await page.locator(".dw-flow").waitFor({ state: "visible" });

      // Locale toggle switches document direction between RTL and LTR.
      const localeTrigger = page.locator(".dw-locale-menu__trigger").first();
      await localeTrigger.click();
      await page.locator('.dw-locale-menu [role="menuitemradio"]').nth(1).click();
      await expect.poll(() => pageDir(page)).toBe("rtl");
      await localeTrigger.click();
      await page.locator('.dw-locale-menu [role="menuitemradio"]').nth(0).click();
      await expect.poll(() => pageDir(page)).toBe("ltr");

      // Advance from Welcome -> Place -> On this Mac -> Quick Start.
      await page.locator('.dw-flow__brand button[data-variant="prominent"]').click();
      await page.locator(".dw-choice-card").first().click();

      // Wait for local node, then complete quick start with a display name.
      const skipBtn = page.locator(".dw-flow__sidebar-skip button");
      await skipBtn.waitFor({ state: "visible", timeout: 30_000 });
      await skipBtn.click();

      const nameInput = page.locator(".dw-flow__skip-field input");
      await nameInput.waitFor({ state: "visible" });
      await nameInput.fill(OWNER.fullName);

      await waitNodeReady(page);
      const startBtn = page.locator('.dw-flow__skip-actions button[type="submit"]');
      await expect.poll(() => startBtn.isEnabled()).toBe(true);
      await startBtn.click();

      // Main shell renders with sidebar, toolbar, and page region.
      await page.locator(".dw-app").waitFor({ state: "visible", timeout: 30_000 });
      await expect.poll(() => page.locator(".dw-sidebar").isVisible()).toBe(true);
      await expect.poll(() => page.locator("header.dw-app__toolbar").isVisible()).toBe(true);
      await expect.poll(() => page.locator("main.dw-app__page").isVisible()).toBe(true);

      // Owner and default workspace persisted in the node.
      const workspaces = await page.evaluate(
        async () =>
          (await (globalThis as unknown as AppWindow).app.api.call("listWorkspaces")).body,
      );
      expect(
        Array.isArray((workspaces as { workspaces?: unknown[] }).workspaces) &&
          (workspaces as { workspaces: unknown[] }).workspaces.length >= 1,
      ).toBe(true);
    } finally {
      await finish(app, dataDir);
    }
  }, 360_000);

  it("rejects wrong passwords and signs in cleanly without leaking tokens", async () => {
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    try {
      // Bring up local node and create owner via API so sign-in can be tested directly.
      await page.evaluate(() => (globalThis as unknown as AppWindow).app.connection.useThisMac());
      const serverUrl = await waitNodeReady(page);
      const created = await fetch(`${serverUrl}/v1/owner`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...OWNER, setupCode: null }),
      });
      expect(created.status).toBe(201);
      const createdJson = (await created.json()) as { tokens: { accessToken: string } };
      const workspace = await fetch(`${serverUrl}/v1/workspaces`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${createdJson.tokens.accessToken}`,
        },
        body: JSON.stringify({
          name: "Home",
          color: "tile/indigo",
          icon: "Home",
          defaultPresetId: "balanced",
        }),
      });
      expect(workspace.status).toBe(201);
      await close(app);

      // Relaunch: owner + workspace exist, no session -> sign-in screen renders.
      ({ app, page } = await launch(dataDir));
      const passwordInput = page.locator('input[type="password"]');
      await passwordInput.waitFor({ state: "visible", timeout: 60_000 });
      const submitBtn = page.locator('form button[type="submit"]').first();

      // Wrong password stays on sign-in and marks the password field invalid.
      await passwordInput.fill("wrong password value");
      await submitBtn.click();
      await expect
        .poll(() => passwordInput.getAttribute("aria-invalid"), { timeout: 15_000 })
        .toBe("true");
      expect(await page.locator(".dw-app").count()).toBe(0);

      // Correct password enters the main shell.
      await passwordInput.fill(OWNER.password);
      await submitBtn.click();
      await page.locator(".dw-app").waitFor({ state: "visible", timeout: 30_000 });

      // Session is encrypted on disk and tokens are never exposed on window.
      const stored = await readFile(join(dataDir, "session.bin"));
      expect(stored.toString("latin1")).not.toMatch(/dw[rad]_/);
      const leaked = await page.evaluate(() => JSON.stringify(Object.keys(globalThis)));
      expect(leaked).not.toMatch(/dw[ra]_/);
    } finally {
      await finish(app, dataDir);
    }
  }, 360_000);
});
