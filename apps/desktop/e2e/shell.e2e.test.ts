import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CreateOwnerResult,
  type RefreshSessionRequest,
  RunnerEnrollment,
  type RunSpec,
  TokenPair,
} from "@diwan/contracts";
import { catalogs } from "@diwan/i18n";
import { FileKeyStore, RunnerDaemon, type RunnerDaemonOptions, enroll } from "@diwan/runner";
import { type ElectronApplication, type Page, _electron } from "playwright-core";
import { pino } from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { DesktopApi } from "../src/main/api.js";
import type { ControlPlaneStatus } from "../src/node/status.js";
import { FakeAdapter, emit } from "../../runner/test/fake-adapter.js";
import { stopNode } from "../test/appnode.js";
import { emptyAppDataDir, eventually } from "../test/helpers.js";
import { collectRendererCoverage } from "../test/renderer-coverage.js";

/**
 * Functional end-to-end tests for the desktop shell: origin security, sign-in,
 * sidebar/navigation/overlays, modals, and live run lifecycle with a real node
 * and runner daemon. Asserts component presence and behavior, not brittle copy.
 */
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;

interface AppWindow {
  app: DesktopApi;
}

const OWNER = {
  fullName: "Nasr Aldin",
  preferredName: "Nasr",
  email: "nasr@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
  device: { name: "Test harness", platform: "cli", locale: "en" },
  credential: null,
};

type Adapter = NonNullable<RunnerDaemonOptions["adapters"]>[number];
function fakeClaude(): Adapter {
  const fake = new FakeAdapter(
    (spec: RunSpec) => `
      ${emit({ type: "started", payload: { adapter: spec.adapter, adapterVersion: "1.0.0" } })}
      ${emit({ type: "activity", payload: { summary: "Working on task" } })}
      ${emit({ type: "command", payload: { command: "pnpm test", exitCode: 0 } })}
      ${emit({ type: "usage", payload: { inputTokens: 1200, outputTokens: 340, cacheTokens: 0, costUsd: 0.42, exact: true } })}
      process.stdin.resume();`,
  );
  return {
    id: "claude-code",
    version: fake.version,
    detect: () => fake.detect(),
    start: (spec, context) => fake.start(spec, context),
    send: (runId, message) => fake.send(runId, message),
    pause: (runId) => fake.pause(runId),
    stop: (runId) => fake.stop(runId),
  };
}

let app: ElectronApplication | undefined;
let page: Page;
let daemon: RunnerDaemon | undefined;
let folder: string;
let serverUrl: string;
let harnessRefresh: RefreshSessionRequest;
let dataDir: string;
let saveCoverage: (() => Promise<void>) | undefined;

async function bearer(): Promise<string> {
  const res = await fetch(`${serverUrl}/v1/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(harnessRefresh),
  });
  expect(res.status).toBe(200);
  const pair = TokenPair.parse(await res.json());
  harnessRefresh = { ...harnessRefresh, refreshToken: pair.refreshToken };
  return pair.accessToken;
}

async function apiJson(path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  headers.set("authorization", `Bearer ${await bearer()}`);
  const res = await fetch(`${serverUrl}${path}`, { ...init, headers });
  expect(res.ok, `${path}: ${String(res.status)}`).toBe(true);
  return res.json();
}

async function launch(dir: string): Promise<Page> {
  app = await _electron.launch({
    executablePath: ELECTRON,
    args: [APP_DIR],
    env: { ...process.env, APP_DATA_DIR: dir, APP_RP_ID: "diwan.localhost" },
    timeout: 60_000,
  });
  const win = await app.firstWindow();
  saveCoverage = await collectRendererCoverage(win);
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  await win.waitForLoadState("load");
  return win;
}

async function waitNodeReady(win: Page): Promise<ControlPlaneStatus> {
  const deadline = Date.now() + 300_000;
  for (;;) {
    const status = await win.evaluate(() =>
      (globalThis as unknown as AppWindow).app.controlPlane.getStatus(),
    );
    if (status.phase === "ready") return status;
    if (status.phase === "failed") throw new Error(JSON.stringify(status.error));
    if (Date.now() > deadline) throw new Error("control plane not ready in time");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

const pageDir = (): Promise<string> =>
  page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { dir: string } } }).document
        .documentElement.dir,
  );

describe("desktop shell", () => {
  beforeAll(async () => {
    dataDir = await emptyAppDataDir();
    folder = await mkdtemp(join(dataDir, "repo-"));
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: folder });
    execFileSync("git", ["config", "user.email", "nasr@example.com"], { cwd: folder });
    execFileSync("git", ["config", "user.name", "Nasr Aldin"], { cwd: folder });
    await writeFile(join(folder, "README.md"), "# demo\n");
    execFileSync("git", ["add", "."], { cwd: folder });
    execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: folder });

    // Start local node, create owner + default workspace, enroll a runner with fake Claude.
    page = await launch(dataDir);
    await page.evaluate(() => (globalThis as unknown as AppWindow).app.connection.useThisMac());
    const status = await waitNodeReady(page);
    serverUrl = status.serverUrl ?? "";
    expect(serverUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

    const setup = await page.evaluate(() =>
      (globalThis as unknown as AppWindow).app.controlPlane.getSetupCode(),
    );
    const created = await fetch(`${serverUrl}/v1/owner`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...OWNER, setupCode: setup?.code ?? null }),
    });
    expect(created.status).toBe(201);
    const { tokens, device, deviceKey } = CreateOwnerResult.parse(await created.json());
    if (!deviceKey) throw new Error("the new harness device has no credential");
    harnessRefresh = {
      refreshToken: tokens.refreshToken,
      credential: { deviceId: device.id, deviceKey },
    };

    const workspace = await fetch(`${serverUrl}/v1/workspaces`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${tokens.accessToken}`,
      },
      body: JSON.stringify({
        name: "Home",
        color: "tile/indigo",
        icon: "Home",
        defaultPresetId: "balanced",
      }),
    });
    expect(workspace.status).toBe(201);

    const runnerHome = await mkdtemp(join(dataDir, "..", "runner-"));
    const bin = join(runnerHome, "bin");
    await mkdir(bin);
    const windows = process.platform === "win32";
    const claude = join(bin, `claude${windows ? ".exe" : ""}`);
    const fixture = fileURLToPath(new URL("./fixtures/tool-probe.go", import.meta.url));
    execFileSync("go", ["build", "-o", claude, fixture]);
    const gitPaths = windows
      ? [join(process.env["ProgramFiles"] ?? "C:\\Program Files", "Git", "cmd")]
      : ["/usr/bin", "/bin"];

    const enrollment = RunnerEnrollment.parse(
      await (
        await fetch(`${serverUrl}/v1/runners/enrollments`, {
          method: "POST",
          headers: { authorization: `Bearer ${tokens.accessToken}` },
        })
      ).json(),
    );
    const keyStores = {
      identity: new FileKeyStore(join(runnerHome, "keys", "identity")),
      secrets: new FileKeyStore(join(runnerHome, "keys", "secrets")),
    };
    await enroll({
      serverUrl,
      token: enrollment.token,
      home: join(runnerHome, "Diwan"),
      name: "This Mac",
      keyStores,
    });
    daemon = await RunnerDaemon.start({
      home: join(runnerHome, "Diwan"),
      adapters: [fakeClaude()],
      keyStores,
      logger: pino({ level: "silent" }),
      scan: { env: { PATH: [bin, ...gitPaths].join(delimiter) } },
    });
    await eventually(async () => {
      const list = (await apiJson("/v1/runners")) as { runners: { state: string }[] };
      return list.runners.some((r) => r.state === "online") ? true : undefined;
    }, 30_000);

    // Reload so the window enters Sign-in with the owner present.
    await page.reload();
    const password = page.locator('input[type="password"]');
    await password.waitFor({ state: "visible" });
    await password.fill(OWNER.password);
    await password.press("Enter");
    await page.locator(".dw-app").waitFor({ state: "visible" });
  }, 360_000);

  afterAll(async () => {
    await daemon?.stop().catch(() => undefined);
    await saveCoverage?.().catch(() => undefined);
    await app?.close().catch(() => undefined);
    if (dataDir) await stopNode(dataDir);
  }, 60_000);

  it("serves the renderer from the app origin and denies dangerous permissions", async () => {
    expect(page.url()).toBe("https://app.diwan.localhost/index.html");
    const permissions = await page.evaluate(async () => {
      const g = globalThis as unknown as {
        Notification: { requestPermission: () => Promise<string> };
        navigator: { clipboard: { readText: () => Promise<string> } };
      };
      const notification = await g.Notification.requestPermission();
      let clipboard = "allowed";
      try {
        await g.navigator.clipboard.readText();
      } catch {
        clipboard = "refused";
      }
      return { notification, clipboard };
    });
    expect(permissions).toEqual({ notification: "denied", clipboard: "refused" });
  });

  it("renders the signed-in shell and toggles sidebar and direction", async () => {
    await expect.poll(() => page.locator(".dw-sidebar").getAttribute("data-mode")).toBe("expanded");
    await expect.poll(() => page.locator("header.dw-app__toolbar").isVisible()).toBe(true);
    await expect.poll(() => page.locator("main.dw-app__page").isVisible()).toBe(true);

    // Collapse & expand sidebar.
    await page.locator(".dw-sidebar__toggle").click();
    await expect
      .poll(() => page.locator(".dw-sidebar").getAttribute("data-mode"))
      .toBe("collapsed");
    await page.locator(".dw-sidebar__toggle").click();
    await expect.poll(() => page.locator(".dw-sidebar").getAttribute("data-mode")).toBe("expanded");

    // Settings modal opens and switches RTL <-> LTR.
    await page
      .locator(".dw-sidebar")
      .getByRole("button", { name: catalogs.en["nav.settings"], exact: true })
      .click();
    const settings = page.locator("dialog.dw-settings-modal[open]");
    await settings.waitFor({ state: "visible" });
    await settings
      .locator(".dw-settings-modal__nav")
      .getByRole("button", { name: catalogs.en["prefs.nav.language"], exact: true })
      .click();
    const langRadios = settings.locator('.dw-language-switch [role="radio"]');
    await langRadios.nth(1).click();
    await expect.poll(pageDir).toBe("rtl");
    await langRadios.nth(0).click();
    await expect.poll(pageDir).toBe("ltr");
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
  });

  it("opens and closes Command Palette, Assistant panel, and Side Workspace", async () => {
    // Command Palette
    await page.locator(".dw-toolbar-search").click();
    const palette = page.locator("dialog.dw-cmd-palette[open]");
    await palette.waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await palette.waitFor({ state: "hidden" });

    // Assistant / Inbox side panel
    await page.locator(".dw-toolbar-assistant").click();
    const sidePanel = page.locator(".dw-side-panel");
    await sidePanel.waitFor({ state: "visible" });
    await sidePanel
      .locator(".dw-side-panel__win-actions")
      .getByRole("button", { name: catalogs.en["common.close"], exact: true })
      .click();
    await sidePanel.waitFor({ state: "hidden" });

    // Side Workspace opens and closes via its Close button
    await page
      .locator("header.dw-app__toolbar")
      .getByRole("button", { name: catalogs.en["sideWorkspace.toggle"], exact: true })
      .click();
    const sideWs = page.locator(".dw-side-workspace");
    await sideWs.waitFor({ state: "visible" });
    await sideWs
      .locator(".dw-side-workspace__actions")
      .getByRole("button", { name: catalogs.en["common.close"], exact: true })
      .click();
    await sideWs.waitFor({ state: "hidden" });
  });

  it("navigates sidebar sections without leaving stale active highlights", async () => {
    const sidebar = page.locator(".dw-sidebar");
    const usage = sidebar.getByRole("button", { name: catalogs.en["nav.usage"], exact: true });
    const home = sidebar.getByRole("button", { name: catalogs.en["nav.home"], exact: true });

    await usage.click();
    await expect.poll(() => usage.getAttribute("aria-current")).toBe("page");
    await home.click();
    await expect.poll(() => home.getAttribute("aria-current")).toBe("page");
    await expect.poll(() => usage.getAttribute("aria-current")).toBeNull();
  });

  it("starts a live run through the node and runner, streams events, and survives quit", async () => {
    const runners = (await apiJson("/v1/runners")) as { runners: { id: string }[] };
    const runnerId = runners.runners[0]?.id;
    expect(runnerId).toBeTruthy();

    const providerAccountId = await eventually(async () => {
      const list = (await apiJson("/v1/provider-accounts")) as {
        accounts: { id: string; kind: string; runnerId?: string; state: string }[];
      };
      return list.accounts.find(
        (a) => a.kind === "localCli" && a.runnerId === runnerId && a.state === "active",
      )?.id;
    }, 30_000);

    const started = (await apiJson("/v1/runs", {
      method: "POST",
      body: JSON.stringify({
        runnerId,
        providerAccountId,
        folder,
        title: "E2E behavioral run",
        prompt: "work on task",
      }),
    })) as { id: string };
    const runId = started.id;

    // Navigate directly to the run view and verify timeline events stream in.
    await page.evaluate((id) => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = `#/runs/${id}`;
    }, runId);
    await page
      .locator(".dw-timeline-event")
      .getByText("Working on task", { exact: true })
      .waitFor({ state: "visible", timeout: 30_000 });

    // Quit Electron and verify the run is still active on the node.
    await saveCoverage?.();
    saveCoverage = undefined;
    await app?.close();
    app = undefined;

    const after = (await apiJson(`/v1/runs/${runId}`)) as { state: string };
    expect(["running", "starting"]).toContain(after.state);

    // Cleanly stop the run on the node.
    await apiJson(`/v1/runs/${runId}/stop`, { method: "POST" });
  });
});
