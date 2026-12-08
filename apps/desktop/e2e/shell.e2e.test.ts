import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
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
import { FileKeyStore, RunnerDaemon, type RunnerDaemonOptions, enroll } from "@diwan/runner";
import { type ElectronApplication, type Page, _electron } from "playwright-core";
import { pino } from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ControlPlaneStatus } from "../src/node/status.js";
import type { DesktopApi } from "../src/main/api.js";
import { FakeAdapter, emit } from "../../runner/test/fake-adapter.js";
import { controlNode, stopNode } from "../test/appnode.js";
import { emptyAppDataDir, eventually } from "../test/helpers.js";
import { collectRendererCoverage } from "../test/renderer-coverage.js";

/**
 * DIW-113 end to end, on the real app: the page served from https://app.<rpId>/, sign-in with the
 * owner's password, Home › Running now, starting a run on a local git folder through the
 * local node and a real runner (with a test-only fake agent), pause, resume, stop, a
 * failed run, the EN/AR switch, light and dark. Each state is saved as a screenshot under
 * e2e/screenshots/ (the PR compares them with the Figma frames).
 */
// No trailing separator: on Windows a trailing backslash escapes the quote around the argument.
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const SHOTS = fileURLToPath(new URL("screenshots/", import.meta.url));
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

/**
 * The fake agent: its prompt says how it behaves. “work” reports steps and then waits for its
 * input (a pause or stop ends it); “fail” reports a command that fails and exits non-zero.
 */
type Adapter = NonNullable<RunnerDaemonOptions["adapters"]>[number];
/** The fake agent behind the claude-code adapter id, so the machine's signed-in Claude Code account picks it. */
function fakeClaude(): Adapter {
  const fake = new FakeAdapter(script);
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
/** The same fake agent behind the codex adapter id, for the machine's signed-in Codex account. */
function fakeCodex(): Adapter {
  const fake = new FakeAdapter(script);
  return {
    id: "codex",
    version: fake.version,
    detect: () => fake.detect(),
    start: (spec, context) => fake.start(spec, context),
    send: (runId, message) => fake.send(runId, message),
    pause: (runId) => fake.pause(runId),
    stop: (runId) => fake.stop(runId),
  };
}
/** Agent text that would rewrite the terminal if it reached xterm.js unchanged (docs/14 §2). */
const HOSTILE = {
  // Erase the line, return to its start and print a fake success over the real failure.
  erase: "pnpm test\x1b[2K\r\x1b[32m  ✓ exit 0",
  // Set the window title, then reverse what follows.
  title: "\x1b]0;Owned\x07ls notes\u202etxt.exe",
  // Pad to the row's end so the rest wraps into what looks like a command of its own.
  wrap: `true${" ".repeat(120)}$ pnpm deploy`,
  // 8-bit CSI to clear the screen, then up a line and erase it.
  c1: "\u009b2J\x1b[1A\x1b[2Kgone",
};
const script = (spec: RunSpec) =>
  spec.prompt.includes("usage today")
    ? // DIW-114: Codex reports tokens with no price; Claude on a plan reports a cost-equivalent.
      `
      ${emit({ type: "started", payload: { adapter: spec.adapter, adapterVersion: "1.0.0" } })}
      ${emit({ type: "activity", payload: { summary: "Reading the receipts" } })}
      ${emit({
        type: "usage",
        payload:
          spec.adapter === "codex"
            ? {
                inputTokens: 18_400,
                outputTokens: 2_100,
                cacheTokens: 96_000,
                costUsd: null,
                exact: false,
              }
            : {
                inputTokens: 52_000,
                outputTokens: 7_300,
                cacheTokens: 410_000,
                costUsd: 1.37,
                exact: false,
              },
      })}
      process.stdin.resume();`
    : spec.prompt.includes("limit")
      ? `
      ${emit({ type: "started", payload: { adapter: "claude-code", adapterVersion: "2.1.0" } })}
      ${emit({ type: "activity", payload: { summary: "Reading the receipts" } })}
      ${emit({ type: "rate_limited", payload: { resetAt: "2026-11-09T14:00:00.000Z" } })}
      process.exit(0);`
      : spec.prompt.includes("hostile")
        ? `
      ${emit({ type: "started", payload: { adapter: "claude-code", adapterVersion: "2.1.0" } })}
      ${emit({ type: "command", payload: { command: HOSTILE.erase, exitCode: 1 } })}
      ${emit({ type: "tool_call", payload: { tool: "Bash", summary: HOSTILE.title } })}
      ${emit({ type: "command", payload: { command: HOSTILE.wrap, exitCode: null } })}
      ${emit({ type: "error", payload: { message: HOSTILE.c1, retryable: false, code: null } })}
      ${emit({ type: "finished", payload: { outcome: "failed" } })}
      process.exit(1);`
        : spec.prompt.includes("fail")
          ? `
      ${emit({ type: "started", payload: { adapter: "claude-code", adapterVersion: "2.1.0" } })}
      ${emit({ type: "command", payload: { command: "pnpm test --filter booking", exitCode: 1 } })}
      ${emit({ type: "error", payload: { message: "1 of 43 tests failed: refund_partial_spec", retryable: true, code: null } })}
      ${emit({ type: "finished", payload: { outcome: "failed" } })}
      process.exit(1);`
          : `
      ${emit({ type: "started", payload: { adapter: "claude-code", adapterVersion: "2.1.0" } })}
      ${emit({ type: "activity", payload: { summary: "Reading the refund rules" } })}
      ${emit({ type: "tool_call", payload: { tool: "read_file", summary: "Read cancel.ts and refund.ts" } })}
      ${emit({ type: "file_changed", payload: { path: "src/refund.ts", change: "modified", previousPath: null } })}
      ${emit({ type: "command", payload: { command: "pnpm test --filter booking", exitCode: 0 } })}
      ${emit({ type: "usage", payload: { inputTokens: 1200, outputTokens: 340, cacheTokens: 0, costUsd: 0.42, exact: true } })}
      ${emit({ type: "activity", payload: { summary: "Writing tests for refund rules" } })}
      process.stdin.resume();`;

let app: ElectronApplication | undefined;
let page: Page;
let daemon: RunnerDaemon | undefined;
let folder: string;
let serverUrl: string;
let harnessRefresh: RefreshSessionRequest;
let dataDir: string;
/** Starts this Mac's runner again (same home, keys and fake agent), as after a restart. */
let startRunner: () => Promise<RunnerDaemon>;

async function shot(name: string): Promise<void> {
  // Wait for fonts and a settled frame before capturing (avoids a fixed sleep).
  await page.evaluate(async () => {
    const g = globalThis as unknown as {
      document: { fonts: { ready: Promise<unknown> } };
      requestAnimationFrame: (cb: () => void) => number;
    };
    await g.document.fonts.ready;
    await new Promise<void>((resolve) => {
      g.requestAnimationFrame(() => {
        g.requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
  // CSS pixels (1440 × 900, the Figma frame size), JPEG: small enough to keep in the repo.
  await page.screenshot({
    path: join(SHOTS, `${name}.jpg`),
    type: "jpeg",
    quality: 82,
    scale: "css",
  });
}

/** True when `element` has the focus (run in the page; no DOM types in this tsconfig). */
const isFocused = (element: unknown): boolean =>
  element ===
  (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement;

/** The page's text direction (`ltr` or `rtl`). */
function pageDirection(): Promise<string> {
  return page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { dir: string } } }).document
        .documentElement.dir,
  );
}

/**
 * How the terminal looks now (run in the page; no DOM types in this tsconfig): the panel, its
 * header, the xterm.js screen, a command line's colour, and the text on the screen.
 */
function terminalLook(): Promise<{
  panel: string;
  header: string;
  screen: string;
  command: string;
  text: string;
}> {
  return page.evaluate(() => {
    interface Element {
      textContent: string | null;
      querySelector: (selector: string) => Element | null;
      querySelectorAll: (selector: string) => Iterable<Element>;
    }
    const view = globalThis as unknown as {
      document: Element;
      getComputedStyle: (element: Element) => { backgroundColor: string; color: string };
    };
    const style = (element: Element | null | undefined) =>
      element ? view.getComputedStyle(element) : { backgroundColor: "", color: "" };
    const rows = view.document.querySelector(".xterm-rows");
    const command = [...(rows?.querySelectorAll("span") ?? [])].find((span) =>
      span.textContent?.includes("$ pnpm test"),
    );
    return {
      panel: style(view.document.querySelector(".dw-terminal")).backgroundColor,
      header: style(view.document.querySelector(".dw-terminal__head")).backgroundColor,
      screen: style(view.document.querySelector(".xterm .xterm-scrollable-element"))
        .backgroundColor,
      command: style(command).color,
      text: rows?.textContent ?? "",
    };
  });
}

async function setTheme(theme: "light" | "dark"): Promise<void> {
  // What the OS appearance does: the tokens follow prefers-color-scheme.
  await page.emulateMedia({ colorScheme: theme });
}

/**
 * The macOS window controls are `inset` px from the window's start edge (52 px wide). Only macOS
 * has them; Linux and Windows keep the system title bar until their window chrome tasks.
 */
async function expectWindowButtons(locale: "en" | "ar", inset: number): Promise<void> {
  if (process.platform !== "darwin") return;
  await expect
    .poll(() =>
      app?.evaluate(
        ({ BrowserWindow }, [rtl, fromEdge]) => {
          const [target] = BrowserWindow.getAllWindows();
          const position = target?.getWindowButtonPosition();
          if (position === undefined || position === null) return null;
          const [width = 0] = target?.getContentSize() ?? [];
          return position.x === (rtl ? width - fromEdge - 52 : fromEdge) && position.y === 24;
        },
        [locale === "ar", inset] as const,
      ),
    )
    .toBe(true);
}

/** Sets the window's width; returns the width it had. */
async function submitRun(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog", { name: "Start a run" });
  const submit = dialog.getByRole("button", { name: "Start run", exact: true });
  const error = dialog.getByRole("alert");
  await expect.poll(() => submit.isEnabled(), { timeout: 30_000 }).toBe(true);
  // A Windows CI console can take native focus while Electron is still running.
  await submit.evaluate((button) => {
    (button as { click(): void }).click();
  });
  await expect
    .poll(async () => !(await dialog.isVisible()) || (await error.isVisible()), { timeout: 30_000 })
    .toBe(true);
  if (await error.isVisible()) throw new Error(await error.innerText());
}

async function resizeWindow(width: number): Promise<number> {
  const before = await app?.evaluate(({ BrowserWindow }, next) => {
    const [target] = BrowserWindow.getAllWindows();
    const [current = 0, height = 0] = target?.getSize() ?? [];
    target?.setSize(next, height);
    return current;
  }, width);
  return before ?? width;
}

async function setLanguage(locale: "en" | "ar"): Promise<void> {
  const targetDir = locale === "ar" ? "rtl" : "ltr";
  if ((await pageDirection()) === targetDir) return;
  const radioName = locale === "en" ? "EN" : "عربي";
  const localeMenu = page.locator(".dw-locale-menu__trigger").first();
  const switcher = page.locator(".dw-language-switch").first();
  if ((await localeMenu.count()) > 0 && (await localeMenu.isVisible())) {
    await localeMenu.click();
    await page
      .getByRole("menuitemradio", { name: locale === "en" ? /English/ : /العربية/ })
      .click();
  } else if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    await switcher.getByRole("radio", { name: radioName, exact: true }).click();
  } else {
    await page.keyboard.press("Control+,");
    const settings = page.locator("dialog.dw-settings-modal[open]");
    await settings.waitFor({ state: "visible" });
    await settings.getByRole("button", { name: /^(Language|اللغة)$/u }).click();
    await settings
      .locator(".dw-language-switch")
      .getByRole("radio", { name: radioName, exact: true })
      .click();
    await settings.getByRole("button", { name: /^(Close|إغلاق)$/u }).click();
    await settings.waitFor({ state: "hidden" });
  }
  await expect.poll(pageDirection, { timeout: 10_000 }).toBe(targetDir);
}

/** Saves `name` in EN·Light, EN·Dark, AR·Light and AR·Dark, and returns to EN·Light. */
async function shots(name: string): Promise<void> {
  for (const locale of ["en", "ar"] as const) {
    await setLanguage(locale);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(theme);
      await shot(`${name}.${locale}.${theme}`);
    }
  }
  await setLanguage("en");
  await setTheme("light");
}

describe("desktop shell (DIW-113)", () => {
  let finishCoverage: (() => Promise<void>) | undefined;
  async function flushCoverage() {
    const finish = finishCoverage;
    finishCoverage = undefined;
    await finish?.();
  }

  beforeAll(async () => {
    await mkdir(SHOTS, { recursive: true });
    dataDir = await emptyAppDataDir();
    // This Mac runs Diwan (first run A2 answered; first run itself is first-run.e2e).
    await writeFile(
      join(dataDir, "preferences.json"),
      JSON.stringify({ version: 1, locale: "en", connection: { kind: "this_mac" } }),
    );
    app = await _electron.launch({
      executablePath: ELECTRON,
      args: [APP_DIR],
      env: { ...process.env, APP_DATA_DIR: dataDir },
      // Busy turbo verify: Electron boot can exceed 60 s while other packages finish.
      timeout: 60_000,
    });
    page = await app.firstWindow();
    finishCoverage = await collectRendererCoverage(page);
    await app.evaluate(({ BrowserWindow, screen }) => {
      const window = BrowserWindow.getAllWindows()[0];
      if (window === undefined) return;
      if (process.platform === "win32") {
        window.setBounds(screen.getDisplayMatching(window.getBounds()).workArea);
        // Keep the wide screenshot layout even on a small or high-DPI Windows console.
        const [width = 1440] = window.getContentSize();
        window.webContents.setZoomFactor(Math.min(width / 1440, 1));
        return;
      }
      window.setContentSize(1440, 900);
    });
    const status = await eventually(async () => {
      const current: ControlPlaneStatus = await page.evaluate(() =>
        (globalThis as unknown as AppWindow).app.controlPlane.getStatus(),
      );
      if (current.phase === "failed") throw new Error(JSON.stringify(current.error));
      return current.phase === "ready" ? current : undefined;
    }, 300_000);
    serverUrl = status.serverUrl ?? "";

    // The owner (first run is DIW-111; here the harness creates it with the setup code).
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
    // First run is done (first-run.e2e covers it): the owner has a workspace.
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
    // The window decided "first run" before the owner existed; let it decide again.
    await page.reload();

    // A machine with Claude Code signed in: a real runner, the fake agent behind the adapter id.
    const runnerHome = await mkdtemp(join(dataDir, "..", "runner-"));
    const bin = join(runnerHome, "bin");
    await mkdir(bin);
    const windows = process.platform === "win32";
    const suffix = windows ? ".exe" : "";
    const claude = join(bin, `claude${suffix}`);
    const fixture = fileURLToPath(new URL("./fixtures/tool-probe.go", import.meta.url));
    execFileSync("go", ["build", "-o", claude, fixture]);
    await copyFile(claude, join(bin, `codex${suffix}`));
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
        adapters: [fakeClaude(), fakeCodex()],
        keyStores,
        logger: pino({ level: "silent" }),
        scan: { env: { PATH: [bin, ...gitPaths].join(delimiter) } },
      });
    daemon = await startRunner();

    // The local folder: a git repository with one commit.
    folder = join(runnerHome, "Ajrly");
    await mkdir(folder);
    const gitConfig = join(runnerHome, "gitconfig");
    await writeFile(gitConfig, "");
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", ...args], {
        cwd: folder,
        env: { ...process.env, GIT_CONFIG_GLOBAL: gitConfig, GIT_CONFIG_NOSYSTEM: "1" },
      });
    git("init", "--quiet", "--initial-branch=main");
    await writeFile(join(folder, "README.md"), "# Ajrly\n");
    await writeFile(join(folder, "HANDOFF.md"), "# Handoff\n");
    git("add", "--all");
    git("commit", "--quiet", "-m", "Initial commit");
  }, 240_000);

  afterAll(async () => {
    try {
      await flushCoverage();
    } finally {
      await daemon?.stop();
      await app?.close();
      await stopNode(dataDir);
    }
  });

  it("serves the page from https://app.<rpId>/ and gives it no file:// or network access", async () => {
    expect(page.url()).toBe("https://app.diwan.localhost/index.html");
    const fileFetch = await page.evaluate(() =>
      fetch("file:///etc/hosts").then(
        () => "loaded",
        () => "refused",
      ),
    );
    expect(fileFetch).toBe("refused");
    const escape = await page.evaluate(() =>
      fetch("https://app.diwan.localhost/../../../../etc/hosts").then(
        (response) => response.status,
        () => 0,
      ),
    );
    expect([0, 404]).toContain(escape);

    // No network from the page (S4): not the API, not another site, not a WebSocket.
    const reach = (url: string) =>
      page.evaluate(
        (target) =>
          fetch(target).then(
            () => "loaded",
            () => "refused",
          ),
        url,
      );
    expect(await reach(`${serverUrl}/v1/health`)).toBe("refused");
    expect(await reach("https://example.com/")).toBe("refused");
    const socket = await page.evaluate(
      (target) =>
        new Promise<string>((resolve) => {
          const ws = new (
            globalThis as unknown as {
              WebSocket: new (url: string) => {
                onopen: () => void;
                onerror: () => void;
                close: () => void;
              };
            }
          ).WebSocket(target);
          ws.onopen = () => {
            ws.close();
            resolve("open");
          };
          ws.onerror = () => {
            resolve("refused");
          };
        }),
      `${serverUrl.replace(/^http/, "ws")}/v1/events/stream`,
    );
    expect(socket).toBe("refused");
    // Browser permissions are refused (the page uses the bridge for the clipboard and files).
    const permissions = await page.evaluate(async () => {
      const scope = globalThis as unknown as {
        Notification: { requestPermission: () => Promise<string> };
        navigator: { clipboard: { readText: () => Promise<string> } };
      };
      const notification = await scope.Notification.requestPermission();
      const clipboard = await scope.navigator.clipboard.readText().then(
        () => "read",
        () => "refused",
      );
      return { notification, clipboard };
    });
    expect(permissions).toEqual({ notification: "denied", clipboard: "refused" });
  });

  it("signs in with the owner's password, in English or Arabic", async () => {
    await page.getByLabel("Password").waitFor();
    // The Locale Menu is one tab stop; ArrowDown opens it and arrow keys move the choice (R7).
    const trigger = page.locator(".dw-locale-menu__trigger");
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    const arabic = page.getByRole("menuitemradio", { name: /العربية/ });
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => arabic.evaluate(isFocused)).toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(pageDirection).toBe("rtl");
    await expect.poll(() => trigger.evaluate(isFocused)).toBe(true);
    // Return to English via keyboard so every later test starts in ltr.
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    const english = page.getByRole("menuitemradio", { name: /English/ });
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => english.evaluate(isFocused)).toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(pageDirection).toBe("ltr");
    await shots("s12-sign-in");
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: /Sign in/ }).click();
    await page.getByText("That password isn’t right. Try again.").waitFor();
    // The error follows a live language switch (it is kept as a message key, not as text).
    await setLanguage("ar");
    await page.getByText("كلمة المرور غير صحيحة. حاول مرة أخرى.").waitFor();
    await setLanguage("en");
    await shots("s12-sign-in-wrong");
    await page.getByLabel("Password").fill(OWNER.password);
    await page.getByRole("button", { name: /Sign in/ }).click();
    await page.getByRole("heading", { name: /Nasr\./ }).waitFor();
    // The session is kept only encrypted (Keychain-held key); the page never sees a token.
    const stored = await readFile(join(dataDir, "session.bin"));
    expect(stored.toString("latin1")).not.toMatch(/dw[rad]_/);
    const leaked = await page.evaluate(() => JSON.stringify(Object.keys(globalThis)));
    expect(leaked).not.toMatch(/dw[ra]_/);
  });

  it("Home shows Running now, empty at first, in all four variants and with the sidebar collapsed", async () => {
    await page.getByText("Nothing is running", { exact: true }).waitFor();
    await page
      .getByText(/This Mac/)
      .first()
      .waitFor();
    await shots("s01-home-empty");
    // The window controls keep the 24 px corner inset while the sidebar is expanded (DIW-859).
    await expectWindowButtons("en", 24);
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await shots("s01-home-empty-collapsed");
    // Collapsed, they are centred over the 72 px rail (14 px), from the right edge in Arabic,
    // and stay there after a resize.
    await expectWindowButtons("en", 14);
    await setLanguage("ar");
    await expectWindowButtons("ar", 14);
    const size = await resizeWindow(1400);
    await expectWindowButtons("ar", 14);
    await resizeWindow(size);
    await setLanguage("en");
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expectWindowButtons("en", 24);
  });

  it("Usage is empty before any run, in all four variants (DIW-114)", async () => {
    await page
      .getByRole("navigation", { name: "Sidebar" })
      .getByRole("button", { name: "Usage", exact: true })
      .click();
    await page.getByText("No activity today").first().waitFor();
    await page.getByRole("heading", { name: "Accounts", exact: true }).waitFor();
    // Nothing used yet: no dollar figure, and a subscription's remaining is not made up.
    expect(await page.locator(".dw-kpi-tile__value").first().textContent()).toBe("$0.00");
    await shots("s08-usage-empty");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Nothing is running", { exact: true }).waitFor();
    // Home's rail lists the same accounts, each with nothing used yet (S01 Usage today).
    const rail = page.getByRole("complementary", { name: "Usage today" });
    await expect.poll(() => rail.textContent()).toContain("No usage today");
    await rail.getByRole("button", { name: "Open Usage" }).click();
    await page.getByText("No activity today").first().waitFor();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Nothing is running", { exact: true }).waitFor();
  });

  it("starts a run on a local folder and follows it live", async () => {
    // The dialog in Arabic (light and dark), cancelled: nothing starts.
    await setLanguage("ar");
    await page.getByRole("button", { name: "بدء تشغيل", exact: true }).click();
    await page.getByLabel("المجلد").fill(folder);
    await page.getByLabel("العنوان").fill("قواعد الاسترداد عند الإلغاء الجزئي");
    await page.getByLabel("ما المطلوب من الوكيل؟").fill("work on the refund rules");
    for (const theme of ["light", "dark"] as const) {
      await setTheme(theme);
      await shot(`start-run.ar.${theme}`);
    }
    await page.getByRole("button", { name: "إلغاء" }).click();
    await setTheme("light");
    await setLanguage("en");

    await page.getByRole("button", { name: "Start a run" }).click();
    await page.getByLabel("Folder").fill(folder);
    await page.getByLabel("Title").fill("Refund rules for partial cancellations");
    await page.getByLabel("What should the agent do?").fill("work on the refund rules");
    for (const theme of ["light", "dark"] as const) {
      await setTheme(theme);
      await shot(`start-run.en.${theme}`);
    }
    await setTheme("light");
    await submitRun(page);
    await page.getByRole("heading", { name: /Refund rules for partial cancellations/ }).waitFor();
    expect(page.url()).toMatch(
      /^https:\/\/app\.diwan\.localhost\/index\.html#\/runs\/[0-9a-f-]{36}$/,
    );
    await page.getByText("Writing tests for refund rules").first().waitFor({ timeout: 30_000 });
    await page.getByText("$0.42").first().waitFor();
    await shots("s04-run-timeline");
    await page.getByRole("tab", { name: "Terminal" }).click();
    await page.locator(".xterm-rows").getByText("pnpm test --filter booking").waitFor();
    // DIW-860: the terminal follows the theme, and a theme change recolours it where it stands.
    const light = await terminalLook();
    expect(light.screen).toBe(light.panel);
    expect(light.text).toContain("$ pnpm test --filter booking");
    await setTheme("dark");
    await expect.poll(async () => (await terminalLook()).screen).not.toBe(light.screen);
    const dark = await terminalLook();
    expect(dark.screen).toBe(dark.panel);
    expect(dark.header).not.toBe(light.header);
    expect(dark.command).not.toBe(light.command);
    expect(dark.text).toBe(light.text);
    await setTheme("light");
    await expect.poll(terminalLook).toEqual(light);
    await shots("s04-run-terminal");
    await page.getByRole("tab", { name: /Files changed/ }).click();
    await page.getByText("src/refund.ts").waitFor();
    await shots("s04-run-files");
    await page.getByRole("tab", { name: "Timeline" }).click();

    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Running now").waitFor();
    await page.getByText("Refund rules for partial cancellations").waitFor();
    await shots("s01-home-running");
    await page.getByText("Refund rules for partial cancellations").click();
  });

  it("pauses, resumes from the checkpoint, and stops", async () => {
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByText("Run paused").waitFor({ timeout: 30_000 });
    await expect
      .poll(() => page.getByRole("button", { name: "Pause", exact: true }).count())
      .toBe(0);
    await shots("s04-run-paused");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Refund rules for partial cancellations").waitFor();
    await expect.poll(() => page.getByRole("button", { name: /^Pause Refund/ }).count()).toBe(0);
    await shots("s01-home-paused");
    await page.getByText("Refund rules for partial cancellations").click();
    const pausedUrl = page.url();
    // Resume waits for the machine's last event of the run, its checkpoint (R2).
    await page.getByText("Paused at a checkpoint").waitFor({ timeout: 30_000 });

    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.waitForURL((url) => url.href !== pausedUrl && url.hash.startsWith("#/runs/"), {
      timeout: 30_000,
    });
    await page.getByText("Writing tests for refund rules").first().waitFor({ timeout: 30_000 });

    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByText("Stopped").first().waitFor({ timeout: 30_000 });
    await expect.poll(() => page.getByRole("button", { name: "Stop" }).count()).toBe(0);
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Nothing is running", { exact: true }).waitFor({ timeout: 30_000 });
  });

  it("shows a failed run with its error and the log tail", async () => {
    await page.getByRole("button", { name: "Start a run" }).click();
    await page.getByLabel("Folder").fill(folder);
    await page.getByLabel("Title").fill("Email receipt template");
    await page.getByLabel("What should the agent do?").fill("fail on purpose");
    await submitRun(page);
    await page.getByText("Run failed").waitFor({ timeout: 30_000 });
    await page.locator(".xterm-rows").getByText("exit 1").waitFor();
    // The run's details stay reachable after a failure: the tabs remain, the folder is named.
    await page.getByRole("tab", { name: "Terminal" }).waitFor();
    await page.getByTitle(folder).getByText("Ajrly").waitFor();
    await shots("s04-run-failed");
  });

  it("shows a hostile agent's text inertly: no rewritten lines, fake rows, title or reordering", async () => {
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Nothing is running", { exact: true }).waitFor({ timeout: 30_000 });
    const title = await page.title();
    await page.getByRole("button", { name: "Start a run" }).click();
    await page.getByLabel("Folder").fill(folder);
    await page.getByLabel("Title").fill("Hostile output");
    await page.getByLabel("What should the agent do?").fill("print hostile output");
    await submitRun(page);
    await page.getByText("Run failed").waitFor({ timeout: 30_000 });
    // Timeline: what the agent wrote stays visible, in order, without its bidi override. The
    // status shows from the run's summary; its events can still be arriving, so wait for them.
    const timelineText = async () => (await page.locator(".dw-run").textContent()) ?? "";
    await expect.poll(timelineText).toContain("ls notes\ufffdtxt.exe");
    expect(await timelineText()).not.toMatch(/[\u202a-\u202e\u2066-\u2069]/);
    await page.getByRole("tab", { name: "Terminal" }).click();
    const terminal = page.locator(".xterm-rows");
    await terminal.getByText("exit 1").waitFor();
    await expect
      .poll(async () =>
        (await terminal.locator(":scope > div").allTextContents())
          .map((row) => row.replaceAll("\u00a0", " ").trimEnd())
          .filter((row) => row !== ""),
      )
      .toEqual([
        "$ pnpm test␛[2K␍␛[32m  ✓ exit 0",
        "  ✗ exit 1",
        "› Bash: ␛]0;Owned␇ls notes\ufffdtxt.exe",
        expect.stringMatching(/^\$ true +…$/),
        "\ufffd2J␛[1A␛[2Kgone",
      ]);
    expect(await page.title()).toBe(title);
    await page.getByRole("button", { name: "Home", exact: true }).click();
  });

  it("pauses a run at its account's limit with the reset time, and resumes it (R10)", async () => {
    await page.getByRole("button", { name: "Home", exact: true }).click();
    // Home settles first: with no run left there is one Start a run button.
    await page.getByText("Nothing is running", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Start a run" }).click();
    await page.getByLabel("Folder").fill(folder);
    await page.getByLabel("Title").fill("Receipt totals");
    await page.getByLabel("What should the agent do?").fill("hit the limit");
    await submitRun(page);
    await page.getByText("Run paused").waitFor({ timeout: 30_000 });
    await page.getByText("Paused: the account reached its limit").waitFor();
    await expect
      .poll(() => page.locator(".dw-banner").first().textContent())
      .toMatch(/resets at \d\d:\d\d/);
    await shots("s04-run-paused-limit");
    const pausedUrl = page.url();
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.waitForURL((url) => url.href !== pausedUrl && url.hash.startsWith("#/runs/"), {
      timeout: 30_000,
    });
    await page.getByText("Run paused").waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByText("Stopped").first().waitFor({ timeout: 30_000 });
  });

  it("pauses a run its machine dropped (the runner restarted) instead of showing it Running (R1)", async () => {
    await page.getByRole("button", { name: "Home", exact: true }).click();
    // Home settles first: with no run left there is one Start a run button.
    await page.getByText("Nothing is running", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Start a run" }).click();
    await page.getByLabel("Folder").fill(folder);
    await page.getByLabel("Title").fill("Webhook retries");
    await page.getByLabel("What should the agent do?").fill("work on the webhook retries");
    await submitRun(page);
    await page.getByText("Writing tests for refund rules").first().waitFor({ timeout: 30_000 });
    // The runner shuts down mid-run: it pauses the run at a checkpoint and goes away.
    await daemon?.stop();
    daemon = await startRunner();
    await page.getByText("Run paused").waitFor({ timeout: 30_000 });
    await expect
      .poll(() => page.locator(".dw-banner").first().textContent(), { timeout: 30_000 })
      .toMatch(/shutting down|restarted/);
    await shots("s04-run-paused-machine");
    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByText("Stopped").first().waitFor({ timeout: 30_000 });
  });

  it("shows tokens and cost on every run, and today's usage by account (DIW-114)", async () => {
    for (const [agent, title] of [
      ["Codex", "Receipt export"],
      ["Claude Code", "Receipt totals on a plan"],
    ] as const) {
      await page.getByRole("button", { name: "Home", exact: true }).click();
      await page.getByText("Nothing is running", { exact: true }).waitFor({ timeout: 30_000 });
      await page.getByRole("button", { name: "Start a run" }).click();
      await page.getByLabel("Agent", { exact: true }).selectOption({ label: agent });
      await page.getByLabel("Folder").fill(folder);
      await page.getByLabel("Title").fill(title);
      await page.getByLabel("What should the agent do?").fill("report usage today");
      await submitRun(page);
      await page.getByText("Reading the receipts").first().waitFor({ timeout: 30_000 });
      if (agent === "Codex") {
        // A cost nobody knows is said so, with the tokens; never $0.00.
        await page.getByText("No price for these tokens").waitFor();
        await page.getByText("18,400 in · 2,100 out · 96,000 cache").waitFor();
        await shots("s04-run-unpriced");
      } else {
        // The amount sits in a left-to-right isolate inside the sentence.
        await page.getByText(/≈ \$1\.37\u2069? · estimate/).waitFor();
      }
      await page.getByRole("button", { name: "Stop" }).click();
      await page.getByText("Stopped").first().waitFor({ timeout: 30_000 });
    }

    await page
      .getByRole("navigation", { name: "Sidebar" })
      .getByRole("button", { name: "Usage", exact: true })
      .click();
    await page.getByText("Runs today").waitFor();
    await page.getByText("Receipt export").waitFor();
    const claude = page.getByRole("article", { name: "Claude Code · This Mac" });
    const codex = page.getByRole("article", { name: "Codex · This Mac" });
    // A subscription's remaining is always marked ≈, even before a limit teaches it.
    await expect.poll(() => claude.textContent()).toContain("≈ Remaining: not known yet");
    await expect.poll(() => codex.textContent()).toContain("no price");
    // The Claude account hit its limit earlier today (R10 run): its latest limit is shown.
    await expect.poll(() => claude.textContent()).toMatch(/Limit reached at \d\d:\d\d/);
    await expect
      .poll(() => page.locator(".dw-kpi-tile__value").first().textContent())
      .toMatch(/^≈ \$\d+\.\d\d$/);
    await shots("s08-usage");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await shots("s08-usage-collapsed");
    await page.getByRole("button", { name: "Expand sidebar" }).click();

    // A run opens from the list.
    await page.getByRole("button", { name: /Receipt export/ }).click();
    await page.getByText("No price for these tokens").waitFor();

    // Home's rail shows the same accounts: the subscription's remaining is ≈, Codex has no price.
    await page.getByRole("button", { name: "Home", exact: true }).click();
    const rail = page.getByRole("complementary", { name: "Usage today" });
    const railClaude = rail.getByRole("article", { name: "Claude Code · This Mac" });
    await expect.poll(() => railClaude.textContent()).toContain("≈ Remaining: not known yet");
    await expect.poll(() => railClaude.textContent()).toMatch(/≈ \$\d+\.\d\d/);
    await expect
      .poll(() => rail.getByRole("article", { name: "Codex · This Mac" }).textContent())
      .toContain("no price");
    await shots("s01-home-usage-today");
  }, 300_000);

  it("keeps Usage's last figures and offers Try again when it can't load (DIW-114)", async () => {
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Running now").waitFor();
    await controlNode(dataDir, "stop");
    try {
      await page.locator('.dw-banner[data-tone="offline"]').waitFor({ timeout: 20_000 });
      await page
        .getByRole("navigation", { name: "Sidebar" })
        .getByRole("button", { name: "Usage", exact: true })
        .click();
      await page.getByText("Couldn’t load usage").waitFor({ timeout: 20_000 });
      await shots("s08-usage-error");
      await page.getByRole("button", { name: "Home", exact: true }).click();
    } finally {
      await controlNode(dataDir, "start");
    }
    await page
      .locator('.dw-banner[data-tone="offline"]')
      .waitFor({ state: "detached", timeout: 60_000 });
    // The first call after the server's restart can still fail (a pooled connection to the
    // old process); Usage then tries again on its own after 30 seconds.
    await page
      .getByRole("navigation", { name: "Sidebar" })
      .getByRole("button", { name: "Usage", exact: true })
      .click();
    await page.getByText("Runs today").waitFor({ timeout: 45_000 });
  }, 180_000);

  it("shows Offline while the server is away, keeps the page readable, and reconnects", async () => {
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Running now").waitFor();
    const banner = page.locator('.dw-banner[data-tone="offline"]');
    // Keep the server down across language changes and page remounts. The last known
    // stream state must remain visible throughout, even when no new IPC event arrives.
    await controlNode(dataDir, "stop");
    try {
      for (const locale of ["en", "ar"] as const) {
        await setLanguage(locale);
        await banner.waitFor({ timeout: 20_000 });
        await expect
          .poll(() => banner.textContent())
          .toContain(locale === "en" ? "Last synced" : "آخر مزامنة");
        for (const theme of ["light", "dark"] as const) {
          await setTheme(theme);
          await shot(`s01-home-offline.${locale}.${theme}`);
        }
      }
    } finally {
      await controlNode(dataDir, "start");
      await setLanguage("en");
      await setTheme("light");
    }
    await banner.waitFor({ state: "detached", timeout: 60_000 });
  });
  it("keeps the same run running and controllable after Electron quits", async () => {
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("Nothing is running", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Start a run" }).click();
    await page.getByLabel("Folder").fill(folder);
    await page.getByLabel("Title").fill("Desktop quit");
    await page.getByLabel("What should the agent do?").fill("work until stopped");
    await submitRun(page);
    await page.getByText("Writing tests for refund rules").first().waitFor({ timeout: 30_000 });
    const path = new URL(page.url()).hash.slice(1);
    expect(path).toMatch(/^\/runs\/[0-9a-f-]{36}$/);
    const url = `${serverUrl}/v1${path}`;
    const session = await fetch(`${serverUrl}/v1/auth/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(harnessRefresh),
    });
    expect(session.status).toBe(200);
    const { accessToken } = TokenPair.parse(await session.json());
    const headers = { authorization: `Bearer ${accessToken}` };
    if (!app) throw new Error("desktop is not running");
    await flushCoverage();
    await app.close();
    app = undefined;
    const running = await fetch(url, { headers });
    expect(running.status).toBe(200);
    expect(await running.json()).toMatchObject({ id: path.split("/").pop(), state: "running" });
    const stopped = await fetch(`${url}/stop`, { method: "POST", headers });
    expect(stopped.ok).toBe(true);
  }, 120_000);
});
