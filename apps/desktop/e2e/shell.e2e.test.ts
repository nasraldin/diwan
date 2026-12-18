import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CreateOwnerResult,
  DeviceList,
  Owner,
  ProviderAccountList,
  type RefreshSessionRequest,
  Run,
  RunnerEnrollment,
  RunnerList,
  type RunSpec,
  TokenPair,
  UsageSummary,
  WorkspaceList,
} from "@diwan/contracts";
import { catalogs } from "@diwan/i18n";
import { FileKeyStore, RunnerDaemon, type RunnerDaemonOptions, enroll } from "@diwan/runner";
import { type ElectronApplication, type Locator, type Page, _electron } from "playwright-core";
import { pino } from "pino";
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFailed } from "vitest";

import type { DesktopApi } from "../src/main/api.js";
import type { ControlPlaneStatus } from "../src/node/status.js";
import { FakeAdapter, emit } from "../../runner/test/fake-adapter.js";
import { controlNode, stopNode } from "../test/appnode.js";
import { emptyAppDataDir, eventually } from "../test/helpers.js";
import { type RendererCoverage, collectRendererCoverage } from "../test/renderer-coverage.js";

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
const limitPrompt = "reach the account limit";
const limitActivity = "Checking account capacity";
const refusedPauses = new Set<string>();
const rankedUsagePrompt = "record ranked usage before and after resuming";
const subscriptionUsagePrompt = "record a subscription cost estimate";
function fakeClaude(): Adapter {
  const fake = new FakeAdapter((spec: RunSpec) => {
    let costUsd = 0.42;
    if (spec.prompt.startsWith(rankedUsagePrompt)) {
      costUsd = spec.newBranch === true ? 2.7 : 3.45;
    }
    const simulateLimit = spec.newBranch === true && spec.prompt === limitPrompt;
    // Let the test open the running view before sending the live limit event.
    const result = simulateLimit
      ? `process.stdin.once("data", () => {
          process.stdin.destroy();
          ${emit({
            type: "rate_limited",
            payload: { resetAt: new Date(Date.now() - 60_000).toISOString() },
          })}
        });`
      : spec.prompt === "fail on purpose"
        ? `${emit({
            type: "error",
            payload: { message: "fixture failed", retryable: false, code: null },
          })}
process.exit(1);`
        : "process.stdin.resume();";
    const completion =
      spec.prompt === "complete the task"
        ? `require("node:fs").writeFileSync("HANDOFF.md", ${JSON.stringify("# Handoff\n\nThe fixture task is complete.\n")});
${emit({ type: "finished", payload: { outcome: "succeeded" } })}`
        : result;
    const fileEvents =
      spec.prompt === "report changes"
        ? [
            emit({
              type: "file_changed",
              payload: { path: "notes.txt", change: "added", previousPath: null },
            }),
            emit({
              type: "file_changed",
              payload: { path: "notes.txt", change: "modified", previousPath: null },
            }),
            emit({
              type: "file_changed",
              payload: { path: "obsolete.txt", change: "deleted", previousPath: null },
            }),
          ].join("\n")
        : "";
    return `
      ${emit({ type: "started", payload: { adapter: spec.adapter, adapterVersion: "1.0.0" } })}
      ${emit({ type: "activity", payload: { summary: simulateLimit ? limitActivity : "Working on task" } })}
      ${emit({ type: "command", payload: { command: "pnpm test", exitCode: 0 } })}
      ${emit({ type: "usage", payload: { inputTokens: 1200, outputTokens: 340, cacheTokens: 0, costUsd, exact: spec.prompt !== subscriptionUsagePrompt } })}
      ${fileEvents}
      ${completion}`;
  });
  return {
    id: "claude-code",
    version: fake.version,
    detect: () => fake.detect(),
    start: (spec, context) => fake.start(spec, context),
    send: (runId, message) => fake.send(runId, message),
    pause: (runId) => {
      if (refusedPauses.delete(runId))
        return Promise.reject(new Error("Fixture refused one pause"));
      return fake.pause(runId);
    },
    stop: (runId) => fake.stop(runId),
  };
}

let app: ElectronApplication | undefined;
let page: Page;
let daemon: RunnerDaemon | undefined;
let startRunner: () => Promise<RunnerDaemon>;
let folder: string;
let serverUrl: string;
let harnessRefresh: RefreshSessionRequest;
let harnessTokens: TokenPair;
let dataDir: string;
let rendererCoverage: RendererCoverage | undefined;

async function saveTextTo(
  fileName: string,
  clickExport: () => Promise<void>,
  finalText = "",
): Promise<string> {
  if (app === undefined) throw new Error("The desktop app has not started");
  const output = join(dataDir, fileName);
  // Choose the destination at the native picker boundary. The renderer, IPC and disk write
  // all run through the shipped export action.
  const restore = await app.evaluateHandle(({ dialog }, path) => {
    const original = Reflect.getOwnPropertyDescriptor(dialog, "showSaveDialog");
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath: path });
    return () => {
      if (original === undefined) {
        Reflect.deleteProperty(dialog, "showSaveDialog");
      } else {
        Reflect.defineProperty(dialog, "showSaveDialog", original);
      }
    };
  }, output);
  try {
    await clickExport();
    let saved = "";
    await expect
      .poll(async () => {
        saved = await readFile(output, "utf8").catch(() => "");
        return saved.length > 0 && saved.endsWith(finalText);
      })
      .toBe(true);
    return saved;
  } finally {
    await restore.evaluate((restoreDialog) => {
      restoreDialog();
    });
    await restore.dispose();
  }
}

async function bearer(): Promise<string> {
  if (Date.parse(harnessTokens.accessExpiresAt) > Date.now() + 5_000) {
    return harnessTokens.accessToken;
  }
  const res = await fetch(`${serverUrl}/v1/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(harnessRefresh),
  });
  expect(res.status).toBe(200);
  harnessTokens = TokenPair.parse(await res.json());
  harnessRefresh = { ...harnessRefresh, refreshToken: harnessTokens.refreshToken };
  return harnessTokens.accessToken;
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
  rendererCoverage = await collectRendererCoverage(win);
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

// The menu closes before the preferences IPC round trip and React render finish.
async function expectShellLocale(locale: "ar" | "en"): Promise<void> {
  const dir = locale === "ar" ? "rtl" : "ltr";
  await page
    .locator(`html[lang="${locale}"][dir="${dir}"] .dw-sidebar`)
    .getByRole("button", { name: catalogs[locale]["shell.machines"], exact: true })
    .waitFor();
  const saved = await page.evaluate(() =>
    (globalThis as unknown as AppWindow).app.preferences.get(),
  );
  expect(saved.locale).toBe(locale);
}

// A failed assertion can race a pending locale write. Queue the reset after it
// and reload the shared window without changing the failed test's outcome.
async function restoreEnglishShell(): Promise<void> {
  await page.evaluate(() => (globalThis as unknown as AppWindow).app.preferences.setLocale("en"));
  await page.reload();
  await expectShellLocale("en");
}

async function signInAsOwner(): Promise<void> {
  const password = page.locator('input[type="password"]');
  await password.waitFor({ state: "visible" });
  await password.fill(OWNER.password);
  await password.press("Enter");
  await page.locator(".dw-app").waitFor({ state: "visible" });
}

describe("desktop shell", () => {
  const controlledRuns = new Set<string>();

  afterEach(async () => {
    await rendererCoverage?.capture();
    if (controlledRuns.size === 0) return;
    const { runs } = (await apiJson("/v1/runs?scope=active")) as {
      runs: { id: string; handoffFrom: string | null }[];
    };
    const ownedRuns = runs.filter(
      ({ id, handoffFrom }) =>
        controlledRuns.has(id) || (handoffFrom !== null && controlledRuns.has(handoffFrom)),
    );
    for (const id of controlledRuns) refusedPauses.delete(id);
    controlledRuns.clear();
    await Promise.all(
      ownedRuns.map(async ({ id }) => {
        await apiJson(`/v1/runs/${id}/stop`, { method: "POST" });
        await waitForCancelled(id);
      }),
    );
  }, 40_000);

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
    harnessTokens = tokens;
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
    startRunner = () =>
      RunnerDaemon.start({
        home: join(runnerHome, "Diwan"),
        adapters: [fakeClaude()],
        maxConcurrency: 2,
        keyStores,
        logger: pino({ level: "silent" }),
        scan: { env: { PATH: [bin, ...gitPaths].join(delimiter) } },
      });
    daemon = await startRunner();
    await eventually(async () => {
      const list = (await apiJson("/v1/runners")) as { runners: { state: string }[] };
      return list.runners.some((r) => r.state === "online") ? true : undefined;
    }, 30_000);

    // Reload so the window enters Sign-in with the owner present.
    await rendererCoverage?.capture();
    await page.reload();
    await signInAsOwner();
  }, 360_000);

  afterAll(async () => {
    await daemon?.stop().catch(() => undefined);
    try {
      await rendererCoverage?.stop();
    } finally {
      await app?.close().catch(() => undefined);
      if (dataDir) await stopNode(dataDir);
    }
  }, 60_000);

  it("configures the renderer’s V8 interpreter when collecting coverage", async () => {
    if (app === undefined) throw new Error("Expected the desktop to be running");
    const flags = await app.evaluate(({ app: electron }) =>
      electron.commandLine.getSwitchValue("js-flags"),
    );
    expect(flags.split(" ").includes("--no-sparkplug")).toBe(
      process.env["NODE_V8_COVERAGE"] !== undefined,
    );
  });

  it("serves the renderer from the app origin and denies dangerous permissions", async () => {
    expect(page.url()).toBe("https://app.diwan.localhost/index.html");
    const localAccess = await page.evaluate(async (url) => {
      const canRead = async (target: string) =>
        fetch(target).then(
          () => true,
          () => false,
        );
      return {
        file: await canRead("file:///diwan-e2e-renderer-test.txt"),
        node: await canRead(url),
      };
    }, `${serverUrl}/v1/health`);
    expect(localAccess).toEqual({ file: false, node: false });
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

  it("replays the owner change missed during sleep without exposing session credentials", async () => {
    if (!app) throw new Error("Electron did not start");
    const connected = () =>
      page.evaluate(
        async () => (await (globalThis as unknown as AppWindow).app.api.streamStatus()).connected,
      );
    await expect.poll(connected, { timeout: 15000 }).toBe(true);
    const keys = await page.evaluate(async () =>
      Object.keys(await (globalThis as unknown as AppWindow).app.session.get()).sort(),
    );
    expect(keys).toEqual(["ownerName", "status"]);
    const watch = await page.evaluateHandle(() => {
      const updates: number[] = [];
      const unsubscribe = (globalThis as unknown as AppWindow).app.api.onEvent((event) => {
        if (event.type === "owner.updated" && event.payload.timezone === "UTC")
          updates.push(event.seq);
      });
      return { updates, unsubscribe };
    });
    const changeZone = (timezone: string) =>
      apiJson("/v1/owner", { method: "PATCH", body: JSON.stringify({ timezone }) });
    try {
      await app.evaluate(({ powerMonitor }) => powerMonitor.emit("suspend"));
      try {
        await expect.poll(connected).toBe(false);
        await changeZone("UTC");
        expect(await watch.evaluate((state) => state.updates.length)).toBe(0);
      } finally {
        await app.evaluate(({ powerMonitor }) => powerMonitor.emit("resume"));
      }
      await expect.poll(connected, { timeout: 15000 }).toBe(true);
      await expect.poll(() => watch.evaluate((state) => state.updates.length)).toBe(1);
    } finally {
      await watch.evaluate((state) => {
        state.unsubscribe();
      });
      await watch.dispose();
      await changeZone(OWNER.timezone);
    }
  });

  it("rotates recovery codes on the node and removes them when the dialog is dismissed", async () => {
    const copy = catalogs.en;
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const codes = page.getByRole("dialog", { name: copy["prefs.security.newCodesTitle"] });
    const list = codes.getByRole("list", { name: copy["prefs.security.recoveryCodes"] });
    const rows = list.getByRole("listitem");

    await openDesktopPage("#/app/settings");
    await page
      .locator("main.dw-app__page")
      .getByRole("button", { name: copy["prefs.nav.appearance"], exact: true })
      .click();
    try {
      await settings.getByRole("button", { name: copy["prefs.nav.security"], exact: true }).click();
      const generate = settings.getByRole("button", { name: copy["prefs.security.regenerate"] });

      await generate.click();
      await expect.poll(() => rows.count()).toBe(10);
      const first = new Set(await rows.allTextContents());
      expect(first.size).toBe(10);
      const done = codes.getByRole("button", { name: copy["common.done"], exact: true });
      await done.click();
      await codes.waitFor({ state: "hidden" });
      expect(await page.locator(".dw-recovery-codes__list").count()).toBe(0);

      await generate.click();
      await expect.poll(() => rows.count()).toBe(10);
      const next = new Set(await rows.allTextContents());
      expect(next.size).toBe(10);
      expect([...next].some((code) => first.has(code))).toBe(false);
      await done.press("Escape");
      await codes.waitFor({ state: "hidden" });
      expect(await page.locator(".dw-recovery-codes__list").count()).toBe(0);
    } finally {
      if (await codes.isVisible()) await page.keyboard.press("Escape");
      if (await settings.isVisible()) await page.keyboard.press("Escape");
      await openDesktopPage("#/home");
    }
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
    onTestFailed(restoreEnglishShell);
    await langRadios.nth(1).click();
    await expectShellLocale("ar");
    await langRadios.nth(0).click();
    await expectShellLocale("en");
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
  });

  it("chooses an Assistant character by keyboard and keeps Settings open when cancelling the picker", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    await page
      .locator(".dw-sidebar")
      .getByRole("button", { name: copy["nav.settings"], exact: true })
      .click();
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    await settings
      .locator(".dw-settings-modal__nav")
      .getByRole("button", { name: copy["prefs.nav.appearance"], exact: true })
      .click();
    const trigger = settings.getByRole("button", {
      name: copy["appearance.character.label"],
      exact: true,
    });
    const picker = settings.getByRole("listbox", { name: copy["appearance.character.label"] });
    const focused = page.locator(":focus");
    const selected = picker.getByRole("option", { selected: true });
    const talin = picker.getByRole("option", { name: copy["character.talin"], exact: true });

    try {
      await trigger.press("Enter");
      await picker.waitFor();
      await expect.poll(() => selected.and(focused).count()).toBe(1);
      await page.keyboard.press("End");
      await expect.poll(() => talin.and(focused).count()).toBe(1);
      expect(await talin.getAttribute("aria-selected")).toBe("false");
      await page.keyboard.press("Escape");
      await picker.waitFor({ state: "hidden" });
      expect(await settings.isVisible()).toBe(true);
      await expect.poll(() => trigger.and(focused).count()).toBe(1);

      await page.keyboard.press("Enter");
      await picker.waitFor();
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      await expect.poll(() => picker.getByRole("option").nth(1).and(focused).count()).toBe(1);
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await picker.waitFor({ state: "hidden" });
      await trigger.getByText(copy["character.talin"], { exact: true }).waitFor();
      await expect.poll(() => trigger.and(focused).count()).toBe(1);
      await trigger.press("Enter");
      await expect.poll(() => talin.and(selected).and(focused).count()).toBe(1);
      await picker.getByRole("option", { name: copy["character.robot"], exact: true }).click();
      await trigger.getByText(copy["character.robot"], { exact: true }).waitFor();
    } finally {
      if (await picker.isVisible()) await page.keyboard.press("Escape");
      if (await settings.isVisible()) await page.keyboard.press("Escape");
      await settings.waitFor({ state: "hidden" });
    }
  });

  it("restores appearance choices after the renderer reloads", async () => {
    const copy = catalogs.en;
    const root = page.locator("html");
    const settings = page.locator("dialog.dw-settings-modal[open]");
    const appearance = settings.locator(".dw-settings-modal__nav").getByRole("button", {
      name: copy["prefs.nav.appearance"],
      exact: true,
    });
    const toolbarSearch = page.locator(".dw-toolbar-search");
    const searchLabel = copy["palette.placeholder"];
    const contrast = settings.getByRole("switch", {
      name: copy["appearance.highContrast.label"],
      exact: true,
    });

    async function openAppearance(): Promise<void> {
      await page
        .locator(".dw-sidebar")
        .getByRole("button", {
          name: copy["nav.settings"],
          exact: true,
        })
        .click();
      await appearance.click();
    }

    async function checkTheme(theme: "dark" | "system", accent: "teal" | "iris"): Promise<void> {
      await expect
        .poll(() => root.getAttribute("data-theme"))
        .toBe(theme === "dark" ? "dark" : null);
      await expect.poll(() => root.getAttribute("data-accent")).toBe(accent);
      await expect
        .poll(() =>
          page.evaluate(
            async () => (await (globalThis as unknown as AppWindow).app.preferences.get()).ui,
          ),
        )
        .toMatchObject({ theme, accent });
    }

    await openAppearance();
    await settings
      .getByRole("button", { name: copy["appearance.theme.dark"], exact: true })
      .click();
    await expect.poll(() => root.getAttribute("data-theme")).toBe("dark");
    await settings
      .getByRole("button", { name: copy["appearance.accent.teal"], exact: true })
      .click();
    await checkTheme("dark", "teal");
    await settings.getByText(copy["appearance.toolbarLabels.iconOnly"], { exact: true }).click();
    await expect.poll(() => toolbarSearch.getAttribute("data-icon-only")).toBe("true");
    await contrast.click();
    await expect.poll(() => root.getAttribute("data-contrast")).toBe("high");
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await (globalThis as unknown as AppWindow).app.preferences.get()).ui,
        ),
      )
      .toMatchObject({ toolbarLabels: "icon-only", highContrast: true });

    await rendererCoverage?.capture();
    await page.reload();
    await page.locator(".dw-app").waitFor();
    await checkTheme("dark", "teal");
    await expect.poll(() => root.getAttribute("data-contrast")).toBe("high");
    expect(await toolbarSearch.innerText()).toBe("");
    expect(await toolbarSearch.getAttribute("aria-label")).toBe(searchLabel);
    expect(await page.getByRole("button", { name: searchLabel, exact: true }).count()).toBe(1);

    await openAppearance();
    await settings.getByText(copy["appearance.toolbarLabels.iconAndText"], { exact: true }).click();
    await expect.poll(() => toolbarSearch.getAttribute("data-icon-only")).toBeNull();
    await contrast.click();
    await expect.poll(() => root.getAttribute("data-contrast")).toBeNull();
    await settings
      .getByRole("button", { name: copy["appearance.theme.system"], exact: true })
      .click();
    await expect.poll(() => root.getAttribute("data-theme")).toBeNull();
    await settings
      .getByRole("button", { name: copy["appearance.accent.iris"], exact: true })
      .click();
    await checkTheme("system", "iris");
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
  });

  it("keeps the desktop background static when the OS requests reduced motion", async () => {
    const selector = ".dw-app > .dw-backdrop .dw-backdrop__petal--iris";
    const iris = page.locator(selector);
    await iris.waitFor();
    const animationName = () =>
      page.evaluate<string>(
        `getComputedStyle(document.querySelector(${JSON.stringify(selector)})).animationName`,
      );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(animationName).toBe("dw-backdrop-glow-sea-iris");
    try {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect.poll(animationName).toBe("none");
      await expect.poll(() => iris.isVisible()).toBe(true);
    } finally {
      await page.emulateMedia({ reducedMotion: null });
    }
  });

  it("opens a setting from search, focuses its label, and applies it by keyboard", async () => {
    const copy = catalogs.en;
    await page
      .locator(".dw-sidebar")
      .getByRole("button", { name: copy["nav.settings"], exact: true })
      .click();
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const search = settings.getByRole("searchbox", { name: copy["prefs.searchPlaceholder"] });

    await search.fill("does-not-match-any-setting");
    await settings.getByText(copy["prefs.search.empty"], { exact: true }).waitFor();
    await settings.getByRole("button", { name: copy["prefs.search.clear"], exact: true }).click();
    await expect.poll(() => search.inputValue()).toBe("");
    await expect.poll(() => search.and(page.locator(":focus")).count()).toBe(1);

    const contrastLabel = copy["appearance.highContrast.label"];
    await search.fill(contrastLabel);
    const result = settings
      .locator(".dw-settings-row")
      .filter({ has: page.getByText(contrastLabel, { exact: true }) });
    await result.getByRole("button", { name: copy["common.open"], exact: true }).press("Enter");
    const focusedLabel = settings
      .locator(".dw-settings-row__label:focus")
      .filter({ hasText: contrastLabel });
    await focusedLabel.waitFor();

    const toggle = settings.getByRole("switch", { name: contrastLabel, exact: true });
    const root = page.locator("html");
    await expect.poll(() => toggle.getAttribute("aria-checked")).toBe("false");
    await page.keyboard.press("Tab");
    await expect.poll(() => toggle.and(page.locator(":focus")).count()).toBe(1);
    await page.keyboard.press("Space");
    await expect.poll(() => toggle.getAttribute("aria-checked")).toBe("true");
    await expect.poll(() => root.getAttribute("data-contrast")).toBe("high");
    await page.keyboard.press("Space");
    await expect.poll(() => root.getAttribute("data-contrast")).toBeNull();
    const bounds = await settings.boundingBox();
    if (!bounds) throw new Error("Settings dialog has no bounds");
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(4, 4);
    await page.mouse.up();
    expect(await settings.isVisible()).toBe(true);
    await page.mouse.click(4, 4);
    await settings.waitFor({ state: "hidden" });
  });

  it("moves keyboard focus within the Machines menu and restores it on Escape", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    const trigger = page.locator("button.dw-machines-row");
    await trigger.press("Enter");
    const menu = page.getByRole("menu", { name: copy["shell.machines"], exact: true });
    const items = menu.getByRole("menuitem");
    const focused = page.locator(":focus");
    await menu.waitFor();
    await expect.poll(() => items.first().and(focused).count()).toBe(1);
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => items.nth(1).and(focused).count()).toBe(1);
    await page.keyboard.press("End");
    await expect.poll(() => items.last().and(focused).count()).toBe(1);
    await page.keyboard.press("Home");
    await expect.poll(() => items.first().and(focused).count()).toBe(1);
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    expect(await trigger.and(focused).count()).toBe(1);
  });

  it("keeps the account menu reachable by keyboard and pointer after switching to Arabic", async () => {
    await openDesktopPage("#/home");
    const sidebar = page.locator(".dw-sidebar");
    const toggle = sidebar.locator(".dw-sidebar__toggle");
    const account = sidebar.locator("button.dw-account-row");
    const menu = page.getByRole("menu", { name: OWNER.fullName, exact: true });
    const arabic = menu.getByRole("menuitem", { name: "العربية", exact: true });
    const focused = page.locator(":focus");
    const startMode = await sidebar.getAttribute("data-mode");

    onTestFailed(restoreEnglishShell);
    try {
      await account.press("Enter");
      await menu.waitFor();
      await page.keyboard.press("End");
      await expect
        .poll(() =>
          menu
            .getByRole("menuitem", {
              name: catalogs.en["signIn.action.signOut"],
              exact: true,
            })
            .and(focused)
            .count(),
        )
        .toBe(1);
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      await expect.poll(() => arabic.and(focused).count()).toBe(1);
      await page.keyboard.press("Enter");
      await menu.waitFor({ state: "hidden" });
      await expectShellLocale("ar");

      if (startMode !== "collapsed") await toggle.click();
      await expect.poll(() => sidebar.getAttribute("data-mode")).toBe("collapsed");
      await account.press("Enter");
      await menu.waitFor();
      const bounds = await menu.boundingBox();
      const sidebarBounds = await sidebar.boundingBox();
      const width = await page.evaluate(
        () => (globalThis as unknown as { innerWidth: number }).innerWidth,
      );
      if (bounds === null || sidebarBounds === null) throw new Error("Account menu bounds missing");
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(sidebarBounds.x + sidebarBounds.width);

      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      await expect.poll(() => account.and(focused).count()).toBe(1);
      await account.click();
      await menu.waitFor();
      await page
        .getByRole("heading", { name: catalogs.ar["home.runningNow"], exact: true })
        .click();
      await menu.waitFor({ state: "hidden" });

      await account.click();
      await menu.getByRole("menuitem", { name: "English", exact: true }).click();
      await expectShellLocale("en");
    } finally {
      if (await menu.isVisible()) await page.keyboard.press("Escape");
      if ((await sidebar.getAttribute("data-mode")) !== startMode) await toggle.click();
    }
  });

  it("keeps the Machines menu usable in the collapsed sidebar and dismisses it on navigation", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    const sidebar = page.locator(".dw-sidebar");
    const toggle = sidebar.locator(".dw-sidebar__toggle");
    const trigger = sidebar.locator("button.dw-machines-row");
    const menu = page.getByRole("menu", { name: copy["shell.machines"], exact: true });
    const addMachine = menu.getByRole("menuitem", {
      name: copy["machines.addMachine"],
      exact: true,
    });
    const focused = page.locator(":focus");
    try {
      await toggle.click();
      await expect.poll(() => sidebar.getAttribute("data-mode")).toBe("collapsed");
      await trigger.press("Enter");
      await menu.waitFor();
      await page.keyboard.press("ArrowUp");
      await expect.poll(() => addMachine.and(focused).count()).toBe(1);
      await addMachine.press("Enter");
      await menu.waitFor({ state: "hidden" });
      const dialog = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await trigger.click();
      await menu.waitFor();
      await trigger.click();
      await menu.waitFor({ state: "hidden" });
      await trigger.press("Enter");
      await menu.waitFor();
      await page.keyboard.press("Tab");
      await menu.waitFor({ state: "hidden" });
    } finally {
      if ((await sidebar.getAttribute("data-mode")) === "collapsed") await toggle.click();
    }
  });

  it("remembers terminal font and size together after reloading the desktop window", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/overview");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const terminal = settings.getByRole("button", {
      name: copy["prefs.nav.terminal"],
      exact: true,
    });
    const font = settings.getByRole("combobox", { name: copy["prefs.terminal.fontFamily"] });
    const size = settings.locator(".dw-settings-row").filter({
      has: page.getByText(copy["prefs.terminal.fontSize"], { exact: true }),
    });
    const readPreferences = () =>
      page.evaluate(() => (globalThis as unknown as AppWindow).app.preferences.get());
    async function openTerminalSettings(): Promise<void> {
      await page
        .locator(".dw-sidebar")
        .getByRole("button", { name: copy["nav.settings"], exact: true })
        .click();
      await terminal.click();
      await font.waitFor();
    }
    await openTerminalSettings();
    const before = await readPreferences();
    const originalFont = await font.inputValue();
    const originalSize = before.ui?.terminalFontSize ?? 13;
    const selectFont = originalFont === "fira-code" ? "caskaydia-cove" : "fira-code";
    const changeSize = originalSize < 24 ? "+" : "−";
    const expectedSize = changeSize === "+" ? originalSize + 1 : originalSize - 1;
    try {
      await font.selectOption(selectFont);
      await size.getByRole("button", { name: changeSize, exact: true }).click();
      await size.getByText(`${String(expectedSize)} px`, { exact: true }).waitFor();
      await expect.poll(readPreferences).toMatchObject({
        ui: { fontTerminal: selectFont, terminalFontSize: expectedSize },
      });
      await rendererCoverage?.capture();
      await page.reload();
      await openTerminalSettings();
      expect(await font.inputValue()).toBe(selectFont);
      await size.getByText(`${String(expectedSize)} px`, { exact: true }).waitFor();
      expect(await page.locator("html").getAttribute("data-font-terminal")).toBe(selectFont);
    } finally {
      if (await settings.isVisible()) {
        await font.selectOption(originalFont);
        await size
          .getByRole("button", { name: changeSize === "+" ? "−" : "+", exact: true })
          .click();
        await expect.poll(readPreferences).toMatchObject({
          ui: { fontTerminal: originalFont, terminalFontSize: originalSize },
        });
        await page.keyboard.press("Escape");
      }
    }
  });

  it("opens and closes Command Palette, Assistant panel, and Side Workspace", async () => {
    if (process.platform !== "darwin") {
      const copy = catalogs.en;
      const controls = page.getByRole("group", { name: copy["appMenu.window"], exact: true });
      const close = controls.getByRole("button", { name: copy["window.close"], exact: true });
      const minimize = controls.getByRole("button", { name: copy["window.minimize"], exact: true });
      const zoom = controls.getByRole("button", { name: copy["window.maximize"], exact: true });
      const focused = page.locator(":focus");
      await close.press("Tab");
      await expect.poll(() => minimize.and(focused).count()).toBe(1);
      await minimize.press("Tab");
      await expect.poll(() => zoom.and(focused).count()).toBe(1);
    }

    // Command Palette
    await page.locator(".dw-toolbar-search").click();
    const palette = page.locator("dialog.dw-cmd-palette[open]");
    await palette.waitFor({ state: "visible" });
    await expect
      .poll(() => palette.getByRole("combobox").and(page.locator(":focus")).count())
      .toBe(1);
    const paletteBounds = await palette.boundingBox();
    if (!paletteBounds) throw new Error("Command Palette dialog has no bounds");
    await page.mouse.move(
      paletteBounds.x + paletteBounds.width / 2,
      paletteBounds.y + paletteBounds.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(4, 4);
    await page.mouse.up();
    expect(await palette.isVisible()).toBe(true);
    await page.keyboard.press("Escape");
    await palette.waitFor({ state: "hidden" });

    // Assistant and Inbox keep keyboard focus in the open panel and return it on Escape.
    const assistant = page.locator(".dw-toolbar-assistant");
    await assistant.press("Enter");
    const sidePanel = page.locator(".dw-side-panel");
    await sidePanel.waitFor({ state: "visible" });
    const focused = page.locator(":focus");
    const initialControl = sidePanel.getByRole("tab", { name: catalogs.en["inbox.title"] });
    await expect.poll(() => initialControl.and(focused).count()).toBe(1);
    await page.keyboard.press("Shift+Tab");
    await expect.poll(() => sidePanel.locator(":focus").count()).toBe(1);
    expect(await initialControl.and(focused).count()).toBe(0);
    await page.keyboard.press("Tab");
    await expect.poll(() => initialControl.and(focused).count()).toBe(1);
    await page.keyboard.press("Escape");
    await sidePanel.waitFor({ state: "hidden" });
    await expect.poll(() => assistant.and(focused).count()).toBe(1);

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

    const pause = page
      .locator("header.dw-app__toolbar")
      .getByRole("button", { name: catalogs.en["shell.pauseAll"], exact: true });
    await pause.press("Enter");
    const noRuns = page.getByRole("dialog", { name: catalogs.en["shell.pauseModal.title"] });
    await noRuns.getByText(catalogs.en["shell.pauseModal.noRuns"], { exact: true }).waitFor();
    expect(
      await noRuns
        .getByRole("button", { name: catalogs.en["shell.pauseAll"], exact: true })
        .isEnabled(),
    ).toBe(false);
    await page.keyboard.press("Escape");
    await noRuns.waitFor({ state: "hidden" });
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

  it("opens a spelling suggestion by keyboard and uses the assistant to read live node usage", async () => {
    const copy = catalogs.en;
    const trigger = page.locator(".dw-toolbar-search");
    const palette = page.getByRole("dialog", { name: copy["palette.placeholder"] });
    const search = palette.getByRole("combobox");
    await trigger.click();
    await search.fill("libray");
    await palette
      .getByText(copy["palette.didYouMean"].replace("{suggestion}", "library"))
      .waitFor();
    const suggestion = palette.getByRole("option", { name: copy["nav.library"], exact: true });
    await search.press("ArrowDown");
    await expect.poll(() => suggestion.getAttribute("aria-selected")).toBe("true");
    await search.press("Enter");
    await page.waitForURL((url) => url.hash === "#/library");
    await palette.waitFor({ state: "hidden" });

    const query = "Show usage for the current installation";
    await trigger.click();
    await search.fill(query);
    await palette.getByText(copy["palette.noQueryMatches"].replace("{query}", query)).waitFor();
    await search.press("Control+Enter");
    await palette.waitFor({ state: "hidden" });
    const assistant = page.locator(".dw-side-panel");
    const draft = assistant.getByPlaceholder(copy["assistant.placeholder"]);
    await expect.poll(() => draft.inputValue()).toBe(query);
    const usage = UsageSummary.parse(await apiJson("/v1/usage?period=today"));
    const cost = (usage.totals.exactCostUsd + usage.totals.estimatedCostUsd).toFixed(2);
    const reply = copy["assistant.local.usageReply"]
      .replace("{cost}", `$${cost}`)
      .replace("{accounts}", String(usage.accounts.length));
    const send = assistant.getByRole("button", { name: copy["assistant.send"], exact: true });
    await draft.press("End");
    await draft.press("Shift+Enter");
    expect(await draft.inputValue()).toBe(`${query}\n`);
    await draft.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    expect(await draft.inputValue()).toBe(`${query}\n`);
    expect(await assistant.getByText(reply, { exact: true }).count()).toBe(0);
    await draft.press("Enter");
    await assistant.getByText(reply, { exact: true }).waitFor();
    expect(await draft.inputValue()).toBe("");

    const { runners } = RunnerList.parse(await apiJson("/v1/runners"));
    const online = runners.filter(({ state }) => state === "online");
    await draft.fill("Which machines are online?");
    await send.click();
    const machines = copy["assistant.local.machinesReply"]
      .replace("{online}", String(online.length))
      .replace("{total}", String(runners.length))
      .replace("{names}", online.map(({ name }) => name).join(", ") || "—");
    await assistant.getByText(machines, { exact: true }).waitFor();
    await assistant.getByRole("button", { name: copy["nav.usage"], exact: true }).click();
    await page.waitForURL((url) => url.hash === "#/usage");
    await assistant
      .locator(".dw-side-panel__win-actions")
      .getByRole("button", { name: copy["common.close"], exact: true })
      .click();
  });

  it("keeps spelling suggestions separate from exact matches and exposes the active command", async () => {
    const copy = catalogs.en;
    await page.locator(".dw-toolbar-search").click();
    const palette = page.getByRole("dialog", { name: copy["palette.placeholder"] });
    const search = palette.getByRole("combobox");
    const library = palette.getByRole("option", { name: copy["nav.library"], exact: true });
    const suggestion = palette.getByText(
      copy["palette.didYouMean"].replace("{suggestion}", "library"),
      { exact: true },
    );

    await page.mouse.move(4, 4);
    try {
      await search.fill("librarry");
      await suggestion.waitFor();
      await search.fill("librery");
      await suggestion.waitFor();
      await search.fill("librayr");
      await suggestion.waitFor();
      await expect.poll(() => library.getAttribute("aria-selected")).toBe("false");

      const options = palette.getByRole("option");
      const optionIds = await options.evaluateAll((items: readonly { id: string }[]) =>
        items.map(({ id }) => id),
      );
      const activeId = await search.getAttribute("aria-activedescendant");
      const index = activeId === null ? -1 : optionIds.indexOf(activeId);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(optionIds.length).toBeGreaterThan(1);
      const previousIndex = (index + optionIds.length - 1) % optionIds.length;

      await search.press("ArrowUp");
      await expect
        .poll(() => options.nth(previousIndex).getAttribute("aria-selected"))
        .toBe("true");
      await expect
        .poll(() => search.getAttribute("aria-activedescendant"))
        .toBe(optionIds[previousIndex]);

      await search.fill("  ＬＩＢＲＡＲＹ  ");
      await suggestion.waitFor({ state: "hidden" });
      await expect.poll(() => library.getAttribute("aria-selected")).toBe("true");

      const question = "library zqx";
      await search.fill(question);
      await palette
        .getByText(copy["palette.noQueryMatches"].replace("{query}", question))
        .waitFor();
      await library.waitFor({ state: "hidden" });
      await expect
        .poll(() =>
          palette
            .getByRole("option", { name: copy["palette.askQuery"].replace("{query}", question) })
            .getAttribute("aria-selected"),
        )
        .toBe("true");
    } finally {
      await search.press("Escape");
      await palette.waitFor({ state: "hidden" });
    }
  });

  it("keeps Home readable while the node restarts and refreshes after reconnect", async () => {
    const copy = catalogs.en;
    await page.evaluate(() => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = "#/home";
    });
    const banner = page.locator('.dw-banner[data-tone="offline"]');
    const processes = page.getByRole("table", { name: copy["installation.processes"] });
    const api = processes.getByRole("row").filter({ hasText: copy["system.apiStatus"] });
    await banner.waitFor({ state: "detached", timeout: 30_000 });
    await controlNode(dataDir, "stop");
    let restartStartedAt: number;
    try {
      await banner.waitFor({ timeout: 30_000 });
      await page.getByRole("heading", { name: "Running now" }).waitFor();
      await page.locator(".dw-toolbar-assistant").click();
      const assistant = page.locator(".dw-side-panel");
      try {
        await assistant.getByPlaceholder(copy["assistant.placeholder"]).fill("What did I spend?");
        await assistant.getByRole("button", { name: copy["assistant.send"], exact: true }).click();
        const reply = assistant.locator(".dw-assistant-msg").filter({
          has: page.getByText(copy["assistant.local.unavailable"], { exact: true }),
        });
        await reply.waitFor();
        expect(await reply.getByRole("button").count()).toBe(0);
      } finally {
        await assistant
          .locator(".dw-side-panel__win-actions")
          .getByRole("button", { name: copy["common.close"], exact: true })
          .click();
      }
      await openDesktopPage("#/system");
      await api.getByText(copy["system.offline"], { exact: true }).waitFor();
      await page.getByRole("tabpanel").getByRole("alert").waitFor();
    } finally {
      restartStartedAt = Date.now();
      await controlNode(dataDir, "start");
    }
    await banner.waitFor({ state: "detached", timeout: 60_000 });
    const health = (await apiJson("/v1/health")) as { version: string };
    await page
      .getByRole("button", { name: copy["controlPlane.action.retry"], exact: true })
      .click();
    await api.getByRole("cell", { name: health.version, exact: true }).waitFor();
    await api.getByText(copy["system.connected"], { exact: true }).waitFor();
    await page.getByRole("tabpanel").getByRole("alert").waitFor({ state: "hidden" });
    await page.evaluate(() => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = "#/usage";
    });
    await expect
      .poll(() => page.getByRole("heading", { name: "Runs today" }).isVisible(), {
        timeout: 45_000,
      })
      .toBe(true);

    await waitForRunner(restartStartedAt);
  });

  // The desktop can reconnect or show a paused run before the runner's new hello.
  async function waitForRunner(restartStartedAt: number): Promise<void> {
    await expect
      .poll(
        async () => {
          const { runners } = RunnerList.parse(await apiJson("/v1/runners"));
          const runner = runners.find(({ id }) => id === daemon?.machine.runnerId);
          return (
            daemon?.state === "online" &&
            runner?.state === "online" &&
            Date.parse(runner.lastHeartbeatAt ?? "") >= restartStartedAt
          );
        },
        { timeout: 60_000 },
      )
      .toBe(true);
  }

  async function startFixtureRun(title: string, prompt: string): Promise<string> {
    const { runners } = (await apiJson("/v1/runners")) as { runners: { id: string }[] };
    const runnerId = runners[0]?.id;
    expect(runnerId).toBeTruthy();

    const providerAccountId = await eventually(async () => {
      const list = (await apiJson("/v1/provider-accounts")) as {
        accounts: { id: string; kind: string; runnerId?: string; state: string }[];
      };
      return list.accounts.find(
        (account) =>
          account.kind === "localCli" &&
          account.runnerId === runnerId &&
          account.state === "active",
      )?.id;
    }, 30_000);

    const run = (await apiJson("/v1/runs", {
      method: "POST",
      body: JSON.stringify({ runnerId, providerAccountId, folder, title, prompt }),
    })) as { id: string };
    return run.id;
  }

  async function waitForCancelled(id: string): Promise<void> {
    await expect
      .poll(async () => ((await apiJson(`/v1/runs/${id}`)) as { state: string }).state, {
        timeout: 30_000,
      })
      .toBe("cancelled");
    await daemon?.runs.settled(id);
  }

  it("puts terminal failures in Home’s Needs you section", async () => {
    const title = "Failed fixture run";
    const runId = await startFixtureRun(title, "fail on purpose");
    await eventually(async () => {
      const run = (await apiJson(`/v1/runs/${runId}`)) as { state: string };
      return run.state === "failed" ? true : undefined;
    }, 30_000);
    await page.evaluate(() => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = "#/home";
    });
    await page.locator('section[aria-labelledby="needs-you"]').getByText(title).click();
    await page.waitForURL((url) => url.hash === `#/runs/${runId}`);
    await page.getByText("Run failed").waitFor({ timeout: 30_000 });
    await page.getByRole("tab", { name: "Terminal" }).click();
    await page.locator(".xterm-rows").getByText("fixture failed", { exact: false }).waitFor();

    await openDesktopPage("#/board");
    const inbox = page
      .locator("header.dw-app__toolbar")
      .getByRole("button", { name: catalogs.en["inbox.title"], exact: true });
    await inbox.click();
    const panel = page.locator(".dw-side-panel");
    const notification = panel.locator(".dw-notification-item").filter({ hasText: title });
    await expect.poll(() => notification.getAttribute("data-read")).toBe("false");
    await notification.getByRole("button", { name: title, exact: true }).press("Enter");
    await page.waitForURL((url) => url.hash === `#/runs/${runId}`);
    await panel.waitFor({ state: "hidden" });
    await inbox.click();
    await expect.poll(() => notification.getAttribute("data-read")).toBe("true");
    await panel
      .locator(".dw-side-panel__win-actions")
      .getByRole("button", { name: catalogs.en["common.close"], exact: true })
      .click();

    await openDesktopPage("#/board");
    const card = page.getByRole("button", { name: title, exact: true });
    await card.press("Enter");
    const details = page.getByRole("complementary", { name: title, exact: true });
    await details.getByRole("heading", { name: title, exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await expect.poll(() => details.isVisible()).toBe(false);
    await expect.poll(() => card.and(page.locator(":focus")).count()).toBe(1);
    await card.press("Enter");
    await details.waitFor();
    await page.mouse.click(4, 4);
    await expect.poll(() => details.isVisible()).toBe(false);
    await card.press("Enter");
    await details.getByRole("button", { name: catalogs.en["board.sheet.openFull"] }).press("Enter");
    await page.waitForURL((url) => url.hash === `#/runs/${runId}`);
  });

  async function openOverview(): Promise<void> {
    await page.evaluate(() => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = "#/overview";
    });
  }

  async function overviewProgress(): Promise<string[]> {
    const complete = page.locator(".dw-overview__setup-chip");
    const checklist = page.locator(".dw-setup");
    if (await complete.isVisible()) await complete.click();
    return checklist
      .locator(".dw-checklist-item")
      .evaluateAll((items) =>
        items.map(
          (item) =>
            (item as { getAttribute(name: string): string | null }).getAttribute("data-state") ??
            "",
        ),
      );
  }

  it("starts a live run through the node and runner, streams events, and survives quit", async () => {
    const copy = catalogs.en;
    const title = "E2E behavioral run";
    const runnerId = daemon?.machine.runnerId;
    const { accounts } = ProviderAccountList.parse(await apiJson("/v1/provider-accounts"));
    const localAccount = accounts.find(
      (item) => item.runnerId === runnerId && item.provider === "claude" && item.state === "active",
    );
    if (runnerId === undefined || localAccount === undefined) {
      throw new Error("Expected an enrolled runner with an active Claude account");
    }

    await openDesktopPage("#/agents");
    await page
      .locator(".dw-agents-page__head")
      .getByRole("button", { name: copy["home.startRun"], exact: true })
      .click();
    const start = page.getByRole("dialog", { name: copy["start.title"], exact: true });
    let runId: string;
    try {
      const submit = start.getByRole("button", { name: copy["start.submit"], exact: true });
      const machine = start.getByLabel(copy["start.machine"], { exact: true });
      const account = start.getByLabel(copy["start.agent"], { exact: true });

      await expect.poll(() => submit.isEnabled()).toBe(false);
      await expect.poll(() => machine.inputValue(), { timeout: 30_000 }).toBe(runnerId);
      await expect.poll(() => account.inputValue(), { timeout: 30_000 }).toBe(localAccount.id);

      await start.getByLabel(copy["start.folder"], { exact: true }).fill(` ${folder} `);
      await start.getByLabel(copy["start.taskTitle"], { exact: true }).fill(` ${title} `);
      const prompt = start.getByLabel(copy["start.prompt"], { exact: true });
      await prompt.fill("   ");
      await expect.poll(() => submit.isEnabled()).toBe(false);
      await prompt.fill(" work on task ");
      await submit.click();
      await start.waitFor({ state: "hidden" });
      await page.waitForURL((url) => url.hash.startsWith("#/runs/"));
      runId = new URL(page.url()).hash.slice("#/runs/".length);
    } finally {
      if (await start.isVisible()) await page.keyboard.press("Escape");
    }
    controlledRuns.add(runId);
    expect(Run.parse(await apiJson(`/v1/runs/${runId}`))).toMatchObject({
      title,
      runnerId,
      providerAccountId: localAccount.id,
      folder,
    });

    await page
      .locator(".dw-timeline-event")
      .getByText("Working on task", { exact: true })
      .waitFor({ state: "visible", timeout: 30_000 });

    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByText("Paused at a checkpoint").waitFor({ timeout: 30_000 });
    await waitForCheckpoint(runId);
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.waitForURL(
      (url) => url.hash !== `#/runs/${runId}` && url.hash.startsWith("#/runs/"),
    );
    await page
      .locator(".dw-timeline-event")
      .getByText("Working on task", { exact: true })
      .waitFor();
    const resumedId = new URL(page.url()).hash.replace("#/runs/", "");

    await openOverview();
    const progress = ["done", "done", "done", "locked", "locked", "locked"];
    await expect.poll(overviewProgress, { timeout: 30_000 }).toEqual(progress);

    // Quit Electron and verify the run is still active on the node.
    await rendererCoverage?.stop();
    rendererCoverage = undefined;
    await app?.close();
    app = undefined;

    const after = (await apiJson(`/v1/runs/${resumedId}`)) as { state: string };
    expect(["running", "starting"]).toContain(after.state);

    page = await launch(dataDir);
    await page.locator(".dw-app").waitFor({ timeout: 60_000 });
    await openOverview();
    await expect.poll(overviewProgress, { timeout: 30_000 }).toEqual(progress);

    await page.evaluate((id) => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = `#/runs/${id}`;
    }, resumedId);
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await page.getByText("Stopped", { exact: true }).first().waitFor({ timeout: 30_000 });
    await waitForCancelled(resumedId);
  });

  it("shows runner file changes, keeps the latest change per path, and opens their run from Library", async () => {
    const copy = catalogs.en;
    const title = "Run with file changes";
    await openDesktopPage("#/library");
    await page.getByText(copy["library.empty.title"], { exact: true }).waitFor();
    const id = await startFixtureRun(title, "report changes");
    controlledRuns.add(id);
    const run = Run.parse(await apiJson(`/v1/runs/${id}`));
    await page.locator(".dw-toolbar-search").click();
    const palette = page.getByRole("dialog", { name: copy["palette.placeholder"] });
    const search = palette.getByRole("combobox");
    await search.fill(run.taskKey);
    const exact = palette.getByRole("option", { name: new RegExp(title) });
    await expect.poll(() => exact.getAttribute("aria-selected")).toBe("true");
    await search.press("Enter");
    await page.waitForURL((url) => url.hash === `#/runs/${id}`);
    await page.getByRole("heading", { name: new RegExp(title) }).waitFor();
    const files = page.getByRole("tab", { name: new RegExp(copy["run.tab.files"]) });
    await files.click();

    const panel = page.getByRole("tabpanel");
    const notes = panel.getByRole("listitem").filter({ hasText: "notes.txt" });
    await notes.getByText(copy["run.file.modified"], { exact: true }).waitFor();
    await expect.poll(() => notes.count()).toBe(1);
    await panel
      .getByRole("listitem")
      .filter({ hasText: "obsolete.txt" })
      .getByText(copy["run.file.deleted"], { exact: true })
      .waitFor();

    await page.getByRole("tab", { name: copy["run.tab.terminal"], exact: true }).click();
    await page.locator(".xterm-rows").getByText("pnpm test", { exact: false }).waitFor();
    await openDesktopPage("#/library");
    const artifacts = page.locator(".dw-library-grid");
    const entry = artifacts.getByRole("button", { name: "obsolete.txt", exact: true });
    await expect.poll(() => entry.count()).toBe(1);
    await page.getByRole("tab", { name: copy["library.tab.skills"] }).click();
    await page.getByText(copy["library.skillsUnavailable"], { exact: true }).waitFor();
    await page.getByRole("tab", { name: copy["library.tab.artifacts"] }).click();
    await entry.press("Enter");
    await page.waitForURL((url) => url.hash === `#/runs/${id}`);
    await page.getByRole("heading", { name: new RegExp(title) }).waitFor();
  });

  it("keeps live runner output and changes tabs when the Side Workspace reopens", async () => {
    const copy = catalogs.en;
    const title = "Check terminal output across docking";
    await openOverview();
    const toggle = page
      .locator("header.dw-app__toolbar")
      .getByRole("button", { name: copy["sideWorkspace.toggle"], exact: true });
    const workspace = page.locator(".dw-side-workspace");
    await toggle.click();
    await workspace.getByRole("button", { name: /^Terminal/u }).click();
    await workspace
      .getByText(copy["sideWorkspace.noActiveRunTerminal.title"], { exact: true })
      .waitFor();

    const runId = await startFixtureRun(title, "report changes");
    controlledRuns.add(runId);
    const attach = workspace.getByRole("button", { name: title, exact: true });
    await attach.waitFor();
    await attach.press("Enter");
    const terminal = workspace.getByRole("tab", { name: title, exact: true });
    await terminal.waitFor();
    const output = workspace.locator(".dw-xterm").getByText("$ pnpm test", { exact: true });
    await output.waitFor();

    await workspace
      .getByRole("button", { name: copy["sideWorkspace.newTab"], exact: true })
      .click();
    await workspace.getByRole("button", { name: /^Changes/u }).click();
    const changes = workspace.getByRole("tab", { name: copy["sideWorkspace.tool.changes"] });
    await changes.waitFor();
    const dock = page.locator(".dw-app__dock-workspace");
    const nextDock = (await dock.getAttribute("data-dock")) === "bottom" ? "side" : "bottom";
    const dockLabel =
      copy[nextDock === "side" ? "sideWorkspace.dockSide" : "sideWorkspace.dockBottom"];
    await workspace.getByRole("button", { name: dockLabel, exact: true }).click();
    await expect.poll(() => dock.getAttribute("data-dock")).toBe(nextDock);
    const close = workspace
      .locator(".dw-side-workspace__actions")
      .getByRole("button", { name: copy["common.close"], exact: true });
    await close.click();
    await workspace.waitFor({ state: "hidden" });
    await toggle.click();
    await expect.poll(() => changes.getAttribute("aria-selected"), { timeout: 5_000 }).toBe("true");
    await changes.press("ArrowLeft");
    await expect.poll(() => terminal.getAttribute("aria-selected")).toBe("true");
    await expect.poll(() => terminal.and(page.locator(":focus")).count()).toBe(1);
    await output.waitFor();
    await terminal.press("End");
    await expect.poll(() => changes.getAttribute("aria-selected")).toBe("true");
    expect(await terminal.getAttribute("tabindex")).toBe("-1");
    await changes.press("Home");
    await expect.poll(() => terminal.and(page.locator(":focus")).count()).toBe(1);
    await close.click();
  });

  it("pauses a run from Overview and resumes it from its checkpoint", async () => {
    const title = "Run controlled from Overview";
    const id = await startFixtureRun(title, "work on the overview task");
    controlledRuns.add(id);
    await openOverview();
    const dashboard = page.locator(".dw-overview");
    const row = dashboard.locator(".dw-run-row").filter({ hasText: title });
    const pause = row.getByRole("button", { name: "Pause", exact: true });
    const resume = row.getByRole("button", { name: "Resume", exact: true });
    await row.getByText("Working on task", { exact: true }).waitFor();

    await pause.press("Enter");
    await waitForCheckpoint(id);
    await resume.waitFor();
    await resume.press("Enter");

    const successor = await eventually(async () => {
      const active = (await apiJson("/v1/runs?scope=active")) as {
        runs: { id: string; handoffFrom: string | null; state: string }[];
      };
      return active.runs.find((run) => run.handoffFrom === id && run.state === "running");
    }, 30_000);
    expect(successor.handoffFrom).toBe(id);
  });

  async function waitForCheckpoint(id: string): Promise<void> {
    await expect
      .poll(
        async () => {
          const { events } = (await apiJson(`/v1/runs/${id}/events`)) as {
            events: { type: string }[];
          };
          return events.some(({ type }) => type === "paused");
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    await daemon?.runs.settled(id);
  }

  it("reports a partial bulk pause and retries the remaining run before resuming both", async () => {
    const first = await startFixtureRun("First bulk run", "work on the first task");
    controlledRuns.add(first);
    const second = await startFixtureRun("Second bulk run", "work on the second task");
    controlledRuns.add(second);
    const ids = [first, second];
    const states = () =>
      Promise.all(
        ids.map(async (id) => ((await apiJson(`/v1/runs/${id}`)) as { state: string }).state),
      );
    const toolbar = page.locator(".dw-toolbar-pause");
    const confirmation = page.locator("dialog.dw-modal-shell[open]");
    const pause = confirmation.getByRole("button", { name: "Pause all", exact: true });
    const resume = confirmation.getByRole("button", { name: "Resume all", exact: true });

    await expect.poll(states, { timeout: 30_000 }).toEqual(["running", "running"]);
    await toolbar.click();
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await confirmation.waitFor({ state: "hidden" });
    await expect.poll(states).toEqual(["running", "running"]);

    refusedPauses.add(second);
    await toolbar.click();
    await pause.click();
    await confirmation.getByText("Some runs couldn’t be updated").waitFor();
    await expect.poll(states, { timeout: 30_000 }).toEqual(["paused", "running"]);
    expect(await resume.isVisible()).toBe(false);
    await expect
      .poll(() => confirmation.getByText("1 run pauses within 10 seconds.").isVisible())
      .toBe(true);

    await pause.click();
    await confirmation.waitFor({ state: "hidden" });
    await expect.poll(states, { timeout: 30_000 }).toEqual(["paused", "paused"]);

    await Promise.all(ids.map(waitForCheckpoint));

    await page.getByRole("button", { name: "Resume all", exact: true }).first().click();
    await resume.click();
    await confirmation.waitFor({ state: "hidden" });
    await expect.poll(states, { timeout: 30_000 }).toEqual(["handed_off", "handed_off"]);

    const active = (await apiJson("/v1/runs?scope=active")) as {
      runs: { id: string; handoffFrom: string | null }[];
    };
    const successors = active.runs.filter(
      ({ handoffFrom }) => handoffFrom !== null && ids.includes(handoffFrom),
    );
    expect(successors).toHaveLength(2);
  });

  it("shows recorded usage for today and flags unavailable multi-day billing windows", async () => {
    const copy = catalogs.en;
    const title = "Usage recorded by a live run";
    controlledRuns.add(await startFixtureRun(title, "record usage for the billing window test"));
    await openDesktopPage("#/usage");
    const usage = page.locator('section[aria-labelledby="usage-runs"]');
    const recordedCost = usage
      .getByRole("row")
      .filter({ has: page.getByText(title, { exact: true }) })
      .getByText("$0.42", { exact: true });
    await recordedCost.waitFor();

    const periods = page.getByRole("group", { name: copy["usage.periodGroup"] });
    const unavailable = page.getByText(copy["usage.multiDayUnavailableTitle"], { exact: true });
    await periods.getByRole("button", { name: "7d", exact: true }).click();
    await unavailable.waitFor();
    await usage.waitFor({ state: "hidden" });
    await periods.getByRole("button", { name: "30d", exact: true }).click();
    expect(await unavailable.isVisible()).toBe(true);
    await periods.getByRole("button", { name: copy["usage.today"], exact: true }).click();
    await unavailable.waitFor({ state: "hidden" });
    await recordedCost.waitFor();
  });

  it("announces the selected billing period when changing it with the keyboard", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/usage");
    const periods = page.getByRole("group", { name: copy["usage.periodGroup"] });
    const today = periods.getByRole("button", { name: copy["usage.today"], exact: true });
    const week = periods.getByRole("button", { name: "7d", exact: true });
    const month = periods.getByRole("button", { name: "30d", exact: true });
    await today.waitFor();
    expect(await today.getAttribute("aria-pressed")).toBe("true");
    expect(await week.getAttribute("aria-pressed")).toBe("false");
    await today.press("Tab");
    await expect.poll(() => week.and(page.locator(":focus")).count()).toBe(1);
    await week.press("Space");
    await expect.poll(() => week.getAttribute("aria-pressed")).toBe("true");
    expect(await today.getAttribute("aria-pressed")).toBe("false");
    expect(await month.getAttribute("aria-pressed")).toBe("false");
    await page.getByText(copy["usage.multiDayUnavailableTitle"], { exact: true }).waitFor();
  });

  it("keeps the original usage bar when a resumed run with the same task ranks above it", async () => {
    const copy = catalogs.en;
    const originalId = await startFixtureRun("Usage across a resumed run", rankedUsagePrompt);
    controlledRuns.add(originalId);
    const original = Run.parse(await apiJson(`/v1/runs/${originalId}`));
    const bars = page
      .locator(".dw-chart-card")
      .filter({ has: page.getByRole("heading", { name: copy["usage.chart.byRun"] }) })
      .locator(".dw-bar-chart__col")
      .filter({ has: page.getByText(original.taskKey, { exact: true }) });

    await openDesktopPage("#/usage");
    await page
      .getByRole("group", { name: copy["usage.periodGroup"] })
      .getByRole("button", { name: copy["usage.today"], exact: true })
      .click();
    await bars.first().waitFor();
    await bars.first().hover();
    await bars.first().getByText("$2.70", { exact: true }).waitFor();
    const apiSlice = bars.first().locator('.dw-bar-chart__segment[data-series="2"]');
    await apiSlice.waitFor();
    expect(await bars.first().locator('.dw-bar-chart__segment[data-series="1"]').count()).toBe(0);
    const originalSlice = await apiSlice.elementHandle();
    const originalBar = await bars.first().elementHandle();

    await apiJson(`/v1/runs/${originalId}/pause`, { method: "POST" });
    await waitForCheckpoint(originalId);
    const resumed = Run.parse(await apiJson(`/v1/runs/${originalId}/resume`, { method: "POST" }));
    expect(resumed.taskKey).toBe(original.taskKey);

    await expect
      .poll(
        async () => {
          const summary = UsageSummary.parse(await apiJson("/v1/usage?period=today"));
          return summary.runs.some(
            ({ runId, usage }) => runId === resumed.id && usage.exactCostUsd > 0,
          );
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    // The page refreshes the persisted summary at most once a second while runs are changing.
    await expect.poll(() => bars.count(), { timeout: 30_000 }).toBe(2);
    expect(await bars.nth(1).evaluate((bar, previous) => bar === previous, originalBar)).toBe(true);
    const previousSlice = bars.nth(1).locator('.dw-bar-chart__segment[data-series="2"]');
    expect(
      await previousSlice.evaluate((slice, previous) => slice === previous, originalSlice),
    ).toBe(true);
    await bars.first().hover();
    await bars.first().getByText("$3.45", { exact: true }).waitFor();
    await bars.nth(1).hover();
    await bars.nth(1).getByText("$2.70", { exact: true }).waitFor();

    const mix = page.getByRole("img", { name: copy["usage.chart.mix"], exact: true });
    const apiSegment = mix.locator('.dw-donut-chart__seg[data-series="2"]');
    const subscription = mix.locator('.dw-donut-chart__seg[data-series="1"]');
    await expect.poll(() => subscription.count()).toBe(0);
    const originalApiSegment = await apiSegment.elementHandle();
    const metered = await startFixtureRun("Usage from a subscription", subscriptionUsagePrompt);
    controlledRuns.add(metered);
    await expect.poll(() => subscription.count(), { timeout: 30_000 }).toBe(1);
    expect(
      await apiSegment.evaluate((segment, previous) => segment === previous, originalApiSegment),
    ).toBe(true);
    const summary = UsageSummary.parse(await apiJson("/v1/usage?period=today"));
    expect(summary.runs.find(({ runId }) => runId === metered)?.usage.estimatedCostUsd).toBe(0.42);
  });

  it("shows a paused run when its machine restarts", async () => {
    const runId = await startFixtureRun("Run interrupted by a runner restart", "working on a task");
    await page.evaluate((id) => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = `#/runs/${id}`;
    }, runId);
    await page
      .locator(".dw-timeline-event")
      .getByText("Working on task", { exact: true })
      .waitFor();
    await daemon?.stop();
    const restartStartedAt = Date.now();
    daemon = await startRunner();
    await waitForRunner(restartStartedAt);
    await page.getByText("Run paused", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await page.getByText("Stopped", { exact: true }).first().waitFor({ timeout: 30_000 });
  });

  it("shows an account limit reset and can resume and stop the paused run", async () => {
    const runId = await startFixtureRun("Run paused at the account limit", limitPrompt);
    controlledRuns.add(runId);
    await page.evaluate((id) => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = `#/runs/${id}`;
    }, runId);
    await page
      .locator(".dw-timeline-event")
      .getByText(limitActivity, { exact: true })
      .waitFor({ timeout: 30_000 });
    expect(await daemon?.runs.send(runId, "trigger limit")).toBeNull();
    await page
      .getByText(catalogs.en["run.paused.summary.rate_limited"])
      .waitFor({ timeout: 30_000 });
    await expect
      .poll(() => page.locator(".dw-banner").first().textContent())
      .toMatch(/resets at \d\d:\d\d/);
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.waitForURL(
      (url) => url.hash !== `#/runs/${runId}` && url.hash.startsWith("#/runs/"),
    );
    const resumedId = new URL(page.url()).hash.replace("#/runs/", "");
    await expect
      .poll(async () => ((await apiJson(`/v1/runs/${resumedId}`)) as { state: string }).state, {
        timeout: 30_000,
      })
      .toBe("running");
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await page.getByText("Stopped", { exact: true }).first().waitFor({ timeout: 30_000 });
  });

  async function openProjectWizard(): Promise<void> {
    const copy = catalogs.en;
    await page.locator(".dw-toolbar-search").click();
    const palette = page.locator("dialog.dw-cmd-palette[open]");
    await palette.getByRole("combobox").fill(copy["wizard.title"]);
    await palette.getByRole("option", { name: `${copy["wizard.title"]} ⌘N`, exact: true }).click();
    await page.locator("dialog.dw-project-wizard[open]").waitFor({ state: "visible" });
  }

  it("opens the expected wizard step from each project workflow link", async () => {
    const copy = catalogs.en;
    const wizard = page.locator("dialog.dw-project-wizard[open]");

    await openDesktopPage("#/home");
    await page
      .locator(".dw-sidebar")
      .getByRole("button", { name: copy["wizard.nav"], exact: true })
      .click();
    await wizard.getByRole("heading", { name: copy["wizard.mode.heading"], exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await wizard.waitFor({ state: "hidden" });

    await openDesktopPage("#/projects/prepare");
    await wizard.getByRole("heading", { name: copy["wizard.mode.heading"], exact: true }).waitFor();
    expect(await wizard.locator('input[type="radio"]').count()).toBeGreaterThan(1);

    await openDesktopPage("#/projects/import");
    await wizard.getByRole("heading", { name: copy["wizard.code.heading"], exact: true }).waitFor();
    const repository = wizard.getByRole("radio", { name: "ajrly", exact: true });
    expect(await repository.isChecked()).toBe(false);
    await repository.check();
    expect(await repository.isChecked()).toBe(true);
    expect(await wizard.getByLabel(copy["wizard.code.branch"]).inputValue()).toBe("main");

    await openDesktopPage("#/projects/create");
    await wizard
      .getByRole("heading", { name: copy["wizard.review.heading"], exact: true })
      .waitFor();
    expect(
      await wizard.getByRole("button", { name: copy["wizard.createAction"] }).isVisible(),
    ).toBe(true);
    await openDesktopPage("#/overview");
    await wizard.waitFor({ state: "hidden" });
  });

  it("validates an import draft and restores it after closing the project wizard", async () => {
    const copy = catalogs.en;
    const wizard = page.locator("dialog.dw-project-wizard[open]");
    const next = wizard.getByRole("button", { name: copy["common.continue"] });
    const close = wizard.getByRole("button", { name: copy["common.close"], exact: true });
    const confirm = page.locator("dialog.dw-project-wizard-keep[open]");

    await openProjectWizard();
    await wizard
      .locator(".dw-choice-card")
      .getByText(copy["wizard.mode.importTitle"], { exact: true })
      .click();
    await next.click();
    await expect.poll(() => next.isEnabled()).toBe(false);

    const name = wizard.getByLabel(copy["wizard.basics.nameLabel"]);
    await name.fill("Release notes");
    await next.click();

    const remote = wizard.getByLabel(copy["wizard.code.remote"]);
    await remote.fill("not a URL");
    await expect.poll(() => next.isEnabled()).toBe(false);
    await remote.fill("https://example.test/release-notes.git");
    await wizard.getByLabel(copy["wizard.code.branch"]).fill("stable");
    await next.click();

    for (const step of ["context", "agents"] as const) {
      await wizard.getByRole("heading", { name: copy[`wizard.${step}.heading`] }).waitFor();
      await next.click();
    }

    const review = wizard.getByRole("heading", { name: copy["wizard.review.heading"] });
    await review.waitFor();
    await expect
      .poll(() => wizard.getByRole("button", { name: copy["wizard.createAction"] }).isEnabled())
      .toBe(false);
    await close.click();
    await confirm.getByRole("button", { name: copy["wizard.keep"], exact: true }).click();
    await wizard.waitFor({ state: "hidden" });

    await openProjectWizard();
    await review.waitFor();
    await close.click();
    await confirm.getByRole("button", { name: copy["wizard.discard"], exact: true }).click();
    await wizard.waitFor({ state: "hidden" });

    await openProjectWizard();
    await wizard.getByRole("heading", { name: copy["wizard.mode.heading"] }).waitFor();
    await close.click();
    await wizard.waitFor({ state: "hidden" });
  });

  it("offers a retry for a renamed repository and keeps the organisation when importing it", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/projects/create");
    const wizard = page.getByRole("dialog", { name: copy["wizard.title"], exact: true });
    await wizard.getByRole("button", { name: copy["wizard.createAction"], exact: true }).click();
    const conflict = wizard.getByRole("button", {
      name: copy["provisionPreview.failed.title"],
      exact: true,
    });
    await conflict.click();
    const alreadyExists = (repo: string) =>
      copy["provisionPreview.repoExists"].replace("{repo}", repo);
    await wizard.getByText(alreadyExists("example/ajrly"), { exact: true }).waitFor();
    await wizard
      .getByRole("button", { name: copy["provisionPreview.rename"], exact: true })
      .click();
    const repository = wizard.getByRole("textbox", {
      name: copy["wizard.code.repository"],
      exact: true,
    });
    const retry = wizard.getByRole("button", { name: copy["provisionPreview.retry"], exact: true });
    await repository.fill(" ");
    expect(await retry.isEnabled()).toBe(false);
    await repository.fill("ajrly-releases");
    await retry.click();
    await conflict.click();
    await wizard.getByText(alreadyExists("example/ajrly-releases"), { exact: true }).waitFor();
    await wizard
      .getByRole("button", { name: copy["provisionPreview.useExisting"], exact: true })
      .click();
    await wizard
      .getByText(copy["provisionPreview.import"].replace("{repo}", "example/ajrly-releases"), {
        exact: true,
      })
      .waitFor();
    const ready = wizard.getByRole("button", {
      name: copy["provisionPreview.ready.title"],
      exact: true,
    });
    await ready.and(wizard.locator("footer button")).click();
    await wizard
      .getByRole("heading", {
        name: copy["projectFrames.provision.ready"].replace("{name}", "Ajrly"),
      })
      .waitFor();
    await wizard.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await wizard.waitFor({ state: "hidden" });
  });

  it("keeps the chosen starter, context, and limits when editing a new project draft", async () => {
    const copy = catalogs.en;
    await openProjectWizard();
    const wizard = page.locator("dialog.dw-project-wizard[open]");
    const next = wizard.getByRole("button", { name: copy["common.continue"], exact: true });
    await page.keyboard.press("3");
    await expect.poll(() => wizard.locator('input[value="local"]').isChecked()).toBe(true);
    await page.keyboard.press("1");
    await expect.poll(() => wizard.locator('input[value="new"]').isChecked()).toBe(true);
    await page.keyboard.press("Control+Enter");
    await wizard.getByLabel(copy["wizard.basics.nameLabel"]).fill("Release verification");
    const key = wizard.getByLabel(copy["wizard.basics.key"], { exact: true });
    await key.fill("r");
    await expect.poll(() => next.isEnabled()).toBe(false);
    await key.fill("r-v");
    await expect.poll(() => key.inputValue()).toBe("RV");
    await next.click();

    await wizard.getByText(copy["wizard.host.local"], { exact: true }).click();
    await wizard.getByLabel(copy["wizard.code.branch"]).fill("stable");
    await next.click();
    await wizard.getByRole("button", { name: /Python FastAPI/ }).click();
    const firstCommit = wizard.getByRole("group", { name: copy["wizard.starter.commit"] });
    await firstCommit.getByRole("switch", { name: copy["wizard.starter.readme"] }).click();
    await firstCommit.getByLabel(copy["wizard.starter.licence"]).selectOption("MIT");
    await next.click();

    const check = wizard.getByLabel(copy["wizard.context.test"], { exact: true });
    await check.fill("pnpm test");
    await wizard.getByLabel(copy["wizard.context.summary"]).fill("Verify the release notes.");
    await next.click();
    await wizard
      .getByRole("combobox", { name: new RegExp(`^${copy["wizard.agents.autonomy"]}`) })
      .selectOption("supervised");
    await wizard.getByLabel(copy["wizard.agents.daily"]).fill("8");
    await wizard.getByLabel(copy["wizard.agents.parallel"]).fill("2");
    await next.click();

    const plan = wizard.getByRole("group", { name: copy["wizard.review.plan"] });
    await plan.getByText("Start with the Python FastAPI template", { exact: true }).waitFor();
    await expect
      .poll(() => plan.getByText(copy["wizard.starter.readme"], { exact: true }).count())
      .toBe(0);
    await wizard.getByText("1 command", { exact: true }).waitFor();
    const limits = wizard
      .locator(".dw-project-wizard__summary-row")
      .filter({ hasText: copy["wizard.step.agents"] });
    await expect.poll(() => limits.innerText()).toMatch(/Supervised.*\$8.*2 Parallel runs/s);
    await wizard.getByRole("button", { name: "Edit Context", exact: true }).click();
    await expect.poll(() => check.inputValue()).toBe("pnpm test");
    await wizard.getByLabel(copy["wizard.context.build"], { exact: true }).fill("pnpm build");
    await next.click();
    await next.click();
    await wizard.getByText("2 commands", { exact: true }).waitFor();
    await plan.getByText("Start with the Python FastAPI template", { exact: true }).waitFor();
    await expect.poll(() => limits.innerText()).toMatch(/Supervised.*\$8.*2 Parallel runs/s);

    await wizard.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await page
      .locator("dialog.dw-project-wizard-keep[open]")
      .getByRole("button", { name: copy["wizard.discard"], exact: true })
      .click();
    await wizard.waitFor({ state: "hidden" });
  });

  async function openDesktopPage(path: string): Promise<void> {
    await page.evaluate((hash) => {
      (globalThis as unknown as { location: { hash: string } }).location.hash = hash;
    }, path);
    await page.waitForURL((url) => url.hash === path);
  }

  it("keeps the current backdrop when choosing is cancelled and renders an imported image after reload", async () => {
    if (app === undefined) throw new Error("The desktop app has not started");
    const copy = catalogs.en;
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const backdrop = page.locator(".dw-app > .dw-backdrop");
    const photo = backdrop.locator("img");
    const image = join(dataDir, "appearance-backdrop.png");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO/Rqv8AAAAASUVORK5CYII=",
      "base64",
    );
    await writeFile(image, png);

    async function openAppearance(): Promise<void> {
      await page
        .locator(".dw-sidebar")
        .getByRole("button", { name: copy["nav.settings"], exact: true })
        .click();
      await settings
        .getByRole("button", { name: copy["prefs.nav.appearance"], exact: true })
        .click();
    }

    const picker = await app.evaluateHandle(({ dialog }, filePath) => {
      const original = Reflect.getOwnPropertyDescriptor(dialog, "showOpenDialog");
      let calls = 0;
      dialog.showOpenDialog = () => {
        calls += 1;
        return Promise.resolve(
          calls === 1
            ? { canceled: true, filePaths: [] }
            : { canceled: false, filePaths: [filePath] },
        );
      };
      return {
        calls: () => calls,
        restore: () => {
          if (original === undefined) Reflect.deleteProperty(dialog, "showOpenDialog");
          else Reflect.defineProperty(dialog, "showOpenDialog", original);
        },
      };
    }, image);
    try {
      await openDesktopPage("#/overview");
      await openAppearance();
      const wallpaper = settings.getByRole("button", {
        name: copy["appearance.backdrop.wallpaper"],
        exact: true,
      });
      const choose = settings.getByRole("button", {
        name: copy["appearance.backdrop.image"],
        exact: true,
      });
      await wallpaper.click();
      await expect.poll(() => backdrop.getAttribute("data-kind")).toBe("wallpaper");
      await choose.click();
      await expect.poll(() => picker.evaluate(({ calls }) => calls())).toBe(1);
      expect(await backdrop.getAttribute("data-kind")).toBe("wallpaper");
      await choose.click();
      await expect.poll(() => backdrop.getAttribute("data-kind")).toBe("image");
      await photo.waitFor({ state: "attached" });
      await expect
        .poll(() => photo.getAttribute("src"))
        .toBe(`data:image/png;base64,${png.toString("base64")}`);
      await expect
        .poll(() => photo.evaluate((element: { naturalWidth: number }) => element.naturalWidth))
        .toBe(1);

      await rendererCoverage?.capture();
      await page.reload();
      await photo.waitFor({ state: "attached" });
      await expect
        .poll(() => photo.evaluate((element: { naturalWidth: number }) => element.naturalWidth))
        .toBe(1);
      await openAppearance();
      await settings
        .getByRole("button", { name: copy["appearance.backdrop.clearImage"], exact: true })
        .click();
      await expect.poll(() => backdrop.getAttribute("data-kind")).toBe("glow");
      await photo.waitFor({ state: "detached" });
      await settings.getByRole("button", { name: copy["common.close"], exact: true }).click();
    } finally {
      await picker.evaluate(({ restore }) => {
        restore();
      });
      await picker.dispose();
    }
  });

  it("rejects an unknown timezone and updates the open Usage view after saving", async () => {
    const copy = catalogs.en;
    const original = Owner.parse(await apiJson("/v1/owner")).timezone;
    const updated = original === "Asia/Riyadh" ? "Asia/Dubai" : "Asia/Riyadh";
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const timezone = settings.getByLabel(copy["prefs.account.timezone"]);
    const save = settings.getByRole("button", { name: copy["common.save"], exact: true });

    async function openAccount(): Promise<void> {
      await page
        .locator(".dw-sidebar")
        .getByRole("button", { name: copy["nav.settings"], exact: true })
        .click();
      await settings.getByRole("button", { name: copy["prefs.nav.account"], exact: true }).click();
      await timezone.waitFor();
    }

    await openDesktopPage("#/usage");
    const usagePeriod = page.locator(".dw-usage__period");
    await expect.poll(() => usagePeriod.textContent()).toContain(original);
    try {
      await openAccount();
      await timezone.fill("Unknown/Timezone");
      await save.click();
      await settings.getByText(copy["common.error"], { exact: true }).waitFor();
      expect(Owner.parse(await apiJson("/v1/owner")).timezone).toBe(original);

      await timezone.fill(updated);
      await save.click();
      await expect.poll(async () => Owner.parse(await apiJson("/v1/owner")).timezone).toBe(updated);
      await settings.getByRole("button", { name: copy["common.close"], exact: true }).click();
      await expect.poll(() => usagePeriod.textContent(), { timeout: 10_000 }).toContain(updated);
      await rendererCoverage?.capture();
      await page.reload();
      await openAccount();
      await expect.poll(() => timezone.inputValue()).toBe(updated);
    } finally {
      await apiJson("/v1/owner", { method: "PATCH", body: JSON.stringify({ timezone: original }) });
      await page.keyboard.press("Escape");
    }
  });

  it("confirms and revokes a signed-in device through Settings", async () => {
    const copy = catalogs.en;
    const deviceName = "Release verification browser";
    const signIn = await fetch(`${serverUrl}/v1/auth/sign-in/password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        password: OWNER.password,
        twoStepCode: null,
        device: { name: deviceName, platform: "web", locale: "en" },
        credential: null,
      }),
    });
    expect(signIn.ok).toBe(true);
    await signIn.body?.cancel();

    await openDesktopPage("#/app/settings");
    await page
      .locator("main.dw-app__page")
      .getByRole("button", { name: copy["prefs.nav.appearance"], exact: true })
      .click();
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    await settings.getByRole("button", { name: copy["prefs.nav.devices"], exact: true }).click();
    const device = settings.locator(".dw-session-row").filter({ hasText: deviceName });
    await device.getByText(new RegExp(copy["prefs.devices.pending"])).waitFor();
    await device.getByRole("button", { name: copy["prefs.devices.confirmAction"] }).click();
    await device.getByText(copy["prefs.devices.confirmed"], { exact: true }).waitFor();

    const listDevice = async () => {
      const { devices } = DeviceList.parse(await apiJson("/v1/devices"));
      return devices.find(({ name }) => name === deviceName);
    };
    const confirmed = await listDevice();
    expect(confirmed?.platform).toBe("web");
    expect(typeof confirmed?.confirmedAt).toBe("string");
    expect(confirmed?.revokedAt).toBeNull();
    await device.getByRole("button", { name: copy["prefs.devices.revokeAction"] }).click();
    await device.getByText(new RegExp(copy["prefs.devices.revoked"])).waitFor();
    await expect.poll(() => device.getByRole("button").count()).toBe(0);
    expect(typeof (await listDevice())?.revokedAt).toBe("string");
    await settings.getByRole("button", { name: copy["common.close"], exact: true }).click();
  });

  it("keeps budget warnings scoped to the selected project and applies a revised limit", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/usage/activity");
    const usage = page.locator(".dw-usage-preview");
    await usage.getByRole("tab", { name: copy["management.usage.budget"], exact: true }).click();

    const raise = usage.getByRole("button", { name: copy["usageScenes.raiseBudget"], exact: true });
    const scope = usage.getByLabel(copy["usageFrames.scope"]);
    await raise.waitFor();
    await scope.selectOption("auvra");
    await usage.getByText("$1.10 / $10.00", { exact: true }).waitFor();
    expect(await raise.isVisible()).toBe(false);
    expect(await usage.getByText("$25.00 / $25.00", { exact: true }).count()).toBe(0);

    await scope.selectOption("ajrly");
    await raise.click();
    const editor = usage.getByRole("dialog", { name: copy["management.usage.editBudget"] });
    const limit = editor.getByRole("spinbutton", { name: copy["management.usage.budget"] });
    expect(await limit.inputValue()).toBe("25");
    await limit.fill("30.50");
    await editor.getByRole("button", { name: copy["common.save"], exact: true }).click();
    await editor.waitFor({ state: "hidden" });
    await usage.getByText("$25.00 / $30.50", { exact: true }).waitFor();
    await usage.getByText("$5.50", { exact: true }).waitFor();
    expect(await raise.isVisible()).toBe(false);
  });

  it("navigates activity dates by keyboard and preserves totals in the equivalent table", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/usage/activity");
    await page.getByRole("tab", { name: copy["management.usage.activity"], exact: true }).click();
    const chart = page.locator(".dw-heatmap__grid");
    const cell = (week: number, day: number) =>
      chart.locator(`button[data-week="${String(week)}"][data-day="${String(day)}"]`);
    await cell(0, 0).press("ArrowRight");
    await expect.poll(() => cell(1, 0).and(page.locator(":focus")).count()).toBe(1);
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => cell(1, 1).and(page.locator(":focus")).count()).toBe(1);
    await page.keyboard.press("End");
    const lastWeek = (await chart.locator(".dw-heatmap__week").count()) - 1;
    await expect.poll(() => cell(lastWeek, 1).and(page.locator(":focus")).count()).toBe(1);
    await page.keyboard.press("Home");
    await expect.poll(() => cell(0, 1).and(page.locator(":focus")).count()).toBe(1);

    const label = await cell(0, 1).getAttribute("aria-label");
    expect(label).toBeTruthy();
    const [date = "", runs = ""] = (label ?? "").split(" · ");
    await page.keyboard.press("Enter");
    await expect.poll(() => cell(0, 1).getAttribute("aria-pressed")).toBe("true");
    const detail = page.getByRole("region", { name: copy["usageFrames.dayDetail"] });
    await detail.getByText(date, { exact: true }).waitFor();
    await detail.getByText(runs, { exact: true }).waitFor();
    await detail.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await expect.poll(() => cell(0, 1).getAttribute("aria-pressed")).toBe("false");

    await page.getByRole("button", { name: copy["management.usage.table"], exact: true }).click();
    const table = page.getByRole("table", { name: copy["management.usage.activity"] });
    const day = table
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: date, exact: true }) });
    const [runsCount = ""] = runs.split(" ");
    await day.getByRole("cell", { name: runsCount, exact: true }).waitFor();
    await page.getByRole("button", { name: copy["usageFrames.weekly"], exact: true }).click();
    const totals = table.getByRole("cell");
    await expect.poll(() => totals.count()).toBe(lastWeek + 1);
    const weeklyCounts = (await totals.allTextContents()).map(Number);
    const sum = weeklyCounts.reduce((value, count) => value + count, 0);
    const cumulative = page.getByRole("button", {
      name: copy["management.usage.cumulative"],
      exact: true,
    });
    await cumulative.click();
    await expect.poll(() => totals.last().textContent()).toBe(String(sum));

    await page.getByRole("button", { name: copy["management.usage.table"], exact: true }).click();
    const trend = page.getByRole("img", { name: copy["management.usage.cumulative"], exact: true });
    const path = trend.locator("polyline");
    await expect
      .poll(async () => (await path.getAttribute("points"))?.split(" ").length)
      .toBe(weeklyCounts.length);

    await page.getByRole("button", { name: copy["usageFrames.weekly"], exact: true }).click();
    const weekly = page.locator(".dw-bar-chart__col");
    await expect.poll(() => weekly.count()).toBe(weeklyCounts.length);
    await weekly.last().hover();
    await expect
      .poll(() => weekly.last().locator(".dw-chart-tooltip").textContent())
      .toBe(String(weeklyCounts.at(-1)));
  });

  it("offers the matching recovery action for an unreachable or stopped System service", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/system/status?section=unreachable");
    const status = page.locator(".dw-system-status-preview");
    await status.getByText(copy["systemPreview.unreachableBody"], { exact: true }).waitFor();
    const retry = status.getByRole("button", {
      name: copy["controlPlane.action.retry"],
      exact: true,
    });
    await retry.click();
    await status
      .getByRole("heading", { name: copy["systemPreview.starting"], exact: true })
      .waitFor();

    await status
      .getByRole("combobox", { name: copy["languagesPreview.scenario"] })
      .selectOption("stopped");
    await status.getByText(copy["systemPreview.stoppedBody"], { exact: true }).waitFor();
    expect(await retry.count()).toBe(0);
    await status
      .getByRole("button", { name: copy["systemFrames.openProcesses"], exact: true })
      .click();
    await page.getByRole("tab", { name: copy["installation.processes"], exact: true }).waitFor();
  });

  it("reads the running node and runner capacity from System", async () => {
    const copy = catalogs.en;
    const health = (await apiJson("/v1/health")) as { version: string };
    await openDesktopPage("#/home");
    await page
      .locator(".dw-sidebar")
      .getByRole("button", { name: copy["nav.system"], exact: true })
      .click();
    await page.waitForURL((url) => url.hash === "#/system");
    const panel = page.getByRole("tabpanel");
    const processes = panel.getByRole("table", { name: copy["installation.processes"] });
    const api = processes.getByRole("row").filter({ hasText: copy["system.apiStatus"] });
    await api.getByRole("cell", { name: health.version, exact: true }).waitFor();
    await api.getByText(copy["system.connected"], { exact: true }).waitFor();

    await page.getByRole("tab", { name: copy["installation.resources"] }).click();
    const { runners } = RunnerList.parse(await apiJson("/v1/runners"));
    const capacity = runners
      .filter((runner) => runner.state === "online")
      .reduce((sum, runner) => sum + runner.maxConcurrency, 0);
    const available = panel
      .locator(".dw-key-value-row")
      .filter({ hasText: copy["installation.slots"] });
    await available.getByText(String(capacity), { exact: true }).waitFor();

    await page.getByRole("tab", { name: copy["system.tab.licences"] }).click();
    await panel.getByText("Apache-2.0", { exact: true }).waitFor();
    await page.getByRole("tab", { name: copy["installation.modules"] }).click();
    await panel.getByText(copy["installation.modulesEmpty"], { exact: true }).waitFor();
  });

  it("creates a workspace in the node and opens it from the installation table", async () => {
    const copy = catalogs.en;
    const name = "Release verification";
    await openDesktopPage("#/workspaces");
    const main = page.locator("main.dw-app__page");
    await main.getByRole("button", { name: copy["workspace.create"], exact: true }).click();
    const dialog = page.getByRole("dialog", { name: copy["workspace.create"] });
    const field = dialog.getByLabel(copy["firstRun.workspace.name"]);
    const submit = dialog.getByRole("button", { name: copy["workspace.create"], exact: true });
    await field.fill("   ");
    await expect.poll(() => submit.isEnabled()).toBe(false);
    await field.fill(name);
    await submit.click();
    await dialog.waitFor({ state: "hidden" });

    const data = WorkspaceList.parse(await apiJson("/v1/workspaces"));
    expect(data.workspaces.map((workspace) => workspace.name)).toContain(name);

    await main.getByRole("button", { name: copy["workspace.create"], exact: true }).click();
    await field.fill(name);
    await submit.click();
    await dialog.getByText(copy["error.workspace_exists"], { exact: true }).waitFor();
    expect(
      WorkspaceList.parse(await apiJson("/v1/workspaces")).workspaces.filter(
        (workspace) => workspace.name === name,
      ),
    ).toHaveLength(1);
    await dialog.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });

    await rendererCoverage?.capture();
    await page.reload();
    const table = main.getByRole("table", { name: copy["nav.workspaces"] });
    await table.getByRole("button", { name, exact: true }).click();
    await page.waitForURL((url) => url.hash === "#/overview");

    const switcher = page.locator(".dw-workspace-switcher");
    const menu = page.locator(".dw-workspace-popover");
    const focused = page.locator(":focus");
    await switcher.press("Enter");
    const current = menu.getByRole("menuitemradio", { name, exact: true });
    await expect.poll(() => current.and(focused).count(), { timeout: 5_000 }).toBe(1);
    expect(await current.getAttribute("aria-checked")).toBe("true");
    const manage = menu.getByRole("menuitem", { name: copy["workspace.manageAll"], exact: true });
    await menu.focus();
    await menu.press("ArrowUp");
    await expect.poll(() => manage.and(focused).count()).toBe(1);
    await manage.press("Escape");
    await expect.poll(() => menu.isVisible()).toBe(false);
    await expect.poll(() => switcher.and(focused).count()).toBe(1);

    await openDesktopPage("#/workspaces");
    await switcher.press("Enter");
    const home = menu.getByRole("menuitemradio", { name: "Home", exact: true });
    await current.press("Home");
    await expect.poll(() => home.and(focused).count()).toBe(1);
    await home.press("End");
    await expect.poll(() => manage.and(focused).count()).toBe(1);
    await manage.press("ArrowDown");
    await expect.poll(() => home.and(focused).count()).toBe(1);
    await home.press("ArrowUp");
    await expect.poll(() => manage.and(focused).count()).toBe(1);
    await manage.press("Home");
    await home.press("Enter");
    await page.waitForURL((url) => url.hash === "#/overview");
    await expect.poll(() => switcher.innerText()).toContain("Home");
  });

  it("validates workspace names and keeps a pause local to the chosen workspace", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/workspaces/manage");
    const workspaces = page.locator(".dw-desktop-workflow");
    const table = workspaces.getByRole("table", { name: copy["nav.workspaces"], exact: true });
    const newWorkspace = copy["appPreview.newWorkspace"];
    const create = workspaces.getByRole("button", { name: newWorkspace, exact: true });
    const form = page.getByRole("dialog", { name: newWorkspace, exact: true });
    const name = form.getByRole("textbox", { name: copy["installation.workspace"], exact: true });
    const save = form.getByRole("button", { name: copy["common.save"], exact: true });
    await create.click();
    for (const invalid of ["work", "Drafts/2026", ".hidden"]) {
      await name.fill(invalid);
      expect(await save.isEnabled()).toBe(false);
    }
    await name.fill("  Cafe\u0301  ");
    await save.click();
    const added = table.getByRole("row").filter({ hasText: "Café" });
    await added.getByRole("button", { name: "Café", exact: true }).waitFor();
    await create.click();
    await name.fill("cafe\u0301");
    expect(await save.isEnabled()).toBe(false);
    await form.getByRole("button", { name: copy["common.close"], exact: true }).click();

    const active = copy["installation.active"];
    const paused = copy["workPreview.run.paused"];
    const work = table.getByRole("row").filter({
      has: page.getByRole("button", { name: "Work", exact: true }),
    });
    const actions = work.getByRole("button", {
      name: copy["appFrames.workspaceActions"].replace("{workspace}", "Work"),
    });
    const pause = copy["appPreview.pause"];
    const confirm = page.getByRole("dialog", {
      name: copy["appPreview.pauseTitle"].replace("{workspace}", "Work"),
    });
    const requestPause = async () => {
      await actions.click();
      await work.getByRole("button", { name: pause, exact: true }).click();
    };
    await requestPause();
    await confirm.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await work.getByText(active, { exact: true }).waitFor();
    await requestPause();
    await confirm.getByRole("button", { name: pause, exact: true }).click();
    await work.getByText(paused, { exact: true }).waitFor();
    await added.getByText(active, { exact: true }).waitFor();

    await actions.click();
    await work.getByRole("button", { name: copy["appPreview.resume"], exact: true }).click();
    await work.getByText(active, { exact: true }).waitFor();
  });

  it("keeps workspace budget warnings accurate while limits are edited separately", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/app/usage/activity");
    const usage = page.locator(".dw-desktop-workflow");
    const table = usage.getByRole("table", {
      name: copy["appFrames.usageByWorkspace"],
      exact: true,
    });
    const dialog = page.getByRole("dialog", { name: copy["appPreview.setLimits"], exact: true });
    const limit = dialog.getByRole("spinbutton", { name: copy["management.usage.budget"] });
    const save = dialog.getByRole("button", { name: copy["common.save"], exact: true });
    const warning = usage.getByRole("alert");
    const workspaceRow = (workspace: string) =>
      table.getByRole("row").filter({
        has: page.getByRole("rowheader", { name: workspace, exact: true }),
      });
    const edit = (workspace: string) =>
      workspaceRow(workspace)
        .getByRole("button", {
          name: copy["appFrames.workspaceActions"].replace("{workspace}", workspace),
          exact: true,
        })
        .click();
    const change = async (workspace: string, amount: string) => {
      await edit(workspace);
      await limit.fill(amount);
      await save.click();
      await dialog.waitFor({ state: "hidden" });
    };
    const warningFor = (workspace: string) =>
      warning.getByText(copy["appFrames.limitTitle"].replace("{workspace}", workspace), {
        exact: true,
      });

    const meter = (workspace: string) => workspaceRow(workspace).locator("meter");
    await expect.poll(() => meter("Work").getAttribute("max")).toBe("250");
    await edit("Work");
    await limit.fill("");
    await save.click();
    expect(await dialog.isVisible()).toBe(true);
    await limit.fill("100.50");
    await save.click();
    await warningFor("Work").waitFor();
    expect(await meter("Home").getAttribute("max")).toBe("100");

    await change("Home", "50");
    await warningFor("Work").waitFor();
    await change("Work", "250");
    await warningFor("Home").waitFor();
    await change("Home", "0");
    await warningFor("Home").waitFor({ state: "hidden" });
    expect(await meter("Home").count()).toBe(0);
    expect(await meter("Work").getAttribute("max")).toBe("250");
  });

  it("shows the signed-in owner in installation Members", async () => {
    const copy = catalogs.en;
    const owner = Owner.parse(await apiJson("/v1/owner"));
    await openDesktopPage("#/members");
    const table = page.getByRole("table", { name: copy["nav.members"], exact: true });
    const row = table.getByRole("row").filter({ hasText: owner.fullName });
    await row.getByText(copy["account.ownerRole"], { exact: true }).waitFor();
    await page.getByText(copy["system.singleOwnerCommunity"], { exact: true }).waitFor();
    expect(await table.locator("tbody tr").count()).toBe(1);
  });

  it("requires another active owner before changing the last owner’s role", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/members/manage");
    const members = page.locator(".dw-members-preview");
    const maya = members.getByRole("button", { name: /^Maya / });
    const role = members.getByRole("combobox", { name: copy["membersPreview.roleLabel"] });
    const lastOwner = page.getByRole("dialog", { name: copy["membersFrames.lastOwner"] });
    await maya.click();
    expect(await role.inputValue()).toBe("owner");
    await role.selectOption("viewer");
    await lastOwner.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await maya.click();
    expect(await role.inputValue()).toBe("owner");

    await role.selectOption("viewer");
    const chooseOwner = copy["membersFrames.newOwner"];
    await lastOwner.getByRole("button", { name: chooseOwner, exact: true }).click();
    const replacement = page.getByRole("dialog", { name: chooseOwner });
    await replacement.getByRole("combobox", { name: chooseOwner }).selectOption("admin");
    await replacement.getByRole("button", { name: copy["common.save"], exact: true }).click();

    await maya.click();
    await role.selectOption("viewer");
    await expect.poll(() => role.inputValue()).toBe("viewer");
    await members.getByRole("button", { name: copy["membersFrames.allMembers"] }).click();
    const table = members.getByRole("table", { name: copy["nav.members"], exact: true });
    await table
      .getByRole("row")
      .filter({ hasText: "Layla" })
      .getByText(copy["membersPreview.role.owner"], { exact: true })
      .waitFor();
    await table
      .getByRole("row")
      .filter({ hasText: "Maya" })
      .getByText(copy["membersPreview.role.viewer"], { exact: true })
      .waitFor();
  });

  it("keeps the security preview held until high-risk findings and required checks are resolved", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/security");
    const surface = page.locator(".dw-desktop-workflow");
    const gate = surface
      .locator("li.dw-preview-row")
      .filter({ hasText: copy["lifecycle.security.release"] });
    async function openFinding(label: string): Promise<void> {
      await surface
        .locator("li.dw-preview-row")
        .filter({ hasText: label })
        .getByRole("button", { name: copy["common.open"], exact: true })
        .click();
    }

    await gate.getByText(copy["lifecycle.security.held"], { exact: true }).waitFor();
    await openFinding(copy["lifecycle.security.dependency"]);
    const accept = surface.getByRole("button", {
      name: copy["lifecycle.security.acceptAction"],
      exact: true,
    });
    await accept.click();
    await expect.poll(() => accept.isEnabled()).toBe(false);
    await surface.getByLabel(copy["approvalPreview.reason"]).fill("Upgrade verified in staging.");
    await surface
      .getByLabel(copy["lifecycle.security.expires"], { exact: true })
      .selectOption("30");
    await accept.click();
    await surface.getByText(copy["lifecycle.security.accepted"], { exact: true }).waitFor();

    await openFinding(copy["lifecycle.security.secret"]);
    await surface.getByRole("button", { name: copy["lifecycle.dismiss"], exact: true }).click();
    await surface.getByText(copy["lifecycle.security.dismissed"], { exact: true }).waitFor();
    await gate.getByText(copy["lifecycle.security.held"], { exact: true }).waitFor();
    await surface
      .getByRole("button", { name: copy["lifecycleFrames.security.setup"], exact: true })
      .click();
    await gate.getByText(copy["lifecycle.security.clear"], { exact: true }).waitFor();
  });

  it("validates an automation draft, saves it, and reads back the selected event", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/automations");
    const surface = page.locator(".dw-desktop-workflow");
    await surface
      .getByRole("button", { name: copy["lifecycleFrames.automation.browse"], exact: true })
      .click();
    const weekly = surface
      .locator("li.dw-preview-row")
      .filter({ hasText: copy["lifecycle.automations.weekly"] });
    await weekly
      .getByRole("button", { name: copy["lifecycleFrames.automation.useTemplate"], exact: true })
      .click();

    const save = surface.getByRole("button", { name: copy["lifecycle.save"], exact: true });
    const name = surface.getByLabel(copy["lifecycle.automations.name"]);
    const trigger = surface.getByLabel(copy["lifecycle.automations.trigger"], { exact: true });
    const action = surface.getByLabel(copy["lifecycleFrames.automation.action"], { exact: true });
    expect(await trigger.inputValue()).toBe("schedule");
    expect(await action.inputValue()).toBe("run");
    await name.fill(" ");
    await expect.poll(() => save.isEnabled()).toBe(false);
    await name.fill("Triage verified reports");
    await trigger.selectOption("event");
    expect(await action.inputValue()).toBe("task");

    const event = surface.getByLabel(copy["lifecycleFrames.automation.event"], { exact: true });
    await event.selectOption("opened");
    await surface
      .getByLabel(copy["lifecycle.automations.onlyIf"], { exact: true })
      .fill("The report is verified.");
    await save.click();

    const saved = surface
      .locator("li.dw-preview-row")
      .filter({ hasText: "Triage verified reports" });
    await saved.getByText("The report is verified.", { exact: true }).waitFor();
    const enabled = saved.getByRole("switch", { name: "Triage verified reports", exact: true });
    await expect.poll(() => enabled.getAttribute("aria-checked")).toBe("true");
    await enabled.click();
    await expect.poll(() => enabled.getAttribute("aria-checked")).toBe("false");
    await saved.getByRole("button", { name: copy["wizard.review.edit"], exact: true }).click();
    expect(await event.inputValue()).toBe("opened");
    expect(await action.inputValue()).toBe("task");
  });

  it("requires a whole-number automation limit and retains the saved nightly schedule", async () => {
    const copy = catalogs.en;
    const surface = page.locator(".dw-desktop-workflow");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/agents/automations");
    await surface
      .locator("li.dw-preview-row")
      .filter({ has: page.getByText(copy["lifecycle.automations.refused"], { exact: true }) })
      .getByRole("button", { name: copy["approvalPreview.review"], exact: true })
      .click();
    const save = surface.getByRole("button", { name: copy["lifecycle.save"], exact: true });
    const limit = surface.getByRole("spinbutton", {
      name: copy["lifecycleFrames.automation.concurrent"],
      exact: true,
    });
    const budget = surface.getByRole("spinbutton", {
      name: copy["lifecycleFrames.automation.budget"],
      exact: true,
    });
    const time = surface.getByLabel(copy["lifecycle.automations.time"], { exact: true });
    const zone = surface.getByRole("combobox", {
      name: copy["lifecycleFrames.automation.timezone"],
      exact: true,
    });
    const missed = surface.getByRole("combobox", {
      name: copy["lifecycleFrames.automation.missed"],
      exact: true,
    });
    expect(await time.inputValue()).toBe("02:00");
    await limit.fill("1.5");
    expect(await save.isEnabled()).toBe(false);
    await limit.fill("2");
    await budget.fill("0");
    expect(await save.isEnabled()).toBe(false);
    await budget.fill("25");
    await time.fill("");
    expect(await save.isEnabled()).toBe(false);
    await time.fill("03:45");
    await zone.selectOption("UTC");
    await missed.selectOption("skip");
    await save.click();
    const nightly = surface.locator("li.dw-preview-row").filter({ hasText: "03:45 · UTC" });
    await nightly.getByText(copy["lifecycle.automations.nightly"], { exact: true }).waitFor();
    await nightly.getByRole("button", { name: copy["wizard.review.edit"], exact: true }).click();
    expect(await limit.inputValue()).toBe("2");
    expect(await budget.inputValue()).toBe("25");
    expect(await time.inputValue()).toBe("03:45");
    expect(await zone.inputValue()).toBe("UTC");
    expect(await missed.inputValue()).toBe("skip");
  });

  it("uses an issue template and keeps only the changes saved to the new rule", async () => {
    const copy = catalogs.en;
    const surface = page.locator(".dw-desktop-workflow");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/agents/automations");
    const row = (title: string) =>
      surface.locator("li.dw-preview-row").filter({
        has: page.getByText(title, { exact: true }),
      });
    const template = copy["lifecycle.automations.event"];
    const browse = surface.getByRole("button", {
      name: copy["lifecycleFrames.automation.browse"],
      exact: true,
    });
    const useTemplate = row(template).getByRole("button", {
      name: copy["lifecycleFrames.automation.useTemplate"],
      exact: true,
    });
    const name = surface.getByLabel(copy["lifecycle.automations.name"], { exact: true });
    const back = surface.getByRole("button", { name: copy["common.back"], exact: true });
    const save = surface.getByRole("button", { name: copy["lifecycle.save"], exact: true });
    await browse.click();
    await useTemplate.click();
    const limit = surface.getByRole("spinbutton", {
      name: copy["lifecycleFrames.automation.monthly"],
      exact: true,
    });
    const target = surface.getByRole("combobox", {
      name: copy["lifecycleFrames.automation.type"],
      exact: true,
    });
    expect(await limit.inputValue()).toBe("20");
    expect(await target.inputValue()).toBe("bug");
    await name.fill("Abandoned issue rule");
    await limit.fill("2");
    await back.click();
    expect(await row("Abandoned issue rule").count()).toBe(0);

    await browse.click();
    await useTemplate.click();
    expect(await limit.inputValue()).toBe("20");
    await name.fill("  Open a triage task  ");
    await target.selectOption("task");
    await limit.fill("3");
    await save.click();
    const saved = row("Open a triage task");
    await saved.getByRole("button", { name: copy["wizard.review.edit"], exact: true }).click();
    expect(await name.inputValue()).toBe("Open a triage task");
    expect(await target.inputValue()).toBe("task");
    expect(await limit.inputValue()).toBe("3");
    await back.click();
    await row(template)
      .getByRole("button", { name: copy["wizard.review.edit"], exact: true })
      .click();
    expect(await target.inputValue()).toBe("bug");
    expect(await limit.inputValue()).toBe("20");
  });

  it("requires approval and verification before the rollback runbook records mitigation", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/operations");
    const surface = page.locator(".dw-desktop-workflow");
    const row = (title: string) =>
      surface.locator("li.dw-preview-row").filter({
        has: page.locator("p.dw-type-body-m-strong").and(page.getByText(title, { exact: true })),
      });
    const production = row(copy["lifecycle.ops.production"]);
    const checkout = row(copy["lifecycleFrames.ops.checkout"]);
    await production.getByText(copy["lifecycle.ops.unhealthy"], { exact: true }).waitFor();
    await checkout.getByRole("button", { name: copy["common.open"], exact: true }).click();
    await row(copy["lifecycleFrames.ops.rollbackTitle"])
      .getByRole("button", { name: copy["lifecycleFrames.ops.run"], exact: true })
      .click();

    const approve = surface.getByRole("button", { name: copy["approvalPreview.approve"] });
    const verify = surface.getByRole("button", { name: copy["lifecycle.ops.check"], exact: true });
    const mitigate = surface.getByRole("button", { name: copy["lifecycle.ops.mitigate"] });
    await row(copy["lifecycleFrames.ops.from"]).getByText("1.8.0 · a3f9c21").waitFor();
    await row(copy["lifecycleFrames.ops.to"]).getByText("1.7.4 · 9be04d7").waitFor();
    expect(await verify.count()).toBe(0);
    expect(await mitigate.count()).toBe(0);
    await approve.click();
    await verify.waitFor();
    expect(await mitigate.count()).toBe(0);
    await verify.click();
    await mitigate.click();
    await expect.poll(() => mitigate.count()).toBe(0);

    const back = surface.getByRole("button", { name: copy["common.back"], exact: true });
    await back.click();
    await row(copy["lifecycle.ops.mitigated"]).waitFor();
    await back.click();
    await production.getByText(copy["lifecycle.ops.healthy"], { exact: true }).waitFor();
    await checkout.getByText(copy["lifecycle.ops.mitigated"], { exact: true }).waitFor();
  });

  it("rejects an invalid monitoring URL and keeps production health independent from staging", async () => {
    const copy = catalogs.en;
    const surface = page.locator(".dw-desktop-workflow");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/board/operations");
    await surface.getByRole("button", { name: copy["lifecycle.emptyView"], exact: true }).click();
    await surface
      .getByRole("button", { name: copy["lifecycleFrames.ops.connect"], exact: true })
      .click();
    const endpoint = surface.getByRole("textbox", {
      name: copy["lifecycleFrames.ops.monitorUrl"],
      exact: true,
    });
    const save = surface.getByRole("button", { name: copy["common.save"], exact: true });
    expect(await save.isEnabled()).toBe(false);
    await endpoint.fill("invalid endpoint");
    await save.click();
    expect(await endpoint.isVisible()).toBe(true);
    await endpoint.fill("https://example.test/health");
    await endpoint.press("Enter");
    await endpoint.waitFor({ state: "hidden" });

    const production = surface.locator("li.dw-preview-row").filter({
      has: page.getByText(copy["lifecycle.ops.production"], { exact: true }),
    });
    const staging = surface.locator("li.dw-preview-row").filter({
      has: page.getByText(copy["lifecycle.ops.staging"], { exact: true }),
    });
    await staging.getByText(copy["lifecycle.ops.checked"], { exact: true }).waitFor();
    await production.getByText(copy["lifecycle.ops.unhealthy"], { exact: true }).waitFor();
  });

  it("distinguishes missing and failing requirement tests and retains a review answer", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/specifications");
    const surface = page.locator(".dw-desktop-workflow");
    const rows = surface.locator("li.dw-preview-row");
    const open = (title: string) =>
      rows
        .filter({ has: page.getByText(title, { exact: true }) })
        .getByRole("button", { name: copy["common.open"], exact: true })
        .click();
    const requirement = (id: string) =>
      rows.filter({ has: page.locator("bdi").and(page.getByText(id, { exact: true })) });
    const result = (id: string) => requirement(id).locator(".dw-tag");
    await open(copy["lifecycle.spec.refunds"]);
    expect(await result("FR-6").innerText()).toBe(copy["lifecycle.spec.noTest"]);
    await open(copy["lifecycle.spec.coverage"]);
    expect(await result("R1").getAttribute("data-tone")).toBe("success");
    expect(await result("R2").getAttribute("data-tone")).toBe("danger");
    expect(await result("R6").getAttribute("data-tone")).toBe("neutral");
    expect(await result("R6").innerText()).toBe(copy["lifecycle.spec.noTest"]);

    await surface.getByRole("button", { name: copy["common.back"], exact: true }).click();
    await surface.getByRole("button", { name: copy["dashboardPreview.answer"] }).click();
    const answer = surface.getByRole("textbox", { name: copy["lifecycle.spec.question"] });
    const save = surface.getByRole("button", { name: copy["common.save"], exact: true });
    await answer.fill(" ");
    await expect.poll(() => save.isEnabled()).toBe(false);
    const response = "Insurance is handled separately from the refund.";
    await answer.fill(response);
    await save.click();
    await answer.waitFor({ state: "hidden" });
    await open(copy["lifecycle.spec.coverage"]);
    await surface.getByRole("button", { name: copy["common.back"], exact: true }).click();
    await surface.getByText(response, { exact: true }).waitFor();
  });

  it("keeps a specification draft when leaving the editor and keeps its text out of other specifications", async () => {
    const copy = catalogs.en;
    const surface = page.locator(".dw-desktop-workflow");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/board/specifications");
    const button = (label: string) => surface.getByRole("button", { name: label, exact: true });
    const editDraft = () => button(copy["common.continue"]).click();
    const description = surface.getByRole("textbox", { name: copy["lifecycle.spec.describe"] });
    const review = button(copy["lifecycle.spec.reviewDraft"]);
    const draft = "Show booking deadlines in the workspace’s timezone.";
    await button(copy["lifecycle.emptyView"]).click();
    await button(copy["lifecycle.spec.new"]).click();
    await description.fill("   ");
    expect(await review.isEnabled()).toBe(false);
    await description.fill(draft);
    await button(copy["common.back"]).click();
    await editDraft();
    expect(await description.inputValue()).toBe(draft);
    await review.click();
    await surface.getByText(draft, { exact: true }).waitFor();
    await button(copy["common.back"]).click();
    await surface
      .locator("li.dw-preview-row")
      .filter({ has: page.getByText(copy["lifecycle.spec.refunds"], { exact: true }) })
      .getByRole("button", { name: copy["common.open"], exact: true })
      .click();
    await surface
      .getByRole("heading", { name: copy["lifecycle.spec.refunds"], exact: true })
      .waitFor();
    expect(await surface.getByText(draft, { exact: true }).count()).toBe(0);
  });

  it("keeps process actions read-only until controls are available and asks before restarting", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/system/controls?section=processes");
    const system = page.locator(".dw-system-controls");
    const process = system.getByRole("button", { name: "neo4j", exact: true });
    const detail = system.getByRole("complementary", { name: "neo4j", exact: true });
    const restartName = copy["systemControls.action.restart"];
    const restart = detail.getByRole("button", { name: restartName, exact: true });
    const login = detail.getByRole("switch", { name: copy["systemRound.startLogin"], exact: true });
    const scenario = system.getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("readonly");
    await process.click();
    await detail.getByText(copy["systemRound.healthFailed"], { exact: true }).waitFor();
    expect(await login.isEnabled()).toBe(false);
    expect(await restart.count()).toBe(0);

    await scenario.selectOption("normal");
    await process.click();
    expect(await login.isEnabled()).toBe(true);
    await restart.click();
    const confirm = page.getByRole("dialog", {
      name: copy["systemRound.confirm.restart"].replace("{name}", "neo4j"),
    });
    await confirm.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await detail.getByText(copy["systemRound.healthFailed"], { exact: true }).waitFor();
    await restart.click();
    await confirm.getByRole("button", { name: restartName, exact: true }).click();
    const row = system
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name: "neo4j", exact: true }) });
    await row.getByText(copy["installation.process.starting"], { exact: true }).waitFor();
    await process.click();
    expect(await detail.getByText(copy["systemRound.healthFailed"], { exact: true }).count()).toBe(
      0,
    );
  });

  it("requires System stop confirmation and restores process controls on start", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/system/controls?section=resources");
    await openDesktopPage("#/system/controls?section=processes");
    const system = page.locator(".dw-system-controls");
    const table = system.getByRole("table", { name: copy["installation.processes"], exact: true });
    const stopName = copy["systemPreview.stop"];
    const start = system.getByRole("button", { name: copy["systemPreview.start"], exact: true });
    const stop = system.getByRole("button", { name: stopName, exact: true });
    const confirm = page.getByRole("dialog", { name: copy["systemFrames.stopTitle"], exact: true });
    const stopped = table.getByText(copy["installation.process.stopped"], { exact: true });
    const stoppedBefore = await stopped.count();
    await stop.click();
    await confirm.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await confirm.waitFor({ state: "hidden" });
    expect(await start.count()).toBe(0);
    expect(await stopped.count()).toBe(stoppedBefore);

    await stop.click();
    await confirm.getByRole("button", { name: stopName, exact: true }).click();
    await start.waitFor();
    await expect.poll(() => stopped.count()).toBeGreaterThan(stoppedBefore);
    await table.getByRole("button", { name: "neo4j", exact: true }).click();
    const details = system.getByRole("complementary", { name: "neo4j" });
    await details.getByText(copy["installation.process.stopped"], { exact: true }).waitFor();
    expect(
      await details.getByRole("switch", { name: copy["systemRound.startLogin"] }).isEnabled(),
    ).toBe(false);
    await start.click();
    await stop.waitFor();
    await details.getByText(copy["installation.process.stopped"], { exact: true }).waitFor({
      state: "hidden",
    });
    expect(
      await details.getByRole("switch", { name: copy["systemRound.startLogin"] }).isEnabled(),
    ).toBe(true);
    await details.getByRole("button", { name: copy["common.close"], exact: true }).click();
  });

  it("requires online confirmation before changing the licence card and clears expiry on removal", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/system/controls?section=licences");
    const system = page.locator(".dw-system-controls");
    const card = system
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: copy["systemControls.licence.sample"] }) });
    const replace = copy["systemRound.licence.replace"];
    const title = copy["systemRound.licence.addFor"].replace(
      "{name}",
      copy["systemControls.licence.sample"],
    );
    await card.getByRole("button", { name: replace, exact: true }).click();
    const form = page.getByRole("dialog", { name: title, exact: true });
    const apply = form.getByRole("button", { name: copy["systemControls.apply"], exact: true });
    expect(await apply.isEnabled()).toBe(false);
    const key = form
      .getByLabel(copy["systemControls.licence.key"], { exact: true })
      .and(form.locator('input[type="password"]'));
    await key.fill("sample key");
    await apply.click();

    const confirmation = page.getByRole("dialog", { name: copy["systemRound.licence.online"] });
    await confirmation.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await form.waitFor();
    await form.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await card.getByText(copy["systemControls.licence.soon"], { exact: true }).waitFor();

    await card.getByRole("button", { name: replace, exact: true }).click();
    expect(await apply.isEnabled()).toBe(false);
    await key.fill("replacement");
    await apply.click();
    await confirmation
      .getByRole("button", { name: copy["systemRound.licence.checkOnline"], exact: true })
      .click();
    await card.getByText(copy["systemControls.licence.valid"], { exact: true }).waitFor();
    await card.getByText("2027-11-20", { exact: true }).waitFor();

    await card.getByRole("button", { name: copy["systemControls.remove"], exact: true }).click();
    await card.getByText(copy["systemControls.licence.missing"], { exact: true }).waitFor();
    expect(await card.getByText("2026-12-03", { exact: true }).count()).toBe(0);
    expect(await card.getByText("2027-11-20", { exact: true }).count()).toBe(0);
    await card
      .getByRole("button", { name: copy["systemControls.licence.add"], exact: true })
      .waitFor();
  });

  it("refuses a changed module digest and applies only an approved module example", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/system/controls?section=modules");
    const system = page.locator(".dw-system-controls");
    const scenario = system.getByLabel(copy["languagesPreview.scenario"]);
    const install = system.getByRole("button", {
      name: copy["systemControls.module.install"],
      exact: true,
    });
    const localName = copy["systemControls.module.sample"];
    const moduleSwitch = system.getByRole("switch", {
      name: copy["systemRound.moduleSwitch"].replace("{name}", localName),
    });
    await scenario.selectOption("lockdown");
    await system.getByText(copy["systemControls.module.locked"], { exact: true }).waitFor();
    expect(await install.isEnabled()).toBe(false);
    expect(await moduleSwitch.isEnabled()).toBe(false);
    await scenario.selectOption("normal");
    await expect.poll(() => moduleSwitch.getAttribute("aria-checked")).toBe("true");

    const detail = system.locator(".dw-system-control-detail");
    await system.getByRole("button", { name: localName, exact: true }).click();
    await detail.getByRole("button", { name: copy["systemPreview.update"], exact: true }).click();
    await system
      .getByText(copy["systemRound.changedSince"].replace("{version}", "0.4.2"), { exact: true })
      .waitFor();
    await system.getByText(copy["systemRound.permission.newDownload"], { exact: true }).waitFor();
    await system.getByText(copy["systemRound.unchanged"], { exact: true }).waitFor();
    await system.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    const moduleRow = (name: string) =>
      system.getByRole("row").filter({
        has: page.getByRole("button", { name, exact: true }),
      });
    await moduleRow(localName).getByText("0.4.2", { exact: true }).waitFor();

    const vector = copy["systemRound.module.vector"];
    await system.getByRole("button", { name: vector, exact: true }).click();
    expect(
      await detail
        .getByRole("button", { name: copy["systemPreview.update"], exact: true })
        .isEnabled(),
    ).toBe(false);
    await detail.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await install.click();
    await system
      .getByRole("button", { name: copy["systemControls.module.showRefused"], exact: true })
      .click();
    await system.getByText(copy["systemControls.module.changedDigest"], { exact: true }).waitFor();
    const review = system.getByRole("button", {
      name: copy["systemRound.continueApprove"],
      exact: true,
    });
    expect(await review.isEnabled()).toBe(false);
    await system.getByRole("button", { name: copy["management.retry"], exact: true }).click();
    await system.getByRole("button", { name: copy["common.continue"], exact: true }).click();
    await review.click();
    await system
      .getByRole("radiogroup", { name: copy["systemRound.installFor"], exact: true })
      .getByText(copy["systemRound.workspaceScope"], { exact: true })
      .click();
    await system
      .getByRole("combobox", { name: copy["glossary.workspace"] })
      .selectOption("personal");
    await system
      .getByRole("button", { name: copy["systemControls.module.approveInstall"], exact: true })
      .click();
    await system
      .getByRole("button", { name: copy["systemRound.openModules"], exact: true })
      .click();
    await moduleRow(localName).getByText("0.5.0", { exact: true }).waitFor();
    await moduleRow(vector).getByText("2.1.0", { exact: true }).waitFor();
  });

  it("requires confirmation before reassigning a shortcut and restores both defaults", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=shortcuts");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const pane = settings.locator(".dw-settings-pane");
    const shortcut = (name: string) =>
      pane.locator(".dw-settings-row").filter({ has: page.getByText(name, { exact: true }) });
    const palette = shortcut(copy["shortcuts.commandPalette"]);
    const assistant = shortcut(copy["shortcuts.askAssistant"]);
    const edit = assistant.getByRole("button", { name: copy["wizard.review.edit"], exact: true });
    const capture = pane.getByRole("textbox", { name: copy["extraSettings.shortcutNew"] });
    const reassign = pane.getByRole("button", {
      name: copy["extraSettings.saveAnyway"],
      exact: true,
    });
    const command = "⌘K";
    const assistantDefault = "⌘J";

    await edit.click();
    await capture.press("Meta+q");
    await pane.getByText(copy["extraSettings.reserved"], { exact: true }).waitFor();
    expect(
      await pane.getByRole("button", { name: copy["common.save"], exact: true }).isDisabled(),
    ).toBe(true);
    await capture.press("Meta+k");
    await reassign.waitFor();
    expect(await capture.inputValue()).toBe(command);
    expect(new URL(page.url()).hash).toBe("#/settings/details?section=shortcuts");
    await pane.getByRole("button", { name: copy["common.back"], exact: true }).click();
    await palette.getByText(command, { exact: true }).waitFor();
    await assistant.getByText(assistantDefault, { exact: true }).waitFor();

    await edit.click();
    await capture.press("Meta+k");
    await reassign.click();
    await expect
      .poll(() => palette.locator(".dw-review-actions").textContent())
      .toBe(copy["mode.off"] + copy["wizard.review.edit"]);
    await assistant.getByText(command, { exact: true }).waitFor();
    await pane.getByRole("button", { name: copy["settingsDialog.reset"], exact: true }).click();
    await palette.getByText(command, { exact: true }).waitFor();
    await assistant.getByText(assistantDefault, { exact: true }).waitFor();
  });

  it("retains Assistant instructions and reasoning choices when reopening settings editors", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=assistant");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const pane = settings.locator(".dw-settings-pane");
    const instructionsLabel = copy["extraSettings.instructions"];
    const instructionDialog = page.getByRole("dialog", { name: instructionsLabel, exact: true });
    const edit = pane
      .locator(".dw-settings-row")
      .filter({ has: page.getByText(instructionsLabel, { exact: true }) })
      .getByRole("button", { name: copy["wizard.review.edit"], exact: true });
    const instructions = instructionDialog.getByRole("textbox", { name: instructionsLabel });
    const draft = "Ask for the change log before planning a deployment.";
    await edit.click();
    await instructions.fill(draft);
    await instructionDialog.getByRole("button", { name: copy["common.save"], exact: true }).click();
    await instructionDialog.waitFor({ state: "hidden" });
    await edit.click();
    expect(await instructions.inputValue()).toBe(draft);
    await instructionDialog
      .getByRole("button", { name: copy["common.close"], exact: true })
      .click();

    const reasoning = page.getByRole("dialog", {
      name: copy["settingsDialog.reasoning"],
      exact: true,
    });
    const choose = pane.getByRole("button", { name: copy["settingsDialog.choose"], exact: true });
    const deep = reasoning.getByRole("switch", { name: copy["assistantPreview.choice.deep"] });
    await choose.click();
    expect(await deep.getAttribute("aria-checked")).toBe("false");
    await deep.click();
    await reasoning.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await choose.click();
    expect(await deep.getAttribute("aria-checked")).toBe("true");
    await reasoning.getByRole("button", { name: copy["common.close"], exact: true }).click();
  });

  it("focuses the location choice and keeps radio shortcuts on keyboard controls", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/help/explorations");
    const preview = page.locator(".dw-reference-window");
    const start = preview.getByRole("button", { name: copy["referencePreview.getStarted"] });
    const local = preview.locator('input[type="radio"][value="local"]');
    const remote = preview.locator('input[type="radio"][value="server"]');
    await start.press("Enter");
    await expect.poll(() => local.and(page.locator(":focus")).count()).toBe(1);
    expect(await local.isChecked()).toBe(true);
    await page.keyboard.press("2");
    await expect.poll(() => remote.isChecked()).toBe(true);
    await remote.press("1");
    await expect.poll(() => local.isChecked()).toBe(true);
    await remote.press("Escape");
    await start.waitFor();

    await page.getByRole("tab", { name: copy["referencePreview.directionC"], exact: true }).click();
    await start.press("Enter");
    await preview.locator(".dw-reference-window__sidebar").waitFor();
    await expect.poll(() => local.and(page.locator(":focus")).count()).toBe(1);
    expect(await local.isChecked()).toBe(true);
  });

  it("keeps the profile photo editor open for a rejected file and accepts a supported image", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=account");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const photoLabel = copy["workspaceSettings.photo"];
    const row = settings
      .locator(".dw-settings-row")
      .filter({ has: page.getByText(photoLabel, { exact: true }) });
    await row.getByRole("button", { name: copy["workspaceSettings.change"], exact: true }).click();
    const editor = page.getByRole("dialog", { name: photoLabel, exact: true });
    const file = editor.getByLabel(photoLabel, { exact: true });
    await file.setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("This file is not an image."),
    });
    await editor.getByText(copy["workspaceSettings.photoInvalid"], { exact: true }).waitFor();
    expect(await file.getAttribute("aria-invalid")).toBe("true");

    await file.setInputFiles(join(APP_DIR, "../../brand/desktop/linux/512x512.png"));
    await editor.waitFor({ state: "hidden" });
    await row.getByText("512x512.png", { exact: true }).waitFor();
  });

  it("keeps an irreversible entry read-only and restores the selected activity entry", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=activity");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const row = (label: string) =>
      settings.locator(".dw-settings-row").filter({
        has: page.getByText(label, { exact: true }),
      });
    const restored = row(copy["workspaceSettings.event.push"]);
    const other = row(copy["workspaceSettings.event.lockdown"]);
    const irreversible = row(copy["workspaceSettings.event.machine"]);
    const revert = (entry: ReturnType<typeof row>) =>
      entry.getByRole("button", { name: copy["workspaceSettings.revert"], exact: true });
    const filter = settings.getByLabel(copy["workspaceSettings.activityFilter"], { exact: true });

    await irreversible.waitFor();
    expect(await revert(irreversible).count()).toBe(0);
    await filter.selectOption("revertible");
    await irreversible.waitFor({ state: "hidden" });
    await revert(restored).click();
    await restored.getByText(copy["workspaceSettings.reverted"], { exact: true }).waitFor();
    expect(await revert(restored).count()).toBe(0);
    expect(await revert(other).isEnabled()).toBe(true);
    await filter.selectOption("all");
    await irreversible.waitFor();
    await restored.getByText(copy["workspaceSettings.reverted"], { exact: true }).waitFor();
  });

  it("keeps the current session when signing out other sample devices", async () => {
    const copy = catalogs.en;
    const before = Owner.parse(await apiJson("/v1/owner"));
    await openDesktopPage("#/settings/details?section=devices");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    await settings.getByRole("heading", { name: copy["settingsDialog.devicesSessions"] }).waitFor();
    const row = (label: string) =>
      settings.locator(".dw-settings-row").filter({
        has: page.getByText(label, { exact: true }),
      });
    const signOut = (label: string) =>
      row(label).getByRole("button", { name: copy["signIn.action.signOut"], exact: true });
    await signOut("iPhone").click();
    await row("iPhone").waitFor({ state: "hidden" });
    await row("MacBook").waitFor();
    await signOut(copy["settingsDialog.endOtherSessions"]).click();
    await row("MacBook").waitFor({ state: "hidden" });
    await row(copy["signIn.thisMac"]).getByText(copy["installation.active"]).waitFor();
    expect(Owner.parse(await apiJson("/v1/owner")).id).toBe(before.id);
  });

  it("shows log retention and checks destructive confirmations in the privacy example", async () => {
    const copy = catalogs.en;
    const workspaceIds = async () =>
      WorkspaceList.parse(await apiJson("/v1/workspaces"))
        .workspaces.map(({ id }) => id)
        .toSorted();
    const before = await workspaceIds();
    await openDesktopPage("#/settings/details?section=privacy");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const pane = settings.locator(".dw-settings-pane");
    const tab = (name: string) => pane.getByRole("tab", { name, exact: true });
    const retention = pane.getByRole("combobox", { name: copy["settingsDialog.keepLogs"] });
    await retention.selectOption("60");
    await tab(copy["extraSettings.storage"]).click();
    const logs = pane
      .locator(".dw-settings-row")
      .filter({ hasText: copy["extraSettings.storage.logs"] });
    await logs.getByText("60 days", { exact: true }).waitFor();
    await logs.getByText("6.8 GB", { exact: true }).waitFor();
    const clean = copy["systemControls.clean"];
    const cleanDialog = page.getByRole("dialog", { name: clean, exact: true });
    await pane.getByRole("button", { name: clean, exact: true }).click();
    await cleanDialog.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await cleanDialog.waitFor({ state: "hidden" });
    expect(await logs.getByText("6.8 GB", { exact: true }).isVisible()).toBe(true);

    await pane.getByRole("button", { name: clean, exact: true }).click();
    await cleanDialog.getByRole("button", { name: clean, exact: true }).click();
    await logs.getByText("5.6 GB", { exact: true }).waitFor();
    await pane.getByText("2.1 GB", { exact: true }).waitFor();
    await tab(copy["prefs.nav.privacy"]).click();
    expect(await retention.inputValue()).toBe("60");

    const erase = copy["extraSettings.erase"];
    await pane.getByRole("button", { name: erase, exact: true }).click();
    const eraseDialog = page.getByRole("dialog", { name: copy["settingsDialog.eraseTitle"] });
    const confirm = eraseDialog.getByRole("button", { name: erase, exact: true });
    const phrase = eraseDialog.getByRole("textbox", {
      name: copy["extraSettings.eraseConfirm"].replace("{word}", "erase"),
    });
    await phrase.fill("erase later");
    expect(await confirm.isEnabled()).toBe(false);
    await phrase.fill("erase");
    expect(await confirm.isEnabled()).toBe(true);
    await eraseDialog.getByRole("button", { name: copy["settingsDialog.keepData"] }).click();
    await eraseDialog.waitFor({ state: "hidden" });
    expect(await workspaceIds()).toEqual(before);
  });

  it("reviews extension tools and refuses an extension whose digest changed", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=extensions");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const pane = settings.locator(".dw-settings-pane");
    const review = (item: string) =>
      pane
        .getByRole("listitem")
        .filter({ has: page.getByText(item, { exact: true }) })
        .getByRole("button", { name: copy["approvalPreview.review"], exact: true });
    const approve = pane.getByRole("button", {
      name: copy["systemControls.module.approveInstall"],
      exact: true,
    });
    const tab = (name: string) => pane.getByRole("tab", { name, exact: true });

    await pane.getByRole("button", { name: copy["extensionExamples.toggleOffline"] }).click();
    await pane.getByText(copy["extensionExamples.cachedTitle"], { exact: true }).waitFor();
    expect(await review(copy["extensionExamples.item.release"]).count()).toBe(0);
    await pane.getByRole("button", { name: copy["management.retry"], exact: true }).click();

    await review(copy["extensionExamples.item.release"]).click();
    await pane.getByText(copy["extensionExamples.mismatch"], { exact: true }).waitFor();
    expect(await approve.count()).toBe(0);
    await pane.getByRole("button", { name: copy["common.back"], exact: true }).click();

    await review(copy["extensionExamples.item.tracker"]).click();
    const tools = pane.getByText("list_issues · read_issue · create_issue · update_issue");
    expect(await tools.count()).toBe(0);
    await pane.getByRole("button", { name: copy["workPreview.details"], exact: true }).click();
    await tools.waitFor();
    await approve.click();
    await tab(copy["extensionExamples.tab.installed"]).click();
    await pane.getByText(copy["extensionExamples.item.tracker"], { exact: true }).waitFor();
    expect(
      await pane.getByText(copy["extensionExamples.item.release"], { exact: true }).count(),
    ).toBe(0);
  });

  it("explains the same inherited dependency policy that applies in the project workflow", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/policies");
    const settings = page.locator(".dw-settings-page-preview");
    const install = copy["desktopPolicy.action.install"];
    const trigger = (mode: string) =>
      settings.getByRole("button", { name: `${install}: ${mode}`, exact: true });
    const menu = settings.getByRole("menu", { name: install, exact: true });
    const chooseAuto = async () => {
      await trigger(copy["mode.notify"]).click();
      await menu.getByRole("menuitemradio", { name: copy["mode.auto"], exact: true }).click();
    };
    const confirmation = page.getByRole("dialog", { name: copy["desktopPolicy.confirm"] });
    await chooseAuto();
    await confirmation
      .getByRole("button", { name: copy["settingsScenes.keepNotify"], exact: true })
      .click();
    await trigger(copy["mode.notify"]).waitFor();
    await chooseAuto();
    await confirmation
      .getByRole("button", { name: copy["desktopPolicy.setAuto"], exact: true })
      .click();
    await trigger(copy["mode.auto"]).waitFor();

    const scopes = settings.getByRole("tablist", { name: copy["glossary.scope"], exact: true });
    const workspace = scopes.getByRole("tab", { name: "Work", exact: true });
    const project = scopes.getByRole("tab", { name: "Ajrly", exact: true });
    expect(await project.getAttribute("tabindex")).toBe("-1");
    await workspace.press("ArrowRight");
    await expect.poll(() => project.getAttribute("aria-selected")).toBe("true");
    expect(await project.getAttribute("tabindex")).toBe("0");
    expect(await project.and(page.locator(":focus")).count()).toBe(1);
    await trigger(copy["mode.auto"]).click();
    await menu.getByRole("menuitem", { name: copy["desktopPolicy.explain"], exact: true }).click();
    const explanation = page.getByRole("dialog", {
      name: copy["desktopPolicy.explain"],
      exact: true,
    });
    await explanation.waitFor();
    const effective = explanation
      .locator(".dw-rule-row")
      .getByText(copy["mode.auto"], { exact: true });
    await effective.waitFor({ timeout: 5_000 });
    const scopeMode = (scope: "global" | "workspace" | "project" | "agent", mode: string) =>
      explanation
        .locator(".dw-settings-row")
        .filter({ has: page.getByText(copy[`desktopPolicy.scope.${scope}`], { exact: true }) })
        .getByText(mode, { exact: true });
    await scopeMode("global", copy["mode.notify"]).waitFor();
    await scopeMode("workspace", copy["mode.auto"]).waitFor();
    await scopeMode("project", copy["mode.auto"]).waitFor({ timeout: 5_000 });
    await explanation.getByRole("button", { name: copy["common.close"], exact: true }).click();

    await trigger(copy["mode.auto"]).click();
    await menu.getByRole("menuitemradio", { name: copy["mode.off"], exact: true }).click();
    await settings.getByRole("tab", { name: copy["management.role.builder"], exact: true }).click();
    await trigger(copy["mode.off"]).click();
    await menu.getByRole("menuitem", { name: copy["desktopPolicy.explain"], exact: true }).click();
    await scopeMode("agent", copy["mode.off"]).waitFor();
    await explanation.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await settings.getByRole("tab", { name: "Ajrly", exact: true }).click();
    await settings.getByRole("button", { name: copy["desktopPolicy.undo"], exact: true }).click();
    await trigger(copy["mode.auto"]).waitFor();

    const merge = copy["desktopPolicy.action.merge"];
    await settings
      .getByRole("button", { name: `${merge}: ${copy["mode.ask"]}`, exact: true })
      .click();
    const offered = settings.getByRole("menu", { name: merge }).getByRole("menuitemradio");
    expect(await offered.allTextContents()).toEqual([copy["mode.ask"]]);
    await offered.first().press("Escape");
    await settings.getByRole("tab", { name: "Work", exact: true }).click();
    await settings
      .getByRole("button", { name: copy["settingsScenes.resetBalanced"], exact: true })
      .click();
    await settings.getByRole("tab", { name: "Ajrly", exact: true }).click();
    await trigger(copy["mode.notify"]).waitFor();
  });

  it("downloads the selected Markdown document and writes a Run export as plain text", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    await openDesktopPage("#/library/browse");
    const library = page.locator(".dw-desktop-workflow");
    const panel = library.getByRole("tabpanel");
    const refund = "refund-rules.md";
    await panel.getByRole("button", { name: refund, exact: true }).click();
    const document = page.getByRole("dialog", { name: refund, exact: true });
    await document
      .getByRole("heading", { name: copy["management.library.refunds"], exact: true })
      .waitFor();
    const download = (dialog: Locator) =>
      dialog.getByRole("button", { name: copy["libraryFrames.download"], exact: true }).click();
    const markdown = await saveTextTo(
      "test-library-refund-rules.md",
      () => download(document),
      copy["taskFrames.criterion.item5"],
    );
    expect(markdown).toContain(copy["management.library.refunds"]);
    expect(markdown).toContain(copy["taskFrames.criterion.item1"]);
    await document.getByRole("button", { name: copy["common.close"], exact: true }).click();

    await library
      .getByRole("tab", { name: copy["management.library.exports"], exact: true })
      .click();
    const exportName = "AJR-147-run.html";
    await panel.getByRole("button", { name: exportName, exact: true }).click();
    const run = page.getByRole("dialog", { name: exportName, exact: true });
    const finalEvent = `12:14 ${copy["libraryFrames.edited"]}`;
    const summary = await saveTextTo(
      "test-library-ajr-147-run.txt",
      () => download(run),
      finalEvent,
    );
    expect(summary).toContain(`12:02 ${copy["libraryFrames.started"]}`);
    expect(summary).toContain(finalEvent);
    expect(summary).not.toContain(copy["taskFrames.criterion.item1"]);
    await run.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await library.getByRole("tab", { name: copy["management.library.all"], exact: true }).click();
  });

  it("keeps evidence files when the Library workflow denies deletion", async () => {
    const copy = catalogs.en;
    const library = page.locator(".dw-desktop-workflow");
    await openDesktopPage("#/home");
    await library.waitFor({ state: "hidden" });
    await openDesktopPage("#/library/browse");
    const search = library.getByRole("searchbox", { name: copy["management.library.search"] });
    const task = library.getByLabel(copy["workPreview.tasks"]);
    await task.selectOption("AJR-144");
    await search.fill("checkout");
    const panel = library.getByRole("tabpanel");
    const imageName = "checkout-flow.png";
    const image = panel.locator(".dw-library-preview-anchor").filter({ hasText: imageName });
    await image
      .getByRole("button", { name: copy["management.library.itemMenu"], exact: true })
      .click();
    const menu = image.getByRole("group", { name: copy["management.library.itemMenu"] });
    expect(
      await menu.getByRole("button", { name: copy["libraryFrames.download"] }).isEnabled(),
    ).toBe(false);
    await menu.getByRole("button", { name: copy["libraryFrames.delete"], exact: true }).click();
    const refusal = page.getByRole("dialog", { name: copy["libraryFrames.refused"], exact: true });
    await refusal.getByText(copy["libraryFrames.required"].replace("{task}", "AJR-144")).waitFor();
    expect(
      await refusal
        .getByRole("button", { name: copy["libraryFrames.delete"], exact: true })
        .isVisible(),
    ).toBe(false);
    await refusal.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await image.getByRole("button", { name: imageName, exact: true }).click();
    const preview = page.getByRole("dialog", { name: imageName, exact: true });
    await preview.getByText(copy["libraryFrames.imagePreview"], { exact: true }).waitFor();
    await preview
      .getByRole("button", { name: copy["management.library.favourite"], exact: true })
      .click();
    await preview.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await library
      .getByRole("tab", { name: copy["management.library.favourites"], exact: true })
      .click();
    await panel.getByRole("button", { name: imageName, exact: true }).waitFor();
    expect(
      await panel.getByRole("button", { name: "refund-rules.md", exact: true }).isVisible(),
    ).toBe(false);
    await search.fill("missing");
    await panel.getByText(copy["management.library.noMatch"], { exact: true }).waitFor();
    await panel.getByRole("button", { name: copy["libraryFrames.clear"], exact: true }).click();
    await panel.getByRole("button", { name: "refund-rules.md", exact: true }).waitFor();
    expect(await task.inputValue()).toBe("all");
    expect(await search.inputValue()).toBe("");

    const all = library.getByRole("tab", { name: copy["management.library.all"], exact: true });
    const skills = library.getByRole("tab", {
      name: copy["management.library.skills"],
      exact: true,
    });
    await all.press("End");
    await expect.poll(() => skills.getAttribute("aria-selected")).toBe("true");
    await panel.getByText(copy["library.builtInEnAr"], { exact: true }).waitFor();
    await skills.press("Home");
    await expect.poll(() => all.getAttribute("aria-selected")).toBe("true");
    await panel.getByRole("button", { name: "refund-rules.md", exact: true }).waitFor();
  });

  it("requires confirmation for a free-text planning command and keeps results in the workflow", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/search/commands");
    const palette = page.getByRole("dialog", { name: copy["palette.placeholder"] });
    const search = palette.getByRole("combobox");
    const confirm = palette.getByRole("button", { name: copy["paletteExamples.confirm"] });
    const cancel = palette.getByRole("button", { name: copy["common.cancel"], exact: true });
    await search.fill(copy["paletteExamples.query.plan"]);
    await palette.getByText(copy["paletteExamples.willDo"], { exact: true }).waitFor();
    await cancel.click();
    await expect.poll(() => search.inputValue()).toBe("");
    expect(new URL(page.url()).hash).toBe("#/search/commands");
    await search.fill(copy["paletteExamples.query.plan"]);
    await confirm.click();
    await page.waitForURL((url) => url.hash === "#/board/plan/new");
    await page.getByRole("textbox", { name: copy["planFeature.feature"] }).waitFor();

    const openTaskAction = async (name: string, destination: string) => {
      await openDesktopPage("#/search/commands");
      await search.fill("AJR-142");
      await palette.getByRole("option", { name, exact: false }).click();
      await page.waitForURL((url) => url.hash === destination);
    };
    await openTaskAction(copy["paletteExamples.board"], "#/board/work-items");
    await page.locator(".dw-board-preview-body").waitFor();
    await openTaskAction(copy["paletteExamples.answer"], "#/inbox");
    await page
      .locator(".dw-inbox-preview-body")
      .getByRole("tablist", {
        name: copy["inbox.title"],
        exact: true,
      })
      .waitFor();
    await openTaskAction(copy["paletteExamples.review"], "#/board/approval");
    await page
      .getByRole("dialog", { name: copy["approvalPreview.modalTitle"], exact: true })
      .waitFor();
  });

  it("requires a denial reason and keeps settled approval previews closed to action", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/design/approval-deny");
    const dialog = page.getByRole("dialog", {
      name: copy["approvalPreview.modalTitle"],
      exact: true,
    });
    const deny = dialog.getByRole("button", {
      name: copy["approvalPreview.denySubmit"],
      exact: true,
    });
    const reason = dialog.getByPlaceholder(copy["approvalPreview.reason"]);
    await reason.waitFor();
    await reason.fill("   ");
    expect(await deny.isEnabled()).toBe(false);
    await reason.fill("The review is missing the migration plan.");
    await deny.click();
    await dialog.waitFor({ state: "hidden" });
    await page.getByText(copy["approvalPreview.result.denied"], { exact: true }).waitFor();

    const settled = [
      [copy["approvalPreview.expired"], copy["approvalPreview.expiredLead"]],
      [copy["approvalPreview.decided"], copy["approvalPreview.decidedLead"]],
    ] as const;
    for (const [label, detail] of settled) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await dialog.getByText(detail, { exact: true }).waitFor();
      expect(
        await dialog
          .getByRole("button", { name: copy["approvalPreview.approve"], exact: true })
          .count(),
      ).toBe(0);
      await dialog.getByRole("button", { name: copy["common.close"], exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }
  });

  it("keeps Home run controls clickable when the Side Workspace narrows the page", async () => {
    const copy = catalogs.en;
    const metrics = await page.context().newCDPSession(page);
    const toggle = page
      .locator("header.dw-app__toolbar")
      .getByRole("button", { name: copy["sideWorkspace.toggle"], exact: true });
    const dock = page.locator(".dw-app__dock-workspace");
    const workspace = page.locator(".dw-side-workspace");
    const dockIsOpen = async () => (await toggle.getAttribute("aria-pressed")) === "true";
    let wasOpen: boolean | undefined;
    let movedDock = false;
    try {
      await metrics.send("Emulation.setDeviceMetricsOverride", {
        width: 1200,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await openDesktopPage("#/home/activity-example");
      wasOpen = await dockIsOpen();
      if (wasOpen) await toggle.click();
      const home = page.locator(".dw-home-preview");
      const content = home.locator(".dw-home-preview-main");
      const activity = home.locator(".dw-home-preview-aside");
      const row = content.locator(".dw-run-row").filter({ hasText: "AJR-147" });
      const control = row.getByRole("button", { name: copy["run.action.pause"], exact: true });
      await control.waitFor();
      await expect
        .poll(async () => {
          const [main, button] = await Promise.all([content.boundingBox(), control.boundingBox()]);
          return main !== null && button !== null && button.x + button.width <= main.x + main.width;
        })
        .toBe(true);

      await toggle.click();
      const moveToSide = workspace.getByRole("button", {
        name: copy["sideWorkspace.dockSide"],
        exact: true,
      });
      await dock.waitFor();
      if (await moveToSide.isVisible()) {
        await moveToSide.click();
        movedDock = true;
      }
      await expect.poll(() => dock.getAttribute("data-dock")).toBe("side");
      await activity.waitFor();
      await expect
        .poll(async () => {
          const [main, rail] = await Promise.all([content.boundingBox(), activity.boundingBox()]);
          return main !== null && rail !== null && rail.y >= main.y + main.height;
        })
        .toBe(true);
      await control.click();
      await row.getByRole("button", { name: copy["run.action.resume"], exact: true }).waitFor();
    } finally {
      await metrics.send("Emulation.clearDeviceMetricsOverride").finally(() => metrics.detach());
      if (movedDock) {
        await workspace
          .getByRole("button", { name: copy["sideWorkspace.dockBottom"], exact: true })
          .click();
      }
      if (wasOpen !== undefined && (await dockIsOpen()) !== wasOpen) await toggle.click();
      await openDesktopPage("#/home");
      await page.locator(".dw-home-preview").waitFor({ state: "hidden" });
    }
  });

  it("keeps a paused Home run paused after resuming the rest and records an answer", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home/activity-example");
    const home = page.locator(".dw-home-preview");
    const question = home.locator(".dw-home-preview-question");
    const answer = question.getByRole("textbox", { name: copy["dashboardPreview.yourAnswer"] });
    const send = question.getByRole("button", { name: copy["dashboardPreview.sendAnswer"] });
    await answer.fill(" ");
    expect(await send.isEnabled()).toBe(false);
    await answer.fill("Keep bookings made before the cutoff.");
    await send.click();
    await question.getByText(copy["dashboardPreview.answerSaved"], { exact: true }).waitFor();
    await question.getByText("Keep bookings made before the cutoff.", { exact: true }).waitFor();
    await answer.waitFor({ state: "hidden" });

    const first = home.locator(".dw-run-row").filter({ hasText: "AJR-147" });
    const second = home.locator(".dw-run-row").filter({ hasText: "AJR-139" });
    const pause = copy["run.action.pause"];
    const resume = copy["run.action.resume"];
    await first.getByRole("button", { name: pause, exact: true }).click();
    await first.getByRole("button", { name: resume, exact: true }).waitFor();
    await second.getByRole("button", { name: pause, exact: true }).waitFor();

    const pauseAll = copy["shell.pauseAll"];
    await home.getByRole("button", { name: pauseAll, exact: true }).click();
    const confirmation = page.getByRole("dialog", {
      name: copy["homeFrames.pauseTitle"],
      exact: true,
    });
    await confirmation.getByRole("button", { name: pauseAll, exact: true }).click();
    await home.getByText(copy["home.paused.title"], { exact: true }).waitFor();
    expect(await second.getByRole("button", { name: resume, exact: true }).isEnabled()).toBe(false);
    await home.getByRole("button", { name: copy["shell.resumeAll"], exact: true }).click();
    await second.getByRole("button", { name: pause, exact: true }).waitFor();
    expect(await first.getByRole("button", { name: resume, exact: true }).isEnabled()).toBe(true);
    await home.getByRole("button", { name: copy["dashboardPreview.retro"], exact: true }).click();
    const retro = page.getByRole("complementary", {
      name: copy["dashboardPreview.retro"],
      exact: true,
    });
    await retro.getByText(copy["dashboardPreview.retroBody"], { exact: true }).waitFor();
    await retro.getByRole("button", { name: copy["common.close"], exact: true }).click();
  });

  it("keeps Inbox shortcuts inside the selected tab’s content", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/inbox");
    const inbox = page.locator(".dw-inbox-preview-body");
    const updates = inbox.getByRole("tab", { name: copy["inbox.filter.updates"], exact: true });
    await updates.click();
    const panel = inbox.getByRole("tabpanel", { name: copy["inbox.filter.updates"], exact: true });
    const delivery = panel.getByRole("button", { name: copy["dashboardPreview.delivery"] });
    const thread = panel.getByRole("button", {
      name: /AJR-139/u,
    });
    await delivery.waitFor();
    const focused = page.locator(":focus");
    await updates.press("j");
    await expect.poll(() => updates.and(focused).count()).toBe(1);

    await delivery.press("j");
    await expect.poll(() => thread.and(focused).count()).toBe(1);
    await thread.press("k");
    await expect.poll(() => delivery.and(focused).count()).toBe(1);

    await delivery.press("Enter");
    const detail = panel.getByRole("region", { name: copy["dashboardPreview.delivery"] });
    await detail.getByText(copy["settingsPreview.channel.email"]).waitFor();
    await detail.getByRole("button", { name: copy["common.close"] }).press("Escape");
    await detail.waitFor({ state: "hidden" });

    await inbox.getByRole("tab", { name: copy["inbox.filter.needsYou"], exact: true }).click();
    const needsYou = inbox.getByRole("tabpanel", {
      name: copy["inbox.filter.needsYou"],
      exact: true,
    });
    await needsYou
      .getByRole("button", { name: copy["dashboardPreview.answer"], exact: true })
      .click();
    const answer = needsYou.getByRole("textbox", { name: copy["dashboardPreview.yourAnswer"] });
    await answer.press("j");
    await expect.poll(() => answer.inputValue()).toBe("j");
    await expect.poll(() => answer.and(focused).count()).toBe(1);
    await needsYou.getByRole("button", { name: copy["dashboardPreview.sendAnswer"] }).click();
    await needsYou.getByText(copy["dashboardPreview.answerSaved"], { exact: true }).waitFor();
  });

  it("filters finished run events and ends the timeline at the last visible event", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/run");
    const run = page.locator(".dw-run-preview");
    const scenario = run.getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("durations");
    const filter = run.getByRole("group", { name: copy["runFrames.timelineFilter"] });
    const steps = filter.getByRole("button", { name: copy["runScenes.stepsOnly"], exact: true });
    const all = filter.getByRole("button", { name: copy["runFrames.event.all"], exact: true });
    await expect.poll(() => steps.getAttribute("aria-pressed")).toBe("true");
    const finished = run.locator(".dw-run-preview__timeline").last();
    const events = finished.locator(".dw-timeline-event");
    const firstEvent = finished.getByText(copy["workPreview.start"], { exact: true });
    const eventRails = finished.locator(".dw-timeline-event__line");
    expect(await firstEvent.isVisible()).toBe(false);
    expect(await events.count()).toBe(5);
    expect(await eventRails.count()).toBe(4);
    expect(await events.first().innerText()).toContain(copy["workPreview.writingTests"]);
    await all.click();
    await firstEvent.waitFor();
    expect(await events.count()).toBe(6);
    expect(await eventRails.count()).toBe(5);
    expect(await events.last().innerText()).toContain(copy["workPreview.start"]);

    await scenario.selectOption("failed");
    const transcript = run.locator(".dw-terminal");
    const progress = run.locator(".dw-run-preview__progress");
    await progress.getByText(copy["runScenes.failedSummary"], { exact: true }).waitFor();
    await transcript.getByText(copy["workPreview.terminalReadOnly"], { exact: true }).waitFor();
    await transcript.getByText("Tests: 1 failed, 42 passed", { exact: false }).waitFor();
    expect(await transcript.getAttribute("data-state")).toBe("read-only");
    expect(
      await run
        .getByRole("button", { name: copy["workPreview.takeover"], exact: true })
        .isVisible(),
    ).toBe(false);
    await run.getByRole("button", { name: copy["controlPlane.action.retry"], exact: true }).click();
    await expect.poll(() => scenario.inputValue()).toBe("running");
    await run.getByRole("button", { name: copy["run.action.pause"], exact: true }).click();
    await expect.poll(() => scenario.inputValue()).toBe("paused");
    await progress.getByText(copy["runScenes.pausedAfter"], { exact: true }).waitFor();
    await run.getByRole("button", { name: copy["run.action.resume"], exact: true }).click();
    await expect.poll(() => scenario.inputValue()).toBe("running");
    await progress.getByText(copy["workPreview.writingTests"], { exact: true }).waitFor();
  });

  it("keeps the task and branch when a run hands off to another provider", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/run");
    const run = page.locator(".dw-run-preview");
    await run.getByLabel(copy["languagesPreview.scenario"]).selectOption("handoff");
    const title = run.getByRole("heading", { name: /AJR-149/u });
    await title.waitFor();
    const criterion = run.getByText(copy["runScenes.calendarCriterion.dateRange"], { exact: true });
    await criterion.waitFor();
    await run.getByRole("button", { name: copy["runScenes.newRun"], exact: true }).click();
    await title.waitFor();
    await criterion.waitFor();
    await run.getByRole("tab", { name: copy["workPreview.details"], exact: true }).click();
    const details = run.locator(".dw-run-preview__main");
    await details.getByText("agent/ajr-149", { exact: true }).waitFor();
    await details.getByText("Codex", { exact: true }).waitFor();
    expect(await details.getByText("agent/ajr-147", { exact: true }).count()).toBe(0);
  });

  it("shows the comparison for the selected work and applies a suggestion only after review", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/performance");
    const surface = page.locator(".dw-desktop-workflow");
    const kind = surface.getByRole("combobox", { name: copy["lifecycle.performance.kind"] });
    const review = surface.getByRole("button", {
      name: copy["approvalPreview.review"],
      exact: true,
    });
    await surface.getByText("78%", { exact: true }).waitFor();
    await kind.selectOption("features");
    await surface.getByText("68%", { exact: true }).waitFor();
    expect(await surface.getByText("78%", { exact: true }).count()).toBe(0);
    expect(await review.count()).toBe(0);

    await kind.selectOption("bugs");
    await review.click();
    await surface.getByText("78%", { exact: true }).waitFor();
    await surface.getByText("Claude → Codex", { exact: true }).waitFor();
    await surface.getByRole("button", { name: copy["common.back"], exact: true }).click();
    expect(await kind.inputValue()).toBe("bugs");
    await review.click();
    await surface
      .getByRole("button", { name: copy["lifecycle.performance.accept"], exact: true })
      .click();
    await surface.getByText(copy["lifecycle.performance.accepted"], { exact: true }).waitFor();
    expect(await review.count()).toBe(0);
  });

  it("keeps review comments on their diff when another changed file is selected", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/run");
    const run = page.locator(".dw-run-preview");
    await run.getByRole("tab", { name: copy["runScenes.files"] }).click();
    const show = run.getByRole("button", { name: copy["runScenes.showThread"], exact: true });
    const hide = run.getByRole("button", { name: copy["runScenes.hideThread"], exact: true });
    const question = run.getByText(copy["taskFrames.thread.question"], { exact: true });
    await show.click();
    await question.waitFor();
    const comment = run.getByRole("textbox", { name: copy["lifecycle.discussion.reply"] });
    const send = run.getByRole("button", { name: copy["lifecycle.discussion.send"], exact: true });
    await comment.fill("  ");
    await expect.poll(() => send.isEnabled()).toBe(false);
    await comment.fill("Please keep the original booking record.");
    await send.click();
    const added = run.getByText("Please keep the original booking record.", { exact: true });
    await added.waitFor();
    await hide.click();
    await question.waitFor({ state: "hidden" });
    await show.click();
    await added.waitFor();

    await run.getByRole("button", { name: /test\/refund_partial_spec\.ts/u }).click();
    await run.getByText("expect(refund.amount).toEqual(40);", { exact: true }).waitFor();
    expect(await added.count()).toBe(0);
    expect(await question.count()).toBe(0);
    await run.getByRole("button", { name: /src\/booking\/refund\.ts/u }).click();
    await added.waitFor();
    await run
      .getByRole("button", { name: copy["lifecycle.discussion.resolve"], exact: true })
      .click();
    const response = run.locator(".dw-review-comment").filter({
      hasText: copy["taskFrames.thread.answer"],
    });
    await expect.poll(() => response.getAttribute("data-resolved")).toBe("true");
  });

  async function dismissRunSummaryDialog(): Promise<void> {
    const dialog = page.getByRole("dialog", {
      name: catalogs.en["workPreview.exportTitle"],
      exact: true,
    });
    if (!(await dialog.isVisible())) return;
    await dialog.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  }

  it("requires redaction for a private run summary and does not restore the excluded transcript", async ({
    onTestFinished,
  }) => {
    onTestFinished(dismissRunSummaryDialog);
    const copy = catalogs.en;
    await openDesktopPage("#/agents/run");
    const run = page.locator(".dw-run-preview");
    const openExport = run.getByRole("button", {
      name: copy["languagesPreview.export"],
      exact: true,
    });
    await openExport.click();
    const dialog = page.getByRole("dialog", { name: copy["workPreview.exportTitle"], exact: true });
    const redact = dialog.getByRole("switch", { name: copy["runFrames.redact"] });
    const transcript = dialog.getByRole("switch", { name: copy["runFrames.includeTranscript"] });
    const privateProject = dialog.getByRole("switch", { name: copy["workPreview.private"] });
    const exportSummary = dialog.getByRole("button", {
      name: copy["languagesPreview.export"],
      exact: true,
    });

    await transcript.click();
    await expect.poll(() => transcript.getAttribute("aria-checked")).toBe("true");
    await redact.click();
    await expect.poll(() => exportSummary.isEnabled()).toBe(true);

    await privateProject.click();
    await dialog.getByText(copy["runFrames.privateExportBody"], { exact: true }).waitFor();
    await expect.poll(() => exportSummary.isEnabled()).toBe(false);
    await expect.poll(() => transcript.isEnabled()).toBe(false);
    await expect.poll(() => transcript.getAttribute("aria-checked")).toBe("false");

    await redact.click();
    await expect.poll(() => exportSummary.isEnabled()).toBe(true);
    await dialog.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await openExport.click();
    await expect.poll(() => privateProject.getAttribute("aria-checked")).toBe("true");

    await privateProject.click();
    await expect.poll(() => transcript.isEnabled()).toBe(true);
    await expect.poll(() => transcript.getAttribute("aria-checked")).toBe("false");

    await privateProject.click();
    expect(await redact.getAttribute("aria-checked")).toBe("true");
    const summary = await saveTextTo("test-private-run-summary.txt", () => exportSummary.click());
    await run.getByText(copy["runFrames.saved"], { exact: true }).waitFor();
    expect(summary).toContain("AJR-147");
    expect(summary).not.toContain("refund_full_spec");
    expect(summary).not.toContain("$ pnpm test");
  });

  it("includes operator input only in the selected run's unredacted transcript export", async ({
    onTestFinished,
  }) => {
    onTestFinished(dismissRunSummaryDialog);
    const copy = catalogs.en;
    await openDesktopPage("#/agents/run");
    const run = page.locator(".dw-run-preview");
    await run.getByRole("tab", { name: copy["prefs.nav.terminal"], exact: true }).click();
    const takeover = copy["workPreview.takeover"];
    await run.getByRole("button", { name: takeover, exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: copy["runScenes.takeoverTitle"] });
    await confirmation.getByRole("button", { name: takeover, exact: true }).click();
    const command = "git status --short";
    await run.getByRole("textbox", { name: copy["terminalPreview.input"] }).fill(command);
    await run.getByRole("button", { name: copy["terminalPreview.append"], exact: true }).click();
    const displayedCommand = run.getByText(`$ ${command}`);
    await displayedCommand.waitFor();

    const openExport = run.getByRole("button", {
      name: copy["languagesPreview.export"],
      exact: true,
    });
    const dialog = page.getByRole("dialog", { name: copy["workPreview.exportTitle"] });
    const save = dialog.getByRole("button", { name: copy["languagesPreview.export"], exact: true });
    await openExport.click();
    const privateProject = dialog.getByRole("switch", { name: copy["workPreview.private"] });
    if ((await privateProject.getAttribute("aria-checked")) === "true")
      await privateProject.click();
    await dialog.getByRole("switch", { name: copy["runFrames.includeTranscript"] }).click();
    const redact = dialog.getByRole("switch", { name: copy["runFrames.redact"] });
    await redact.click();
    const summary = await saveTextTo("test-operator-run-summary.txt", () => save.click());
    expect(summary).toContain("AJR-147");
    expect(summary).toContain("refund_full_spec");
    expect(summary).toContain(`$ ${command}`);

    await openExport.click();
    await redact.click();
    const redacted = await saveTextTo("test-redacted-run-summary.txt", () => save.click());
    expect(redacted).toContain("refund_full_spec");
    expect(redacted).not.toContain(command);

    await run.getByLabel(copy["languagesPreview.scenario"]).selectOption("handoff");
    await run.getByRole("tab", { name: copy["prefs.nav.terminal"], exact: true }).click();
    expect(await displayedCommand.count()).toBe(0);
  });

  it("keeps sample terminal transcripts separate and gates input on the selected session", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/terminal");
    const surface = page.locator(".dw-terminal-preview-page");
    const layout = surface.locator(".dw-terminal-preview-layout");
    const workspace = surface.locator(".dw-side-workspace");
    const terminal = workspace.locator(".dw-terminal");
    const input = workspace.getByRole("textbox", { name: copy["terminalPreview.input"] });
    const append = workspace.getByRole("button", { name: copy["terminalPreview.append"] });
    const projectTab = workspace.getByRole("tab", { name: "ajrly", exact: true });
    const runTab = workspace.getByRole("tab", {
      name: copy["terminalScenes.runTab"].replace("{task}", "AJR-147"),
      exact: true,
    });
    const takeover = copy["workPreview.takeover"];

    await input.fill("project note");
    await append.click();
    await terminal.getByText("$ project note", { exact: false }).waitFor();
    await runTab.click();
    await input.waitFor({ state: "hidden" });
    await expect.poll(() => terminal.getAttribute("data-state")).toBe("read-only");
    expect(await terminal.innerText()).not.toContain("project note");
    const dialog = page.getByRole("dialog", { name: copy["runScenes.takeoverTitle"] });
    await workspace.getByRole("button", { name: takeover, exact: true }).click();
    await dialog.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    expect(await input.isVisible()).toBe(false);

    await workspace.getByRole("button", { name: takeover, exact: true }).click();
    await dialog.getByRole("button", { name: takeover, exact: true }).click();
    await input.fill("run note");
    await append.click();
    await terminal.getByText("$ run note", { exact: false }).waitFor();
    await workspace.getByRole("button", { name: copy["runScenes.handBack"], exact: true }).click();
    await input.waitFor({ state: "hidden" });
    await expect.poll(() => terminal.getAttribute("data-state")).toBe("read-only");

    await projectTab.click();
    await workspace.getByRole("button", { name: copy["terminalFrames.switchDock"] }).click();
    await expect.poll(() => layout.getAttribute("data-dock")).toBe("side");
    await terminal.getByText("$ project note", { exact: false }).waitFor();
    expect(await terminal.innerText()).not.toContain("run note");

    const scenario = surface
      .locator(":scope > .dw-review-heading")
      .getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("refused");
    await terminal.waitFor({ state: "hidden" });
    await workspace
      .getByRole("button", { name: copy["terminalScenes.askApproval"], exact: true })
      .click();
    await workspace
      .getByRole("button", { name: copy["terminalScenes.requested"], exact: true })
      .waitFor();
    expect(await input.isVisible()).toBe(false);

    await scenario.selectOption("ended");
    await terminal.getByText("$ exit 1", { exact: false }).waitFor();
    expect(await terminal.getAttribute("data-state")).toBe("read-only");
    await workspace
      .getByRole("button", { name: copy["terminalScenes.startAgain"], exact: true })
      .click();
    await terminal.getByText(copy["terminalScenes.starting"], { exact: true }).waitFor();
    await workspace
      .getByRole("button", { name: copy["terminalScenes.openExample"], exact: true })
      .click();
    await expect.poll(() => terminal.getAttribute("data-state")).toBe("live");
  });

  it("keeps Assistant composer selections when moving between docked and expanded layouts", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/assistant");
    const surface = page.locator(".dw-assistant-preview");
    const scenario = surface
      .locator(".dw-assistant-preview-scenes")
      .getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("connections");
    const connections = surface.getByRole("group", { name: copy["assistantFrames.connections"] });
    const github = connections.getByRole("button", { name: /^GitHub/u });
    await expect.poll(() => github.getAttribute("aria-pressed")).toBe("true");
    await github.click();
    await expect.poll(() => github.getAttribute("aria-pressed")).toBe("false");
    expect(await connections.getByRole("button", { name: /^Figma/u }).isEnabled()).toBe(false);

    const modes = surface.getByRole("group", {
      name: copy["assistantScenes.persona"],
      exact: true,
    });
    const quick = modes.getByRole("button", { name: copy["assistantScenes.quick"], exact: true });
    const deep = modes.getByRole("button", {
      name: copy["assistantPreview.choice.deep"],
      exact: true,
    });
    await expect.poll(() => quick.getAttribute("aria-pressed")).toBe("true");
    await deep.focus();
    await deep.press("Space");
    await expect.poll(() => deep.getAttribute("aria-pressed")).toBe("true");
    expect(await quick.getAttribute("aria-pressed")).toBe("false");

    await surface.getByRole("button", { name: copy["signIn.thisMac"], exact: true }).click();
    const machines = surface.getByRole("group", { name: copy["assistantPreview.control.machine"] });
    const managed = machines.getByRole("button", { name: /Managed environment/u });
    expect(await managed.isEnabled()).toBe(false);
    await machines.getByRole("button", { name: /^Mac mini/u }).click();
    const otherMac = surface.getByRole("button", { name: "Mac mini", exact: true });
    await otherMac.waitFor();

    await surface
      .getByRole("button", { name: copy["assistantPreview.choice.automatic"], exact: true })
      .click();
    const models = surface.getByRole("group", { name: copy["assistantPreview.control.model"] });
    expect(await models.getByRole("button", { name: /^Codex/u }).isEnabled()).toBe(false);
    await models.getByRole("button", { name: /^Sonnet/u }).click();
    const sonnet = surface.getByRole("button", { name: "Sonnet", exact: true });
    await sonnet.waitFor();

    await surface
      .getByRole("button", { name: copy["terminalPreview.expand"], exact: true })
      .click();
    await surface.locator(".dw-assistant-full").waitFor();
    await sonnet.waitFor();
    await otherMac.waitFor();
    await surface.getByRole("button", { name: copy["terminalPreview.dock"], exact: true }).click();
    await surface.locator(".dw-assistant-preview-panel").waitFor();
    await sonnet.waitFor();
    await otherMac.waitFor();

    await scenario.selectOption("voiceUnavailable");
    await surface.getByText(copy["assistantFrames.voiceUnavailable"], { exact: true }).waitFor();
    const microphone = surface.getByRole("button", { name: copy["assistantPreview.voice"] });
    expect(await microphone.isEnabled()).toBe(false);
    expect(await surface.getByRole("textbox", { name: copy["assistant.title"] }).isEnabled()).toBe(
      true,
    );
  });

  it("keeps Assistant attachments unique and cancels a pending command before a reply", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    await openDesktopPage("#/assistant");
    const surface = page.locator(".dw-assistant-preview");
    const scenario = surface
      .locator(".dw-assistant-preview-scenes")
      .getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("connections");
    await scenario.selectOption("answer");
    const attach = surface.getByRole("button", {
      name: copy["assistantPreview.attach"],
      exact: true,
    });
    const picker = surface.getByRole("group", {
      name: copy["assistantPreview.attach"],
      exact: true,
    });
    const chooseTask = picker.getByRole("button", {
      name: copy["assistantScenes.attachTask"],
      exact: true,
    });
    await attach.click();
    await chooseTask.click();
    const attachment = surface.locator(".dw-assistant-attachment");
    await attachment.waitFor();
    await attach.click();
    await chooseTask.click();
    expect(await attachment.count()).toBe(1);
    await attachment
      .getByRole("button", { name: copy["assistantScenes.removeAttachment"], exact: true })
      .click();
    await attachment.waitFor({ state: "hidden" });

    const input = surface.getByRole("textbox", { name: copy["assistant.title"], exact: true });
    await input.fill("/");
    const commands = surface.getByRole("group", {
      name: copy["assistantFrames.commands"],
      exact: true,
    });
    const command = copy["assistantFrames.command.review"];
    await commands.getByRole("button", { name: command, exact: true }).click();
    expect(await input.inputValue()).toBe(command);
    await surface.getByRole("button", { name: copy["assistant.send"], exact: true }).click();

    const transcript = surface.locator(".dw-assistant-transcript");
    await transcript.getByText(command, { exact: true }).waitFor();
    const show = transcript.getByRole("button", {
      name: copy["assistantPreview.showReply"],
      exact: true,
    });
    await show.waitFor();
    await surface.getByRole("button", { name: copy["assistantPreview.stop"], exact: true }).click();
    await show.waitFor({ state: "hidden" });
    await transcript.getByText(command, { exact: true }).waitFor({ state: "hidden" });
    expect(
      await transcript.getByText(copy["assistantScenes.pauseTitle"], { exact: true }).count(),
    ).toBe(0);
    expect(await input.isEnabled()).toBe(true);
  });

  it("keeps the Assistant scope until a local folder is successfully selected", async () => {
    if (app === undefined) throw new Error("The desktop app has not started");
    const copy = catalogs.en;
    const surface = page.locator(".dw-assistant-preview");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/assistant");
    await surface
      .locator(".dw-assistant-preview-scenes")
      .getByLabel(copy["languagesPreview.scenario"])
      .selectOption("connections");
    const project = surface.getByRole("button", { name: /^Work · .*Ajrly/u });
    const scopes = surface.getByRole("group", { name: copy["assistantPreview.control.scope"] });
    const local = scopes.getByRole("button", { name: copy["assistantScenes.scope.folder"] });
    const picker = await app.evaluateHandle(({ dialog }, directory) => {
      const original = Reflect.getOwnPropertyDescriptor(dialog, "showOpenDialog");
      let calls = 0;
      dialog.showOpenDialog = () => {
        calls += 1;
        if (calls === 1) return Promise.resolve({ canceled: true, filePaths: [] });
        if (calls === 2) return Promise.reject(new Error("The test picker could not open"));
        return Promise.resolve({ canceled: false, filePaths: [directory] });
      };
      return {
        calls: () => calls,
        restore: () => {
          if (original === undefined) Reflect.deleteProperty(dialog, "showOpenDialog");
          else Reflect.defineProperty(dialog, "showOpenDialog", original);
        },
      };
    }, dataDir);
    try {
      await project.click();
      await local.click();
      await expect.poll(() => picker.evaluate(({ calls }) => calls())).toBe(1);
      await project.waitFor();

      await project.click();
      await local.click();
      await page.getByText(copy["wizard.code.pickerError"], { exact: true }).waitFor();
      await project.waitFor();

      await project.click();
      await local.click();
      const folder = surface.getByRole("button", { name: dataDir, exact: true });
      await folder.waitFor();
      await folder.click();
      await expect.poll(() => local.getAttribute("aria-pressed")).toBe("true");
      await scopes.getByRole("button", { name: /^Work Every project$/u }).click();
      await surface
        .getByRole("button", { name: copy["assistantScenes.scope.work"], exact: true })
        .waitFor();
      expect(await folder.count()).toBe(0);
    } finally {
      await picker.evaluate(({ restore }) => {
        restore();
      });
      await picker.dispose();
    }
  });

  it("requires handoff confirmation and resets the conversation to its initial layout", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/assistant/handoff");
    const surface = page.locator(".dw-desktop-workflow");
    const dock = surface.locator(".dw-assistant-example-dock");
    const ask = surface.getByRole("button", { name: copy["assistant.ask"], exact: true });
    await ask.click();
    await dock.getByRole("button", { name: copy["terminalPreview.expand"], exact: true }).click();
    await dock
      .getByRole("button", { name: copy["assistantHandoff.blockedQuestion"], exact: true })
      .click();
    await dock.getByRole("button", { name: "7f3c", exact: true }).waitFor();
    const offer = dock.getByRole("button", { name: copy["assistantHandoff.give"], exact: true });
    await offer.click();
    const confirm = dock.getByRole("button", {
      name: copy["assistantHandoff.confirm"],
      exact: true,
    });
    const composer = dock.getByRole("textbox", { name: copy["assistant.title"], exact: true });
    expect(await composer.isEnabled()).toBe(false);
    await dock.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await expect.poll(() => confirm.count()).toBe(0);
    expect(await composer.isEnabled()).toBe(true);
    expect(await dock.getByRole("button", { name: "8a21", exact: true }).count()).toBe(0);

    await offer.click();
    await confirm.click();
    await dock.getByRole("button", { name: "8a21", exact: true }).waitFor();
    expect(await dock.locator(".dw-answered-by").allTextContents()).toEqual([
      copy["assistantHandoff.claude"],
      copy["assistantHandoff.claude"],
    ]);
    await dock
      .getByRole("button", { name: copy["assistantHandoff.progressQuestion"], exact: true })
      .click();
    await dock.getByText(copy["assistantHandoff.progress"]).waitFor();
    expect(await dock.locator(".dw-answered-by").last().innerText()).toContain(
      copy["assistantHandoff.codex"],
    );

    await dock.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await dock.waitFor({ state: "hidden" });
    await surface.getByRole("button", { name: copy["designPreview.reset"], exact: true }).click();
    await ask.click();
    await dock.getByText(copy["assistant.greeting"], { exact: true }).waitFor();
    expect(await dock.getAttribute("data-expanded")).toBeNull();
    expect(await dock.getByText(copy["assistantHandoff.progress"]).count()).toBe(0);
  });

  it("links a fallback reply to its sources and opens the selected project draft", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/assistant");
    const surface = page.locator(".dw-assistant-preview");
    const scenario = surface
      .locator(".dw-assistant-preview-scenes")
      .getByLabel(copy["languagesPreview.scenario"]);
    const transcript = surface.locator(".dw-assistant-transcript");
    await scenario.selectOption("fallback");
    await transcript.getByText(copy["assistantFrames.switched"], { exact: true }).waitFor();
    await transcript.getByText(copy["assistantScenes.fallbackReply"], { exact: true }).waitFor();
    expect(await transcript.locator(".dw-answered-by").innerText()).toBe("Codex");
    const task = transcript.getByRole("button", { name: "AJR-142", exact: true });
    await task.waitFor();

    await scenario.selectOption("project");
    expect(await task.count()).toBe(0);
    expect(
      await transcript.getByText(copy["assistantFrames.switched"], { exact: true }).count(),
    ).toBe(0);
    await transcript
      .getByRole("button", { name: copy["assistantFrames.openDraft"], exact: true })
      .click();
    await page.waitForURL((url) => url.hash === "#/projects/create");
    const wizard = page.getByRole("dialog", { name: copy["wizard.title"], exact: true });
    await wizard.waitFor();
    await openDesktopPage("#/home");
    await wizard.waitFor({ state: "hidden" });
  });

  it("keeps incomplete and dependent tasks from starting when reviewing a plan", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/plan/new");
    const surface = page.locator(".dw-desktop-workflow");
    const description = surface.getByRole("textbox", { name: copy["planFeature.feature"] });
    const planThis = surface.getByRole("button", { name: copy["planFeature.submit"], exact: true });
    await description.fill("   ");
    await expect.poll(() => planThis.isEnabled()).toBe(false);
    const request = "Record which invoices have been reconciled.";
    await description.fill(`  ${request}  `);
    await planThis.click();
    await surface.getByText(request, { exact: true }).waitFor();
    const accept = surface.getByRole("button", { name: copy["planPreview.accept"], exact: true });
    expect(await accept.isEnabled()).toBe(false);
    await surface.getByRole("button", { name: copy["planPreview.showDraft"], exact: true }).click();

    const firstTask = surface
      .locator(".dw-plan-task")
      .filter({ has: page.getByText("P-1", { exact: true }) });
    await firstTask.getByRole("button", { name: /Payments data model/u }).click();
    const taskTitle = firstTask.getByRole("textbox", { name: copy["planPreview.taskTitle"] });
    await taskTitle.fill("");
    await expect.poll(() => accept.isEnabled()).toBe(false);
    await taskTitle.fill(copy["planPreview.task1"]);
    await firstTask.getByRole("textbox", { name: copy["planPreview.criteria"] }).fill(" ");
    await accept.click();
    await firstTask.getByText(copy["planPreview.backlog"], { exact: true }).waitFor();

    await surface
      .getByRole("button", { name: copy["home.allClear.openBoard"], exact: true })
      .click();
    await surface.getByRole("button", { name: copy["planFrames.dispatch"], exact: true }).click();
    const started = copy["planFrames.runStarted"].replace("{count}", "1");
    await surface.getByText(started, { exact: true }).waitFor();
    const column = (name: string) =>
      surface.locator(".dw-preview-column").filter({ has: page.getByText(name, { exact: true }) });
    const working = column(copy["workPreview.column.working"]);
    const ready = column(copy["workPreview.column.ready"]);
    await working.getByText(copy["planPreview.task2"], { exact: true }).waitFor();
    await ready.getByText(copy["planPreview.task3"], { exact: true }).waitFor();
    expect(await working.getByText(copy["planPreview.task1"], { exact: true }).count()).toBe(0);
  });

  it("keeps a refused run controllable in Agents and shows it in Recent after it stops", async () => {
    const copy = catalogs.en;
    const title = "Run controlled from Agents";
    const id = await startFixtureRun(title, "work on the agents task");
    controlledRuns.add(id);

    await openDesktopPage("#/agents");
    const view = page.locator(".dw-agents-page");
    const filter = (label: string) => view.locator("header").getByText(label, { exact: true });
    const row = view.locator(".dw-run-row").filter({ hasText: title });
    const pause = row.getByRole("button", { name: copy["run.action.pause"], exact: true });
    await filter(copy["agents.filter.active"]).click();
    await pause.waitFor();
    // Pause is available during startup, before the runner's first event reaches the node.
    await expect
      .poll(async () => Run.parse(await apiJson(`/v1/runs/${id}`)).state, { timeout: 30_000 })
      .toBe("running");

    refusedPauses.add(id);
    await pause.click();
    const failed = view
      .getByRole("alert")
      .getByText(copy["run.action.pauseFailed"], { exact: true });
    await failed.waitFor({ timeout: 6_000 });
    expect(Run.parse(await apiJson(`/v1/runs/${id}`)).state).toBe("running");

    await pause.click();
    await waitForCheckpoint(id);
    await failed.waitFor({ state: "hidden" });
    await filter(copy["inbox.filter.all"]).click();
    await row.getByRole("button", { name: new RegExp(title) }).click();
    await page.waitForURL((url) => url.hash === `#/runs/${id}`);
    await page.getByRole("button", { name: copy["run.action.stop"], exact: true }).click();
    await waitForCancelled(id);

    await openDesktopPage("#/agents");
    await filter(copy["agents.filter.active"]).click();
    await row.waitFor({ state: "hidden" });
    await filter(copy["agents.filter.recent"]).click();
    await row.waitFor();
    expect(
      await row.getByRole("button", { name: copy["run.action.pause"], exact: true }).count(),
    ).toBe(0);
  });

  it("reports a rejected pause on the live Board and moves the run after retry", async () => {
    const copy = catalogs.en;
    const title = "Run controlled from Board";
    const id = await startFixtureRun(title, "work on the board task");
    controlledRuns.add(id);
    await openDesktopPage("#/board");
    const board = page.locator(".dw-board-page");
    const column = (name: string) =>
      board.locator("section.dw-board-column").filter({
        has: page.getByRole("heading", { name, exact: true }),
      });
    const active = column(copy["board.col.inProgress"]);
    await active.getByRole("button", { name: title, exact: true }).press("Enter");
    const sheet = page.locator("dialog.dw-side-sheet-overlay[open]");
    await sheet.getByText("Working on task", { exact: true }).waitFor();
    const pause = sheet.getByRole("button", { name: copy["run.action.pause"], exact: true });
    refusedPauses.add(id);
    await pause.click();
    await sheet.getByRole("alert").getByText(copy["common.error"], { exact: true }).waitFor({
      timeout: 15_000,
    });
    expect(Run.parse(await apiJson(`/v1/runs/${id}`)).state).toBe("running");

    await pause.click();
    await waitForCheckpoint(id);
    await sheet.getByRole("button", { name: copy["run.action.resume"], exact: true }).waitFor();
    await expect.poll(() => sheet.getByRole("alert").count()).toBe(0);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
    await column(copy["board.col.needsYou"])
      .getByRole("button", { name: title, exact: true })
      .waitFor();
    await board.getByRole("tab", { name: copy["board.view.list"], exact: true }).click();
    await board.locator(".dw-board-list").getByRole("button", { name: title, exact: true }).click();
    await sheet.getByRole("button", { name: copy["run.action.stop"], exact: true }).click();
    await waitForCancelled(id);
    await page.keyboard.press("Escape");
  });

  it("opens a completed run from Home, Overview, and the Inbox update", async () => {
    const copy = catalogs.en;
    const title = "Run delivered by the enrolled machine";
    const id = await startFixtureRun(title, "complete the task");
    await expect
      .poll(async () => Run.parse(await apiJson(`/v1/runs/${id}`)).state, {
        timeout: 30_000,
      })
      .toBe("succeeded");
    await openDesktopPage("#/home");
    const homeDigest = page.getByRole("region", {
      name: copy["home.sinceYouLastLooked"],
      exact: true,
    });
    await homeDigest.getByRole("button", { name: new RegExp(title) }).press("Enter");
    await page.waitForURL((url) => url.hash === `#/runs/${id}`);

    await openOverview();
    const overviewDigest = page.locator(".dw-overview__section").filter({
      has: page.getByRole("heading", { name: copy["home.sinceYouLastLooked"], exact: true }),
    });
    await overviewDigest.getByRole("button", { name: new RegExp(title) }).click();
    await page.waitForURL((url) => url.hash === `#/runs/${id}`);
    await openOverview();
    await overviewDigest.getByRole("button", { name: copy["nav.usage"], exact: true }).click();
    await page.waitForURL((url) => url.hash === "#/usage");

    await page
      .locator("header.dw-app__toolbar")
      .getByRole("button", { name: copy["inbox.title"], exact: true })
      .click();
    const panel = page.locator(".dw-side-panel");
    await panel.getByRole("tab", { name: new RegExp(copy["inbox.filter.updates"]) }).click();
    const update = panel.locator(".dw-notification-item").filter({ hasText: title });
    await expect.poll(() => update.getAttribute("data-read")).toBe("true");
    await update.getByRole("button", { name: copy["common.open"], exact: true }).click();
    await page.waitForURL((url) => url.hash === `#/runs/${id}`);
    await panel.waitFor({ state: "hidden" });
  });

  it("finds, sorts, and opens work items, then adds a valid board draft", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/work-items");
    const surface = page.locator(".dw-desktop-workflow");
    await surface.getByRole("tab", { name: copy["workPreview.list"], exact: true }).click();

    const table = surface.getByRole("table", { name: copy["workPreview.tasks"] });
    const search = surface.getByLabel(copy["workPreview.search"]);
    await search.fill("AJR-142");
    const row = table.getByRole("row").filter({ hasText: "AJR-142" });
    await row.waitFor();
    await expect.poll(() => table.locator("tbody tr").count()).toBe(1);
    await search.fill("");
    await expect.poll(() => table.locator("tbody tr").count()).toBeGreaterThan(1);

    const updated = table.getByRole("columnheader", { name: copy["boardFrames.updated"] });
    await expect.poll(() => updated.getAttribute("aria-sort")).toBe("descending");
    await updated.getByRole("button").click();
    await expect.poll(() => updated.getAttribute("aria-sort")).toBe("ascending");

    await row.getByRole("button", { name: copy["workPreview.cancel"], exact: true }).click();
    const detail = page.locator(".dw-task-sheet");
    await detail.getByRole("heading", { name: copy["workPreview.cancel"], exact: true }).waitFor();
    await detail.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await detail.waitFor({ state: "hidden" });

    await surface.getByRole("button", { name: copy["workPreview.add"], exact: true }).click();
    const dialog = page.getByRole("dialog", { name: copy["workPreview.add"], exact: true });
    const add = dialog.getByRole("button", { name: copy["workPreview.add"], exact: true });
    await dialog.getByLabel(copy["planPreview.taskTitle"]).fill(" ");
    await expect.poll(() => add.isEnabled()).toBe(false);
    await dialog.getByLabel(copy["planPreview.taskTitle"]).fill("Review deployment evidence");
    await add.click();
    await dialog.waitFor({ state: "hidden" });
    await table.getByRole("button", { name: "Review deployment evidence", exact: true }).waitFor();
    await surface.getByRole("tab", { name: copy["nav.board"], exact: true }).click();
    await table.waitFor({ state: "hidden" });
    await surface.getByText("Review deployment evidence", { exact: true }).waitFor();
  });

  it("combines work-item filters and restores the list after clearing a no-match search", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/work-items");
    const surface = page.locator(".dw-desktop-workflow");
    await surface.getByRole("tab", { name: copy["workPreview.list"], exact: true }).click();
    const table = surface.getByRole("table", { name: copy["workPreview.tasks"] });
    const refund = table.getByRole("row").filter({ hasText: "AJR-147" });
    const checkout = table.getByRole("row").filter({ hasText: "AJR-144" });
    const labels = surface.getByLabel(copy["boardFrames.label"], { exact: true });
    const agents = surface.getByLabel(copy["taskFrames.agent"], { exact: true });
    const priorities = surface.getByLabel(copy["planPreview.priority"], { exact: true });
    const search = surface.getByLabel(copy["workPreview.search"], { exact: true });
    await labels.selectOption("payments");
    await priorities.selectOption("high");
    await refund.waitFor();
    await checkout.waitFor();
    await expect.poll(() => table.locator("tbody tr").count()).toBe(2);
    await agents.selectOption("qa");
    await refund.waitFor({ state: "hidden" });
    await checkout.waitFor();
    await search.fill("AJR-147");
    await checkout.waitFor({ state: "hidden" });
    await surface.getByText(copy["workPreview.noMatches"], { exact: true }).waitFor();
    await surface.getByRole("button", { name: copy["libraryFrames.clear"] }).click();
    await refund.waitFor();
    await checkout.waitFor();
    expect(
      await Promise.all([labels, agents, priorities, search].map((field) => field.inputValue())),
    ).toEqual(["", "", "", ""]);
  });

  it("keeps the selected work items when they are hidden by a filter or the Board view", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/work-items");
    const surface = page.locator(".dw-desktop-workflow");
    const listTab = surface.getByRole("tab", { name: copy["workPreview.list"], exact: true });
    await listTab.click();
    const table = surface.getByRole("table", { name: copy["workPreview.tasks"] });
    const select = (key: string) =>
      table.getByRole("row").filter({ hasText: key }).getByRole("checkbox");
    const refund = select("AJR-147");
    const receipt = select("AJR-151");
    const search = surface.getByLabel(copy["workPreview.search"], { exact: true });
    await refund.press("Space");
    await receipt.press("Space");
    await search.fill("AJR-151");
    await refund.waitFor({ state: "hidden" });
    expect(await receipt.isChecked()).toBe(true);
    await search.clear();
    expect(await refund.isChecked()).toBe(true);
    await surface.getByRole("tab", { name: copy["nav.board"], exact: true }).click();
    await table.waitFor({ state: "hidden" });
    await listTab.click();
    expect(await refund.isChecked()).toBe(true);
    expect(await receipt.isChecked()).toBe(true);
    await receipt.press("Space");
    expect(await refund.isChecked()).toBe(true);
    expect(await receipt.isChecked()).toBe(false);
    await refund.press("Space");
  });

  it("keeps incomplete cards out of Ready and In progress through the move control", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/work-items");
    const surface = page.locator(".dw-desktop-workflow");
    await surface.getByRole("tab", { name: copy["nav.board"], exact: true }).click();
    const board = surface.locator(".dw-preview-board");
    const backlog = board.getByRole("button", {
      name: copy["workPreview.column.backlog"],
      exact: true,
    });
    if (await backlog.count()) await backlog.click();
    const incomplete = board.locator('[data-task="AJR-154"]');
    await incomplete
      .getByRole("button", { name: copy["boardFrames.payouts"], exact: true })
      .click();
    const detail = page.getByRole("complementary", { name: copy["boardFrames.payouts"] });
    const move = detail.getByRole("combobox", { name: copy["workPreview.move"] });
    await move.selectOption("ready");
    await expect.poll(() => move.inputValue()).toBe("backlog");
    await move.selectOption("working");
    await expect.poll(() => detail.isVisible()).toBe(true);
    expect(await move.inputValue()).toBe("backlog");
    await detail.getByRole("button", { name: copy["common.close"], exact: true }).click();

    const ready = board.locator('[data-task="AJR-151"]');
    await ready.getByRole("button", { name: copy["workPreview.receipt"], exact: true }).click();
    const readyDetail = page.getByRole("complementary", { name: copy["workPreview.receipt"] });
    await readyDetail
      .getByRole("combobox", { name: copy["workPreview.move"] })
      .selectOption("working");
    await readyDetail.waitFor({ state: "hidden" });
    const working = board.locator(".dw-preview-column").filter({
      hasText: copy["workPreview.column.working"],
    });
    await working.locator('[data-task="AJR-151"]').waitFor();
    expect(await working.locator('[data-task="AJR-154"]').count()).toBe(0);
  });

  it("loads Board lanes, blocks invalid drops and prevents moving cards while paused", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    await page.locator(".dw-preview-board").waitFor({ state: "hidden" });
    await openDesktopPage("#/board/work-items");
    const surface = page.locator(".dw-desktop-workflow");
    await surface.getByRole("tab", { name: copy["nav.board"], exact: true }).click();
    const board = surface.locator(".dw-preview-board");
    const scenario = surface.getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("loading");
    await expect.poll(() => board.getAttribute("aria-busy")).toBe("true");
    await scenario.selectOption("empty");
    await surface.getByText(copy["projectFrames.firstFeature"], { exact: true }).waitFor();
    expect(await board.locator("[data-task]").count()).toBe(0);
    await scenario.selectOption("normal");

    const working = board.locator(".dw-preview-column").filter({
      hasText: copy["workPreview.column.working"],
    });
    const review = board.locator(".dw-preview-column").filter({
      has: page
        .locator(".dw-col-header__title")
        .and(page.getByText(copy["workPreview.column.review"], { exact: true })),
    });
    const active = working.locator('[data-task="AJR-147"]');
    const ready = board.locator('[data-task="AJR-151"]');
    await active.dragTo(review);
    await expect.poll(() => working.locator('[data-task="AJR-147"]').count()).toBe(1);
    expect(await review.locator('[data-task="AJR-147"]').count()).toBe(0);
    await scenario.selectOption("paused");
    await active.getByText(copy["homeFrames.pausedStep"], { exact: true }).waitFor();
    expect(await ready.getAttribute("draggable")).toBe("false");
    await ready.getByRole("button", { name: copy["workPreview.receipt"], exact: true }).click();
    const details = page.getByRole("complementary", { name: copy["workPreview.receipt"] });
    const move = details.getByRole("combobox", { name: copy["workPreview.move"] });
    expect(await move.isEnabled()).toBe(false);
    await details.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await scenario.selectOption("normal");
    await ready.dragTo(working);
    await working.locator('[data-task="AJR-151"]').waitFor();
  });

  it("reopens a completed task without retaining a pause from the previous run", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/task");
    const detail = page.locator(".dw-task-sheet");
    const more = detail.getByRole("button", { name: copy["taskFrames.more"], exact: true });
    const scenario = detail.getByLabel(copy["languagesPreview.scenario"]);
    await scenario.selectOption("running");
    await more.click();
    await detail.getByRole("button", { name: copy["taskFrames.menu.pause"], exact: true }).click();
    const resume = detail.getByRole("button", { name: copy["run.action.resume"], exact: true });
    await resume.waitFor();
    await detail.getByText(copy["workPreview.run.paused"], { exact: true }).waitFor();

    await scenario.selectOption("done");
    await detail
      .getByText(copy["taskFrames.phase.done"], { exact: true })
      .and(detail.locator(".dw-tag"))
      .waitFor();
    expect(await detail.getByText(copy["workPreview.run.paused"], { exact: true }).count()).toBe(0);
    await detail
      .getByRole("button", { name: copy["lifecycle.discussion.reopen"], exact: true })
      .click();
    await detail.getByRole("button", { name: copy["taskFrames.liveRun"], exact: true }).waitFor();
    expect(await resume.count()).toBe(0);
  });

  it("carries retry instructions and a required answer into the next task run", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/design/task");
    const task = page.locator(".dw-task-sheet");
    const scenario = task.getByRole("combobox", { name: copy["languagesPreview.scenario"] });
    await scenario.selectOption("failed");
    await task.getByText(copy["taskFrames.banner.failed"], { exact: true }).waitFor();
    const retryNote = "Check the refund calculation at the boundary.";
    await task
      .getByRole("textbox", { name: copy["taskFrames.retryNote"] })
      .fill(`  ${retryNote}  `);
    await task
      .getByRole("button", { name: copy["controlPlane.action.retry"], exact: true })
      .click();
    await task.getByText(copy["taskFrames.nextInstructions"], { exact: true }).waitFor();
    await task.getByText(retryNote, { exact: true }).waitFor();

    await task.getByRole("button", { name: copy["taskFrames.more"], exact: true }).click();
    const changeProvider = copy["taskFrames.menu.provider"];
    await task.getByRole("button", { name: changeProvider, exact: true }).click();
    const providerDialog = page.getByRole("dialog", { name: changeProvider, exact: true });
    await providerDialog
      .getByRole("combobox", { name: copy["workPreview.provider"] })
      .selectOption("Codex");
    await providerDialog.getByRole("button", { name: copy["common.save"], exact: true }).click();
    await providerDialog.waitFor({ state: "hidden" });
    await task
      .getByText(copy["taskFrames.bannerBody.running"].replace("{provider}", "Codex"), {
        exact: true,
      })
      .waitFor();

    await scenario.selectOption("question");
    const answer = task.getByRole("textbox", { name: copy["taskFrames.answer"] });
    const send = task.getByRole("button", { name: copy["taskFrames.sendAnswer"], exact: true });
    await answer.fill("   ");
    expect(await send.isEnabled()).toBe(false);
    const decision = "Use the time the booking was confirmed.";
    await answer.fill(decision);
    await send.click();
    await task.getByText(decision, { exact: true }).waitFor();
    expect(await task.getByText(retryNote, { exact: true }).count()).toBe(0);

    await scenario.selectOption("done");
    await task
      .getByText(copy["taskFrames.banner.done"].replace("{branch}", "main"), {
        exact: true,
      })
      .waitFor();
    expect(await task.getByText(decision, { exact: true }).count()).toBe(0);
  });

  it("completes only the active mention and prevents choosing people without access", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/board/discussion");
    const surface = page.locator(".dw-desktop-workflow");
    const reply = surface.getByLabel(copy["taskFrames.reply"], { exact: true });
    const mentions = surface.getByRole("group", { name: copy["lifecycle.discussion.mentions"] });
    await reply.fill("Earlier @builder; ask @om");
    const unavailable = mentions.getByRole("button", { name: new RegExp(copy["taskFrames.omar"]) });
    await expect.poll(() => unavailable.isEnabled()).toBe(false);
    await reply.fill("Earlier @builder; ask @sa");
    await mentions.getByRole("button", { name: copy["taskFrames.sara"], exact: true }).click();
    await expect
      .poll(() => reply.inputValue())
      .toBe(`Earlier @builder; ask @${copy["taskFrames.sara"]} `);
    await surface
      .getByRole("button", { name: copy["lifecycle.discussion.send"], exact: true })
      .click();
    await surface
      .getByText(`Earlier @builder; ask @${copy["taskFrames.sara"]}`, { exact: true })
      .waitFor();
    await expect.poll(() => reply.inputValue()).toBe("");

    const message = `Earlier @builder; ask @${copy["taskFrames.sara"]}`;
    const posted = surface.getByText(message, { exact: true });
    await reply.fill(message);
    await surface
      .getByRole("button", { name: copy["lifecycle.discussion.send"], exact: true })
      .click();
    await expect.poll(() => posted.count()).toBe(2);
    const thread = surface
      .locator(".dw-review-card")
      .filter({ has: page.getByText(message, { exact: true }) });
    await thread
      .getByRole("button", { name: copy["lifecycle.discussion.resolve"], exact: true })
      .click();
    await thread
      .getByRole("button", { name: copy["lifecycle.discussion.reopen"], exact: true })
      .click();
    expect(await posted.count()).toBe(2);
  });

  it("keeps a manual language draft intact when an import contains invalid text", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/languages");
    const surface = page.locator(".dw-languages-preview");
    const add = surface.getByRole("button", { name: copy["languagesPreview.add"], exact: true });
    const availability = surface.getByRole("combobox", { name: copy["languagesPreview.scenario"] });

    await availability.selectOption("loading");
    await expect.poll(() => add.isEnabled()).toBe(false);
    await availability.selectOption("error");
    await surface.getByText(copy["languagesPreview.loadError"], { exact: true }).waitFor();
    await surface.getByRole("button", { name: copy["management.retry"], exact: true }).click();
    await add.click();
    const search = surface.getByRole("searchbox", {
      name: copy["languagesPreview.searchLanguages"],
    });
    const next = surface.getByRole("button", { name: copy["common.continue"], exact: true });
    await search.fill("does-not-match-any-language");
    await surface.getByText(copy["languageScenes.wizard.empty"], { exact: true }).waitFor();
    await expect.poll(() => next.isEnabled()).toBe(false);
    await search.fill("deutsch");
    await surface.getByRole("radio", { name: /Deutsch/u }).check();
    await next.click();
    await surface.getByRole("heading", { name: copy["languagesPreview.add.source"] }).waitFor();
    await next.click();
    await surface.getByText(copy["languagesPreview.manual"], { exact: true }).click();
    await expect
      .poll(() =>
        surface
          .getByRole("radio", { name: new RegExp(copy["languagesPreview.manual"]) })
          .isChecked(),
      )
      .toBe(true);
    await next.click();
    await surface
      .getByRole("heading", { level: 1, name: copy["languagesPreview.add.review"] })
      .waitFor();
    await surface.getByRole("button", { name: copy["languagesPreview.createPack"] }).click();

    const singular = surface.getByRole("textbox", { name: "one", exact: true });
    const plural = surface.getByRole("textbox", { name: "other", exact: true });
    await expect.poll(() => singular.inputValue()).toBe("# approval");
    await expect.poll(() => plural.inputValue()).toBe("# approvals");
    await plural.fill("# pending approvals");
    await surface.getByRole("button", { name: "2", exact: true }).click();
    await surface.getByText("2 pending approvals", { exact: true }).waitFor();
    await expect.poll(() => singular.inputValue()).toBe("# approval");

    await surface.getByRole("button", { name: copy["languagesPreview.load"], exact: true }).click();
    const source = surface.getByRole("textbox", { name: copy["languagesPreview.importJson"] });
    const check = surface.getByRole("button", { name: copy["languagesPreview.checkImport"] });
    const importDraft = surface.getByRole("button", { name: copy["languagesPreview.importDraft"] });
    const malformed = surface.getByText(copy["languagesPreview.importError"], { exact: true });

    await source.fill("{");
    await check.click();
    await malformed.waitFor();
    await expect.poll(() => importDraft.isEnabled()).toBe(false);

    const timeout = "Wartezeit für Freigaben";
    const timeoutKey = "settings.approvals.timeout.label";
    await source.fill(
      JSON.stringify({
        [timeoutKey]: timeout,
        "count.approval":
          "{count, plural, one {# Freigabe für {owner}} other {# Freigaben für {owner}}}",
      }),
    );
    await malformed.waitFor({ state: "hidden", timeout: 5_000 });
    await check.click();
    await surface
      .getByText(copy["textCheck.argumentUnknown"].replace("{argument}", "{owner}"), {
        exact: true,
      })
      .waitFor();
    await importDraft.click();

    await expect.poll(() => plural.inputValue()).toBe("# pending approvals");
    await surface.getByRole("button").filter({ hasText: timeoutKey }).click();
    await expect
      .poll(() =>
        surface.getByRole("textbox", { name: copy["languagesPreview.yourText"] }).inputValue(),
      )
      .toBe(timeout);
  });

  it("lets an owner find imported wording again after publishing it in the language preview", async () => {
    const copy = catalogs.en;
    const surface = page.locator(".dw-languages-preview");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/settings/languages");
    const english = surface.locator("li.dw-preview-row").filter({
      has: page.locator('bdi[lang="en"]'),
    });
    const edit = english.getByRole("button", { name: copy["languagesPreview.edit"], exact: true });
    await edit.click();
    await surface.getByRole("button", { name: copy["languagesPreview.load"], exact: true }).click();
    const wording = "Library for reviews";
    await surface
      .getByRole("textbox", { name: copy["languagesPreview.importJson"] })
      .fill(JSON.stringify({ "nav.library": wording }));
    await surface.getByRole("button", { name: copy["languagesPreview.checkImport"] }).click();
    await surface.getByRole("button", { name: copy["languagesPreview.importDraft"] }).click();
    await surface.getByRole("button", { name: copy["languagesPreview.page.review"] }).click();
    await surface.getByText(wording, { exact: true }).waitFor();
    await surface
      .getByRole("button", { name: copy["languagesPreview.publish"], exact: true })
      .click();

    await surface.getByRole("button", { name: copy["common.back"], exact: true }).click();
    await edit.click();
    await surface.getByRole("button", { name: copy["languageScenes.filter.custom"] }).click();
    await surface
      .getByRole("searchbox", { name: copy["languagesPreview.searchKeys"] })
      .fill(wording);
    await surface.getByRole("button", { name: "nav.library", exact: true }).click();
    expect(
      await surface.getByRole("textbox", { name: copy["languagesPreview.yourText"] }).inputValue(),
    ).toBe(wording);

    await surface.getByRole("button", { name: copy["common.back"], exact: true }).click();
    const exported = await saveTextTo("test-custom-english.json", () =>
      english.getByRole("button", { name: copy["languagesPreview.export"], exact: true }).click(),
    );
    expect(JSON.parse(exported)).toMatchObject({ "nav.library": wording });
  });

  it("recovers language loading and previews the Arabic plural form selected by the count", async () => {
    const copy = catalogs.en;
    const surface = page.locator(".dw-languages-preview");
    await openDesktopPage("#/home");
    await surface.waitFor({ state: "hidden" });
    await openDesktopPage("#/settings/languages");
    const scenario = surface.getByLabel(copy["languagesPreview.scenario"], { exact: true });
    const add = surface.getByRole("button", { name: copy["languagesPreview.add"], exact: true });
    await scenario.selectOption("loading");
    expect(await add.isEnabled()).toBe(false);
    await surface.getByText(copy["common.loading"], { exact: true }).first().waitFor();
    await scenario.selectOption("error");
    await surface.getByText(copy["languagesPreview.loadError"], { exact: true }).waitFor();
    await surface.getByRole("button", { name: copy["management.retry"], exact: true }).click();
    await expect.poll(() => add.isEnabled()).toBe(true);

    await scenario.selectOption("conflict");
    await surface.getByText(copy["languageScenes.conflictLead"], { exact: true }).waitFor();
    await surface.getByRole("button", { name: copy["languagesPreview.keep"], exact: true }).click();
    const few = surface.getByRole("textbox", { name: "few", exact: true });
    const other = surface.getByRole("textbox", { name: "other", exact: true });
    const previousOther = await other.inputValue();
    await few.fill("# طلبات تنتظر الموافقة");
    expect(await other.inputValue()).toBe(previousOther);
    const sample = surface.locator(".dw-language-fields p.dw-review-card");
    await surface.getByRole("button", { name: "3", exact: true }).click();
    await expect.poll(() => sample.textContent()).toMatch(/طلبات تنتظر الموافقة/u);
    await surface.getByRole("button", { name: "11", exact: true }).click();
    await expect.poll(() => sample.textContent()).not.toMatch(/طلبات تنتظر الموافقة/u);
    await surface
      .getByRole("button", { name: copy["languageScenes.filter.draft"], exact: true })
      .click();
    await surface
      .getByRole("table", { name: copy["languagesPreview.page.edit"] })
      .getByRole("button", { name: /count\.approval/u })
      .waitFor();
  });

  it("keeps notification routing by severity and only tests a connected channel", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/policies");
    const settings = page.locator(".dw-settings-page-preview");
    const nav = settings.getByRole("navigation", { name: copy["nav.settings"], exact: true });
    await nav.getByRole("button", { name: copy["prefs.nav.notifications"], exact: true }).click();
    const view = settings.locator(".dw-settings-page-preview__surface");
    const critical = view.getByRole("button", {
      name: `${copy["settingsPreview.severity.critical"]} · ${copy["settingsPreview.channel.email"]}`,
      exact: true,
    });
    const updates = view.getByRole("button", {
      name: `${copy["settingsPreview.severity.updates"]} · ${copy["settingsPreview.channel.email"]}`,
      exact: true,
    });
    expect(await critical.getAttribute("aria-pressed")).toBe("true");
    expect(await updates.getAttribute("aria-pressed")).toBe("false");
    await updates.click();
    await critical.click();
    expect(await updates.getAttribute("aria-pressed")).toBe("true");
    expect(await critical.getAttribute("aria-pressed")).toBe("false");
    const quietStart = view.getByLabel(copy["settingsPreview.field.quietFrom"], { exact: true });
    await quietStart.fill("21:15");
    await view
      .getByRole("switch", { name: copy["settingsPreview.field.quiet"], exact: true })
      .click();
    expect(await quietStart.inputValue()).toBe("21:15");

    await view.getByRole("button", { name: copy["prefs.nav.channels"], exact: true }).click();
    const webhook = view.locator(".dw-settings-row").filter({
      has: page.getByText(copy["settingsPreview.channel.webhook"], { exact: true }),
    });
    const connect = webhook.getByRole("button", {
      name: copy["settingsPreview.connect"],
      exact: true,
    });
    const sendTest = webhook.getByRole("button", {
      name: copy["settingsPreview.sendTest"],
      exact: true,
    });
    const address = view.getByRole("textbox", {
      name: copy["settingsPreview.channelLabel"],
      exact: true,
    });
    expect(await sendTest.count()).toBe(0);
    await connect.click();
    await address.waitFor();
    await view.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await address.waitFor({ state: "hidden" });
    await connect.click();
    await address.fill("https://example.test/notifications");
    await address.press("Enter");
    await sendTest.click();
    await view.getByText(copy["settingsPreview.testPreview"], { exact: true }).waitFor();
    await view.getByRole("button", { name: copy["prefs.nav.notifications"], exact: true }).click();
    expect(await updates.getAttribute("aria-pressed")).toBe("true");
    expect(await critical.getAttribute("aria-pressed")).toBe("false");
    expect(await quietStart.inputValue()).toBe("21:15");
  });

  it("keeps approval timeout and confirmation preferences separate from agent defaults", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/policies");
    const settings = page.locator(".dw-settings-page-preview");
    const nav = settings.getByRole("navigation", { name: copy["nav.settings"], exact: true });
    const approvals = nav.getByRole("button", { name: copy["prefs.nav.approvals"], exact: true });
    const agents = nav.getByRole("button", { name: copy["prefs.nav.agents"], exact: true });
    const view = settings.locator(".dw-settings-page-preview__surface");
    await approvals.click();
    const wait = view.getByRole("combobox", {
      name: copy["settingsPreview.field.wait"],
      exact: true,
    });
    const timeout = view.getByRole("combobox", {
      name: copy["settingsPreview.field.timeout"],
      exact: true,
    });
    const touch = view.getByRole("switch", {
      name: copy["settingsPreview.field.touch"],
      exact: true,
    });
    await wait.selectOption("minutes60");
    expect(await timeout.inputValue()).toBe("deny");
    await timeout.selectOption("leave");
    await touch.click();
    expect(await wait.inputValue()).toBe("minutes60");
    expect(await touch.getAttribute("aria-checked")).toBe("false");
    await view
      .getByRole("radio", { name: copy["settingsPreview.option.high"], exact: true })
      .press("Space");
    await agents.click();
    const builder = view.getByRole("combobox", {
      name: copy["settingsPreview.field.builder"],
      exact: true,
    });
    const reviewer = view.getByRole("combobox", {
      name: copy["settingsPreview.field.reviewer"],
      exact: true,
    });
    expect(await reviewer.inputValue()).toBe("claude");
    await builder.selectOption("claude");
    expect(await reviewer.inputValue()).toBe("claude");
    await approvals.click();
    expect(await wait.inputValue()).toBe("minutes60");
    expect(await timeout.inputValue()).toBe("leave");
    expect(await touch.getAttribute("aria-checked")).toBe("false");
    expect(
      await view
        .getByRole("radio", { name: copy["settingsPreview.option.high"], exact: true })
        .isChecked(),
    ).toBe(true);
  });

  it("validates protected paths and keeps only one copy of each path", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/policies");
    const settings = page.locator(".dw-settings-page-preview");
    await settings
      .getByRole("navigation", { name: copy["nav.settings"], exact: true })
      .getByRole("button", { name: copy["prefs.nav.agents"], exact: true })
      .click();
    const view = settings.locator(".dw-settings-page-preview__surface");
    const field = view.getByRole("textbox", { name: copy["settingsScenes.addPath"], exact: true });
    const add = view.getByRole("button", { name: copy["settingsScenes.add"], exact: true });
    const path = "docs/deploy/**";
    const entry = view.getByRole("button", { name: path, exact: true });
    await field.fill("   ");
    expect(await add.isEnabled()).toBe(false);
    await field.fill(`  ${path}  `);
    await add.click();
    await entry.waitFor();
    await field.fill(path);
    await field.press("Enter");
    expect(await entry.count()).toBe(1);
    await entry.click();
    await entry.waitFor({ state: "hidden" });
    expect(await view.getByRole("button", { name: "infra/**", exact: true }).count()).toBe(1);
  });

  it("keeps the project limit and work item types scoped to the selected project", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=projects");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const project = settings.getByRole("combobox", {
      name: copy["management.profile.project"],
      exact: true,
    });
    const limit = settings.getByRole("combobox", {
      name: copy["workspaceSettings.wip"],
      exact: true,
    });
    const types = settings.locator(".dw-settings-row").filter({
      has: page.getByText(copy["workspaceSettings.types"], { exact: true }),
    });
    const details = page.getByRole("dialog", {
      name: copy["workspaceSettings.types"],
      exact: true,
    });
    expect(await limit.inputValue()).toBe("3");
    await limit.selectOption("5");
    await types.getByRole("button", { name: copy["wizard.review.edit"], exact: true }).click();
    await details
      .getByRole("textbox", { name: copy["workspaceSettings.types"] })
      .fill("Fix, Review");
    await details.getByRole("button", { name: copy["common.done"], exact: true }).click();
    await types.getByText("Fix, Review", { exact: true }).waitFor();
    await project.selectOption("auv");
    await types.getByText(copy["workspaceSettings.defaultTypes"], { exact: true }).waitFor();
    expect(await limit.inputValue()).toBe("2");
    await settings
      .locator(".dw-settings-row")
      .filter({ has: page.getByText(copy["workspaceSettings.setupFiles"], { exact: true }) })
      .getByRole("button", { name: copy["workspaceSettings.manage"], exact: true })
      .click();
    const setupFiles = page.getByRole("dialog", {
      name: copy["workspaceSettings.setupFiles"],
      exact: true,
    });
    await setupFiles.getByText("AGENTS.md", { exact: true }).waitFor();
    await setupFiles.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await project.selectOption("ajr");
    await types.getByText("Fix, Review", { exact: true }).waitFor();
    expect(await limit.inputValue()).toBe("5");
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
  });

  it("rejects duplicate skill names and adds a trimmed name only after saving", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/policies");
    const settings = page.locator(".dw-settings-page-preview");
    await settings
      .getByRole("navigation", { name: copy["nav.settings"], exact: true })
      .getByRole("button", { name: copy["systemFrames.skills"], exact: true })
      .click();
    const editor = settings.locator(".dw-settings-page-preview__surface");
    const addLabel = copy["settingsScenes.addSkill"];
    const add = editor.getByRole("button", { name: addLabel, exact: true });
    const dialog = page.getByRole("dialog", { name: addLabel, exact: true });
    const field = dialog.getByRole("textbox", {
      name: copy["settingsScenes.skillName"],
      exact: true,
    });
    const save = dialog.getByRole("button", { name: copy["common.save"], exact: true });
    await add.click();
    await field.fill("  agent-handoff  ");
    expect(await save.isEnabled()).toBe(false);
    await field.fill("release-review");
    await dialog.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    expect(await editor.getByText("release-review", { exact: true }).count()).toBe(0);
    await add.click();
    expect(await field.inputValue()).toBe("");
    await field.fill("  release-review  ");
    await save.click();
    await editor.getByText("release-review", { exact: true }).waitFor();
    await add.click();
    await field.fill("release-review");
    expect(await save.isEnabled()).toBe(false);
    await dialog.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
  });

  it("checks custom terminal options and restores both settings tabs only after confirmation", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=terminal");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    const fontName = copy["terminalSettingsExamples.font"];
    const shellName = copy["terminalSettingsExamples.shell"];
    const font = settings.getByRole("combobox", { name: fontName, exact: true });
    const shell = settings.getByRole("combobox", { name: shellName, exact: true });
    const fontDialog = page.getByRole("dialog", {
      name: copy["terminalSettingsExamples.chooseFont"],
    });
    await font.selectOption("choose");
    const fontInput = fontDialog.getByRole("textbox", { name: fontName, exact: true });
    const saveFont = fontDialog.getByRole("button", { name: copy["common.save"], exact: true });
    const initialFont = await font.inputValue();
    await fontInput.fill("Not a bundled terminal font");
    await saveFont.click();
    await settings
      .getByText(copy["terminalSettingsExamples.fontRefused"], { exact: true })
      .waitFor();
    expect(await font.inputValue()).toBe(initialFont);
    await font.selectOption("choose");
    await fontInput.fill("IBM Plex Mono");
    await saveFont.click();
    await expect.poll(() => font.inputValue()).toBe("IBM Plex Mono");

    await shell.selectOption("choose");
    const shellDialog = page.getByRole("dialog", {
      name: copy["terminalSettingsExamples.chooseShell"],
    });
    const shellInput = shellDialog.getByRole("textbox", { name: shellName, exact: true });
    const saveShell = shellDialog.getByRole("button", { name: copy["common.save"], exact: true });
    await shellInput.fill("bin/bash");
    expect(await saveShell.isEnabled()).toBe(false);
    await shellInput.fill("/bin/bash");
    await saveShell.click();
    await expect.poll(() => shell.inputValue()).toBe("/bin/bash");

    await settings.getByRole("tab", { name: copy["terminalSettingsExamples.safety"] }).click();
    const paste = settings.getByRole("switch", { name: copy["terminalSettingsExamples.paste"] });
    await paste.click();
    const resetName = copy["terminalSettingsExamples.reset"];
    const reset = settings.getByRole("button", { name: resetName, exact: true });
    const confirm = page.getByRole("dialog", {
      name: copy["terminalSettingsExamples.confirmReset"],
    });
    await reset.click();
    await confirm.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    expect(await paste.getAttribute("aria-checked")).toBe("false");
    await reset.click();
    await confirm.getByRole("button", { name: resetName, exact: true }).click();
    await expect.poll(() => paste.getAttribute("aria-checked")).toBe("true");
    await settings.getByRole("tab", { name: copy["prefs.nav.appearance"], exact: true }).click();
    expect(await font.inputValue()).toBe(initialFont);
    expect(await shell.inputValue()).toBe("login");
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
  });

  it("rejects an invalid theme colour and keeps the corrected palette when saved", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/settings/details?section=appearance");
    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    await settings.getByRole("button", { name: copy["desktopTheme.openEditor"] }).click();
    const editor = page.getByRole("dialog", { name: copy["desktopTheme.editor"] });
    const accent = editor.getByRole("button", {
      name: copy["desktopTheme.pickColour"].replace("{colour}", copy["desktopTheme.colour.accent"]),
      exact: true,
    });
    await accent.click();
    await expect.poll(() => accent.getAttribute("aria-expanded")).toBe("true");
    await accent.click();
    await expect.poll(() => accent.getAttribute("aria-expanded")).toBe("false");
    await accent.click();

    const picker = editor.getByRole("group", {
      name: copy["desktopTheme.colour.accent"],
      exact: true,
    });
    const hex = picker.getByRole("textbox", { name: copy["desktopTheme.hex"] });
    const save = editor.getByRole("button", { name: copy["desktopTheme.save"], exact: true });
    await hex.fill("invalid");
    await expect.poll(() => save.isEnabled()).toBe(false);
    await picker.locator('input[type="color"]').fill("#225588");
    await expect.poll(() => hex.inputValue()).toBe("#225588");
    await hex.press("Enter");
    await picker.waitFor({ state: "hidden" });
    await expect.poll(() => accent.getAttribute("aria-expanded")).toBe("false");
    await editor
      .getByRole("textbox", { name: copy["installation.name"], exact: true })
      .fill("Slate for reviews");
    await save.click();
    await editor.waitFor({ state: "hidden" });
    await settings.getByRole("button", { name: "Slate for reviews" }).waitFor();
    await settings.getByRole("button", { name: copy["desktopTheme.openEditor"] }).click();
    await accent.getByText("#225588", { exact: true }).waitFor();
    const exportTheme = editor.getByRole("button", { name: copy["languagesPreview.export"] });
    const exported = await saveTextTo("test-review-theme.json", () => exportTheme.click());
    expect(JSON.parse(exported)).toMatchObject({ light: { accent: "#225588" } });
    const importText = editor.getByRole("textbox", { name: copy["desktopTheme.import"] });
    const importTheme = editor.getByRole("button", {
      name: copy["desktopTheme.import"],
      exact: true,
    });
    await importTheme.click();
    const importForm = editor.locator("form").filter({
      has: page.getByRole("textbox", { name: copy["desktopTheme.import"] }),
    });
    const submit = importForm.getByRole("button", {
      name: copy["desktopTheme.import"],
      exact: true,
    });
    await importText.fill('{"light":{}, "dark":{}}');
    await submit.click();
    await editor.getByText(copy["desktopTheme.importRefused"], { exact: true }).waitFor();
    await accent.getByText("#225588", { exact: true }).waitFor();
    await importText.fill(exported.replace("#225588", "#315989"));
    await submit.click();
    await importText.waitFor({ state: "hidden" });
    await accent.getByText("#315989", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await editor.waitFor({ state: "hidden" });
    expect(await settings.isVisible()).toBe(true);
    await page.keyboard.press("Escape");
  });

  it("cancels machine removal, then revokes the runner and shows the disabled provider account", async () => {
    const copy = catalogs.en;
    const initial = RunnerList.parse(await apiJson("/v1/runners"));
    const connected = initial.runners.find(
      ({ name, state }) => name === "This Mac" && state === "online",
    );
    if (connected === undefined) throw new Error("Expected the enrolled runner");
    const accounts = async () =>
      ProviderAccountList.parse(await apiJson("/v1/provider-accounts")).accounts;
    const account = (await accounts()).find(
      ({ runnerId, provider }) => runnerId === connected.id && provider === "claude",
    );
    if (account === undefined) throw new Error("Expected the runner’s Claude account");
    expect(account.state).toBe("active");

    // Runner revocation requires a sign-in within the last ten minutes.
    await page.locator(".dw-account-row").click();
    await page.getByRole("menuitem", { name: copy["signIn.action.signOut"], exact: true }).click();
    await signInAsOwner();
    await openDesktopPage("#/machines");
    const table = page.getByRole("table", { name: copy["shell.machines"] });
    const machine = table.getByRole("row").filter({ hasText: connected.name });
    const remove = machine.getByRole("button", {
      name: copy["prefs.devices.revokeAction"],
      exact: true,
    });
    const dialog = page.getByRole("dialog", {
      name: copy["installation.removeMachine"],
      exact: true,
    });

    await remove.click();
    await dialog.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    expect(RunnerList.parse(await apiJson("/v1/runners")).runners.map(({ id }) => id)).toContain(
      connected.id,
    );

    await remove.click();
    await dialog
      .getByRole("button", { name: copy["prefs.devices.revokeAction"], exact: true })
      .click();
    const error = dialog.getByRole("alert");
    await eventually(async () => {
      if (await error.isVisible()) {
        throw new Error(`Removing a machine failed: ${await error.innerText()}`);
      }
      return !(await dialog.isVisible());
    });
    expect(
      RunnerList.parse(await apiJson("/v1/runners")).runners.map(({ id }) => id),
    ).not.toContain(connected.id);
    await machine.waitFor({ state: "hidden" });
    expect((await accounts()).find(({ id }) => id === account.id)?.state).toBe("disabled");

    const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
    await openDesktopPage("#/app/settings");
    await page
      .locator("main.dw-app__page")
      .getByRole("button", { name: copy["prefs.nav.appearance"], exact: true })
      .click();
    try {
      await settings
        .getByRole("button", { name: copy["prefs.nav.providerAccounts"], exact: true })
        .click();
      await settings
        .locator(".dw-settings-row")
        .filter({ hasText: account.label })
        .getByText("localCli · disabled", { exact: true })
        .waitFor();
    } finally {
      await page.keyboard.press("Escape");
      await settings.waitFor({ state: "hidden" });
    }
  });

  it("keeps the workspace setup draft when closing and reopening a checklist step", async () => {
    const copy = catalogs.en;
    const checklist = page.locator(".dw-workspace-setup-preview");
    await openDesktopPage("#/home");
    await checklist.waitFor({ state: "hidden" });
    await openDesktopPage("#/overview/setup");
    const machine = checklist
      .locator(".dw-checklist-item")
      .filter({ hasText: copy["setup.machine.title"] });
    const toggle = machine.locator("button.dw-checklist-item__toggle");
    const folder = machine.getByRole("textbox", { name: copy["glossary.homeFolder"] });
    const save = machine.getByRole("button", { name: copy["workspaceFrames.saveContinue"] });
    const project = checklist
      .locator(".dw-checklist-item")
      .filter({ hasText: copy["setup.project.title"] });
    await project.waitFor();
    await expect.poll(() => project.getAttribute("data-state")).toBe("locked");
    await folder.fill(" ");
    await expect.poll(() => save.isEnabled()).toBe(false);
    await folder.fill("~/Workspace draft");
    await toggle.click();
    await folder.waitFor({ state: "hidden" });
    await toggle.press("Enter");
    await expect.poll(() => folder.inputValue()).toBe("~/Workspace draft");
    await save.click();
    await expect.poll(() => machine.getAttribute("data-state")).toBe("done");
    await expect.poll(() => project.getAttribute("data-state")).toBe("locked");
  });

  it("keeps an Assistant setup suggestion separate from a project draft until review", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    await page.locator(".dw-workspace-setup-preview").waitFor({ state: "hidden" });
    await openDesktopPage("#/overview/setup");
    const setup = page.locator(".dw-workspace-setup-preview");
    await setup
      .getByRole("button", { name: copy["workspaceFrames.saveContinue"], exact: true })
      .click();
    const dock = setup.locator(".dw-workspace-setup-dock");
    const openDraft = dock.getByRole("button", { name: copy["projectFrames.openDraft"] });
    await dock
      .getByRole("button", { name: copy["workspaceFrames.askBalanced"], exact: true })
      .click();
    await dock.getByText(copy["workspaceFrames.balancedAnswer"], { exact: true }).waitFor();
    expect(await openDraft.count()).toBe(0);
    await dock
      .getByRole("button", { name: copy["workspaceFrames.askGitHub"], exact: true })
      .click();
    await dock.getByText(copy["workspaceFrames.githubAnswer"], { exact: true }).waitFor();
    expect(await openDraft.count()).toBe(0);
    await dock
      .getByRole("button", { name: copy["workspaceFrames.askProject"], exact: true })
      .click();
    await dock
      .getByText(copy["workspaceFrames.assistantDraft"].replace("{template}", "Next.js"), {
        exact: true,
      })
      .waitFor();
    const review = page.getByRole("dialog", { name: copy["wizard.title"] });
    expect(await review.count()).toBe(0);
    await openDraft.click();
    await review
      .getByRole("heading", { name: copy["wizard.review.heading"], exact: true })
      .waitFor();
    await review.getByText("Ajrly", { exact: true }).first().waitFor();
    await review.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await review.waitFor({ state: "hidden" });
    await openDraft.waitFor();
  });

  it("renews an expired machine enrollment and keeps machine assignments independent", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/home");
    const setup = page.locator(".dw-workspace-setup-preview");
    await setup.waitFor({ state: "hidden" });
    await openDesktopPage("#/overview/setup");
    await setup
      .getByRole("button", { name: copy["workspaceFrames.saveContinue"], exact: true })
      .click();
    await setup.getByRole("button", { name: copy["workspaceFrames.expired"], exact: true }).click();
    const add = page.getByRole("dialog", { name: copy["machines.addMachine"], exact: true });
    await add.getByText(copy["setup.addMachine.expiredTitle"], { exact: true }).waitFor();
    const copyButtons = add.getByRole("button", {
      name: copy["setup.addMachine.copy"],
      exact: true,
    });
    expect(await copyButtons.count()).toBe(2);
    expect(await copyButtons.first().isEnabled()).toBe(false);
    expect(await copyButtons.last().isEnabled()).toBe(false);
    await add.getByRole("button", { name: copy["setup.addMachine.newCode"], exact: true }).click();
    await add.getByText(copy["setup.addMachine.waiting"], { exact: true }).waitFor();
    expect(await copyButtons.first().isEnabled()).toBe(true);
    expect(await copyButtons.last().isEnabled()).toBe(true);
    await page.keyboard.press("Escape");
    await add.waitFor({ state: "hidden" });

    await setup.getByRole("button", { name: copy["runner.state.offline"], exact: true }).click();
    const offline = copy["setup.machines.offlineTitle"].replace("{name}", "Mac mini");
    await setup.getByText(offline, { exact: true }).waitFor();
    const machines = setup.locator(".dw-checklist-item").filter({
      has: page.getByText(copy["setup.machines.title"], { exact: true }),
    });
    const machineSwitch = (name: string) =>
      machines
        .locator(".dw-setup__row")
        .filter({ hasText: name })
        .getByRole("switch", { name: copy["workspaceFrames.assign"], exact: true });
    const local = machineSwitch(copy["signIn.thisMac"]);
    const remote = machineSwitch("Mac mini");
    expect(await local.getAttribute("aria-checked")).toBe("true");
    const previous = await remote.getAttribute("aria-checked");
    await remote.click();
    expect(await remote.getAttribute("aria-checked")).not.toBe(previous);
    expect(await local.getAttribute("aria-checked")).toBe("true");
  });

  it("preserves a provider account's failure after it is disabled and re-enabled", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/accounts");
    const surface = page.locator(".dw-desktop-workflow");
    const account = surface
      .locator(".dw-agent-preview-accounts > li")
      .filter({ hasText: "OpenCode · local" });
    const check = account.getByRole("button", { name: copy["agentScenes.test"], exact: true });
    await check.click();
    await account
      .getByRole("alert")
      .getByText(copy["agentScenes.accountNote.failed"], { exact: true })
      .waitFor();
    await account.getByRole("button", { name: copy["agentFrames.disable"], exact: true }).click();
    await account.getByText(copy["agentScenes.account.disabled"], { exact: true }).waitFor();
    expect(await check.isEnabled()).toBe(false);
    await account.getByRole("button", { name: copy["agentFrames.enable"], exact: true }).click();
    await account.getByText(copy["agentScenes.account.failed"], { exact: true }).waitFor();
    await check.click();
    await account
      .getByRole("alert")
      .getByText(copy["agentScenes.accountNote.failed"], { exact: true })
      .waitFor();
  });

  it("opens a fresh provider draft after saving and keeps its credential masked", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/accounts");
    const surface = page.locator(".dw-desktop-workflow");
    const add = surface.getByRole("button", { name: copy["management.accountAdd"], exact: true });
    const dialog = page.getByRole("dialog", { name: copy["management.accountAdd"], exact: true });
    const next = dialog.getByRole("button", { name: copy["common.continue"], exact: true });
    const finish = dialog.getByRole("button", {
      name: copy["agentScenes.saveAccount"],
      exact: true,
    });
    const provider = dialog.getByLabel(copy["management.provider"], { exact: true });
    const method = dialog.getByLabel(copy["agentFrames.authMethod"], { exact: true });
    const name = dialog.getByLabel(copy["management.accountName"], { exact: true });

    await add.click();
    await provider.selectOption("Claude");
    await next.click();
    await name.fill("Claude Max · personal");
    await expect.poll(() => next.isEnabled()).toBe(false);
    await name.fill("Operations subscription");
    await method.selectOption("subscription");
    await next.click();
    await dialog.getByText(copy["agentScenes.sampleSubscription"], { exact: true }).waitFor();
    await dialog.getByLabel(copy["agentScenes.storage"], { exact: true }).selectOption("mini");
    await finish.click();
    await dialog.waitFor({ state: "hidden" });
    const account = surface.locator(".dw-agent-preview-accounts > li").filter({
      hasText: "Operations subscription",
    });
    await account.getByText(copy["agentFrames.auth.subscription"], { exact: true }).waitFor();

    await add.click();
    expect(await provider.inputValue()).toBe("Gemini");
    await next.click();
    expect(await method.inputValue()).toBe("key");
    await name.fill("Isolated test account");
    await next.click();
    const credential = dialog.getByLabel(copy["agentFrames.auth.key"], { exact: true });
    expect(await credential.getAttribute("type")).toBe("password");
    expect(await finish.isEnabled()).toBe(false);
    await credential.fill("example value");
    await expect.poll(() => finish.isEnabled()).toBe(true);
    await dialog.getByRole("button", { name: copy["agentScenes.show"], exact: true }).click();
    expect(await credential.getAttribute("type")).toBe("text");
    await dialog.getByRole("button", { name: copy["common.back"], exact: true }).click();
    await next.click();
    expect(await credential.inputValue()).toBe("");
    expect(await credential.getAttribute("type")).toBe("password");
    expect(await dialog.getByLabel(copy["agentScenes.storage"]).inputValue()).toBe("mac");
    await dialog.getByRole("button", { name: copy["common.close"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
  });

  it("only pauses the workspace after the Assistant's confirmation is accepted", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/assistant");
    const surface = page.locator(".dw-assistant-preview");
    const scenario = surface
      .locator(".dw-assistant-preview-scenes")
      .getByLabel(copy["languagesPreview.scenario"]);
    const transcript = surface.locator(".dw-assistant-transcript");
    const home = surface.locator(".dw-home-preview");
    const paused = home.getByText(copy["home.paused.title"], { exact: true });
    await scenario.selectOption("review");
    await transcript.getByText(copy["assistantScenes.pauseTitle"], { exact: true }).waitFor();
    await transcript.getByRole("button", { name: copy["common.cancel"], exact: true }).click();
    await transcript.getByText(copy["assistantPreview.dismissed"], { exact: true }).waitFor();
    expect(await paused.count()).toBe(0);

    await scenario.selectOption("answer");
    await scenario.selectOption("review");
    await transcript
      .getByRole("button", { name: copy["assistantScenes.pauseButton"], exact: true })
      .click();
    await paused.waitFor();
    await surface
      .getByRole("button", { name: copy["terminalPreview.expand"], exact: true })
      .click();
    await surface.getByRole("button", { name: copy["terminalPreview.dock"], exact: true }).click();
    await paused.waitFor();
  });

  it("keeps the project step locked until the workspace's code host choice is saved", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/overview/setup");
    const setup = page.locator(".dw-workspace-setup-preview");
    const step = (title: string) => setup.locator(".dw-checklist-item").filter({ hasText: title });
    const project = step(copy["setup.project.title"]);
    const hosts = step(copy["setup.hosts.title"]);
    const inState = (item: Locator, state: "locked" | "done" | "active") =>
      item.and(page.locator(`[data-state="${state}"]`));
    await inState(project, "locked").waitFor();
    await hosts.locator("button.dw-checklist-item__toggle").click();
    const branch = hosts.getByRole("textbox", {
      name: copy["dashboardPreview.defaultBranch"],
      exact: true,
    });
    const remote = hosts.getByRole("button", {
      name: copy["workspaceFrames.installGitHub"],
      exact: true,
    });
    await branch.fill(" ");
    await expect.poll(() => remote.isEnabled()).toBe(false);
    await branch.fill("release");
    await setup
      .getByRole("button", { name: copy["dashboardPreview.hostFailure"], exact: true })
      .click();
    const failed = hosts.getByText(copy["dashboardPreview.hostError"], { exact: true });
    await failed.waitFor();
    await inState(project, "locked").waitFor();

    await hosts
      .getByRole("radio", { name: copy["dashboardPreview.provider.local"] })
      .press("Space");
    await failed.waitFor({ state: "hidden" });
    await branch.waitFor({ state: "hidden" });
    await hosts.getByRole("button", { name: copy["common.continue"], exact: true }).click();
    await inState(hosts, "done").waitFor();
    await inState(project, "active").waitFor();
    await project.getByRole("button", { name: copy["wizard.createAction"], exact: true }).waitFor();
  });

  it("keeps Runner actions local to the selected machine and disables them offline", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/runners");
    const runners = page.getByRole("tabpanel", { name: copy["management.agents.runners"] });
    const machine = (name: string) =>
      runners.getByRole("article").filter({
        has: page.getByText(name, { exact: true }),
      });
    const build = machine(copy["agentScenes.machine.build"]);
    const mac = machine(copy["agentScenes.machine.mac"]);
    const mini = machine(copy["agentScenes.machine.mini"]);
    const drain = (runner: Locator) =>
      runner.getByRole("button", { name: copy["agentScenes.drain"], exact: true });
    const upgrade = (runner: Locator) =>
      runner.getByRole("button", { name: copy["agentScenes.upgrade"], exact: true });
    await build.getByText(copy["runner.state.offline"], { exact: true }).waitFor();
    expect(await drain(build).isEnabled()).toBe(false);
    expect(await upgrade(build).isEnabled()).toBe(false);
    await drain(mac).click();
    await mac.getByText(copy["installation.draining"], { exact: true }).waitFor();
    await mini.getByText(copy["runner.state.online"], { exact: true }).waitFor();
    await mac.getByRole("button", { name: copy["run.action.resume"], exact: true }).click();
    await mac.getByText(copy["runner.state.online"], { exact: true }).waitFor();
    await upgrade(mac).click();
    expect(
      await mac.getByRole("button", { name: copy["agentScenes.updated"], exact: true }).isEnabled(),
    ).toBe(false);
    expect(await upgrade(mini).isEnabled()).toBe(true);
  });

  it("keeps the selected billing period and display choice when the usage chart is retried", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/usage/activity?section=overview");
    const usage = page.locator(".dw-usage-preview");
    const days = usage.getByRole("tablist", { name: copy["usage.periodGroup"], exact: true });
    const today = days.getByRole("tab", { name: copy["management.usage.period1"], exact: true });
    const week = days.getByRole("tab", { name: copy["usageScenes.period.week"], exact: true });
    const table = usage.getByRole("table", { name: copy["usageScenes.perDay"], exact: true });
    await usage.getByRole("button", { name: copy["management.usage.table"], exact: true }).click();
    await today.click();
    await expect.poll(() => table.locator("tbody tr").count()).toBe(1);
    await week.click();
    await expect.poll(() => table.locator("tbody tr").count()).toBe(7);
    await usage.getByLabel(copy["languagesPreview.scenario"]).selectOption("error");
    await usage.getByText(copy["usage.error.title"], { exact: true }).waitFor();
    await table.waitFor({ state: "hidden" });
    await usage
      .getByRole("button", { name: copy["management.retry"], exact: true })
      .first()
      .click();
    await expect.poll(() => table.locator("tbody tr").count()).toBe(7);
    expect(await week.getAttribute("aria-selected")).toBe("true");
  });

  it("updates the profile table when a draft disables repository skills", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/agents/profiles");
    const table = page.getByRole("table", { name: copy["management.agents.profiles"] });
    const builder = table.getByRole("row").filter({ hasText: copy["agentScenes.implementer"] });
    const profile = builder.getByRole("button", { name: copy["management.role.builder"] });
    const sheet = page.getByRole("complementary", { name: copy["management.role.builder"] });
    await builder.getByRole("cell", { name: "6", exact: true }).waitFor();
    await profile.press("Enter");
    const skills = sheet.getByRole("switch", { name: copy["management.profile.repoSkills"] });
    await expect.poll(() => skills.getAttribute("aria-checked")).toBe("true");
    await skills.click();
    await sheet.getByRole("button", { name: copy["common.save"], exact: true }).click();
    await sheet.waitFor({ state: "hidden" });
    await builder.getByRole("cell", { name: "0", exact: true }).waitFor();
    await profile.press("Enter");
    await expect.poll(() => skills.getAttribute("aria-checked")).toBe("false");
    await sheet.getByRole("button", { name: copy["common.close"], exact: true }).click();
  });

  it("requires minimum memory allocations and confirms the settings after a restart decision", async () => {
    const copy = catalogs.en;
    await openDesktopPage("#/system/controls?section=resources");
    const control = page.locator(".dw-system-controls");
    const scenario = control.getByLabel(copy["languagesPreview.scenario"]);
    const proposal = control.getByRole("button", { name: copy["systemRound.newProposal"] });
    const changed = control.getByText(copy["systemRound.hardwareChanged"], { exact: true });
    await scenario.selectOption("hardware");
    await changed.waitFor();
    await proposal.click();
    await changed.waitFor({ state: "hidden" });
    await scenario.selectOption("hardware");
    await changed.waitFor();
    await proposal.click();
    await changed.waitFor({ state: "hidden" });
    const panel = page.getByRole("tabpanel", { name: copy["installation.resources"] });
    const postgres = panel.getByRole("spinbutton", {
      name: copy["systemRound.limitFor"].replace("{component}", "postgres"),
      exact: true,
    });
    const save = panel.getByRole("button", { name: copy["common.save"], exact: true });
    await postgres.fill("0.25");
    await expect.poll(() => postgres.getAttribute("aria-invalid")).toBe("true");
    await expect.poll(() => save.isEnabled()).toBe(false);
    await postgres.fill("0.75");
    await expect.poll(() => postgres.getAttribute("aria-invalid")).toBeNull();
    await save.click();
    await panel
      .getByRole("button", { name: copy["systemControls.restartLater"], exact: true })
      .click();
    await panel.getByText(copy["lifecycle.saved"], { exact: true }).waitFor();
    await expect.poll(() => postgres.inputValue()).toBe("0.75");
    await expect.poll(() => save.isEnabled()).toBe(false);
  });
});
