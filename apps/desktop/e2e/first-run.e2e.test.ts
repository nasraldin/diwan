import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, type Locator, type Page, _electron } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { DesktopApi } from "../src/main/api.js";
import { stopNode } from "../test/appnode.js";
import { emptyAppDataDir } from "../test/helpers.js";
import { collectRendererCoverage } from "../test/renderer-coverage.js";

/**
 * DIW-111 end to end on the real app: first run S12 from an empty data folder (A1 → B3b) in
 * both layouts, Sign in (Touch ID, password, wrong password, lock, recovery code), and the A2
 * server branch. Each state is saved in EN·Light, EN·Dark, AR·Light and AR·Dark under
 * e2e/screenshots/ (the PR compares them with the Figma frames), and the US-14 timings are
 * printed and checked. macOS only, like app.e2e.
 *
 * Passkeys: Touch ID needs the owner's signed build (docs/14 §5). Here the page's WebAuthn
 * calls go to Playwright's virtual authenticator (`context.credentials`: a real P-256 key per
 * passkey, clientDataJSON with the page's own origin), and the embedded server verifies them
 * for real (SimpleWebAuthn, RP ID `diwan.localhost`, origin `https://app.diwan.localhost`).
 */
// No trailing separator: on Windows a trailing backslash escapes the quote around the argument.
const APP_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const SHOTS = fileURLToPath(new URL("screenshots/", import.meta.url));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;
const RP_ID = "diwan.localhost";
/** Home's greeting: the shell is on screen. */
const HOME = /^Good (morning|afternoon|evening), Nasr\.$/;

interface AppWindow {
  app: DesktopApi;
  /** Test hook: holds `navigator.credentials.create/get` until released (B1b Waiting shots). */
  __assistantHold?: { release: () => void; failNext: boolean };
}

const OWNER = {
  fullName: "Nasr Aldin",
  email: "nasr@example.com",
  password: "correct horse battery staple",
};

interface Running {
  app: ElectronApplication;
  page: Page;
}

const running: ElectronApplication[] = [];
const coverage = new Map<ElectronApplication, () => Promise<void>>();

async function launch(dataDir: string): Promise<Running> {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [APP_DIR],
    env: { ...process.env, APP_DATA_DIR: dataDir, APP_RP_ID: RP_ID },
    // Under turbo verify the machine may still be finishing server/runner suites; 60 s was
    // cutting launches mid-boot. Match READY_MS busy-machine headroom.
    timeout: 60_000,
  });
  running.push(app);
  const page = await app.firstWindow();
  const saveCoverage = await collectRendererCoverage(page);
  if (saveCoverage !== undefined) coverage.set(app, saveCoverage);
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  // The virtual authenticator replaces navigator.credentials in this context's pages.
  // The page must have finished its first load before the authenticator goes in: reloading
  // after `firstWindow()` (as this did before) could land while a test already drives A1, which
  // then detached "Let’s start" under load (S2). `install()` covers the current page too, and
  // nothing touches navigator.credentials before B1b.
  await page.waitForLoadState("load");
  await app.context().credentials.install();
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

/** Quits the app and stops its isolated node so the next suite does not share the host. */
async function finish(app: ElectronApplication, dataDir: string): Promise<void> {
  try {
    await close(app);
  } finally {
    // Removing the unit mid-run reloads systemd and can cancel another suite's bring-up on Linux.
    // Global teardown uninstalls what remains.
    await stopNode(dataDir);
  }
}

async function shot(page: Page, name: string): Promise<void> {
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
  await page.screenshot({
    path: join(SHOTS, `${name}.jpg`),
    type: "jpeg",
    quality: 82,
    scale: "css",
  });
}

const pageDirection = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { dir: string } } }).document
        .documentElement.dir,
  );

async function setLanguage(page: Page, locale: "en" | "ar"): Promise<void> {
  const targetDir = locale === "ar" ? "rtl" : "ltr";
  if ((await pageDirection(page)) === targetDir) return;
  const radioName = locale === "en" ? "EN" : "عربي";
  // Sign in has the Language Switch (over a covered flow too); the flow's toolbar has the
  // globe Locale Menu; signed-in Home / AppShell moves Language into Settings (⌘,).
  const switcher = page.locator(".dw-language-switch").first();
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    await switcher.getByRole("radio", { name: radioName, exact: true }).click();
  } else if ((await page.locator(".dw-locale-menu").count()) > 0) {
    const menu = page.locator(".dw-locale-menu").first();
    await menu.locator(".dw-locale-menu__trigger").click();
    await menu
      .getByRole("menuitemradio", { name: locale === "en" ? /^English/u : /^العربية/u })
      .click();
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
  await expect.poll(() => pageDirection(page), { timeout: 10_000 }).toBe(targetDir);
}

/** Saves `name` in EN·Light, EN·Dark, AR·Light and AR·Dark, and returns to EN·Light. */
async function shots(page: Page, name: string): Promise<void> {
  for (const locale of ["en", "ar"] as const) {
    await setLanguage(page, locale);
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await shot(page, `${name}.${locale}.${theme}`);
    }
  }
  await setLanguage(page, "en");
  await page.emulateMedia({ colorScheme: "light" });
}

/**
 * Like `shots`, for a keyboard-focus state: switching the language clicks the switch, which
 * moves the focus, so after each switch the focus goes back to `target` with the keyboard
 * (Tab, so it shows as keyboard focus), and the theme changes without touching the page.
 */
/** Whether the element `target` finds matches a CSS selector now (`:focus`, `:focus-visible`). */
const matches = (target: Locator, selector: string): Promise<boolean> =>
  target.evaluate(
    (element: unknown, css: string) =>
      (element as { matches: (s: string) => boolean }).matches(css),
    selector,
  );

async function focusShots(page: Page, name: string, target: Locator): Promise<void> {
  const focusTarget = async () => {
    for (let step = 0; step < 12; step += 1) {
      await page.keyboard.press("Tab");
      if (await matches(target, ":focus")) {
        return;
      }
    }
    throw new Error(`${name}: the keyboard never reached the target`);
  };
  for (const locale of ["en", "ar"] as const) {
    await setLanguage(page, locale);
    await focusTarget();
    expect(await matches(target, ":focus-visible")).toBe(true);
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await shot(page, `${name}.${locale}.${theme}`);
    }
  }
  await setLanguage(page, "en");
  await page.emulateMedia({ colorScheme: "light" });
}

/** The quick replies of the conversation, by label. */
const reply = (page: Page, name: string | RegExp): Locator =>
  page.getByRole("group", { name: "Answers" }).getByRole("button", { name });
/** The conversation's rich panel on the right. */
const panel = (page: Page): Locator => page.locator("section.dw-chat-panel");
/** The conversation's messages. */
const log = (page: Page): Locator => page.getByRole("log");

/**
 * The owner step's Continue, once it is one: until the node on this Mac has started, the button
 * reads "Starting…" (`firstRun.owner.starting`) or stays disabled, and on a loaded machine that
 * takes longer than a click's default 30 s (DIW-1011). The budget is the startup's.
 */
async function continueOwner(scope: Locator, name: string | RegExp = "Continue"): Promise<void> {
  // Click waits for visible+enabled; Starting… uses a different accessible name until ready.
  await scope.getByRole("button", { name }).click({ timeout: 150_000 });
}

/** The ten recovery codes B1c shows, once they are there. */
async function recoveryCodes(page: Page): Promise<string[]> {
  const list = panel(page).locator("ol li");
  await list.nth(9).waitFor({ timeout: 60_000 });
  return (await list.allInnerTexts())
    .map((line) => /[0-9A-Z]{5}-[0-9A-Z]{5}/.exec(line)?.[0] ?? "")
    .filter((code) => code !== "");
}

/** Fills B1 in the Conversation panel (after the name) and creates the owner. */
async function createOwner(page: Page): Promise<void> {
  await panel(page).getByLabel("Email").fill(OWNER.email);
  await panel(page).getByLabel("Password", { exact: true }).fill(OWNER.password);
  await panel(page).getByLabel("Confirm password").fill(OWNER.password);
  await continueOwner(panel(page));
}

/** What the owner record on the server says now. */
const owner = (page: Page) =>
  bridge(page, async (app) => (await app.api.call("getOwner")).body) as Promise<
    Record<string, unknown>
  >;

/** B1's question: the flow is at B1 and the composer takes the name (not an A2 answer). */
async function atB1(page: Page): Promise<void> {
  await page.getByText("Now let’s set up your account. What’s your name?").waitFor({
    timeout: 300_000,
  });
}

async function say(page: Page, text: string): Promise<void> {
  const composer = page.getByRole("textbox", { name: "Message Diwan" });
  await composer.fill(text);
  await composer.press("Enter");
}

async function chooseLayout(page: Page, layout: "Conversation" | "Step by step"): Promise<void> {
  await page.getByRole("radio", { name: layout, exact: true }).click();
}

/**
 * Holds the page's next WebAuthn call until released, or makes it fail like a closed Touch ID
 * sheet (NotAllowedError). Test-only: wraps whatever `navigator.credentials` is now (the
 * virtual authenticator).
 */
async function holdWebAuthn(
  page: Page,
  method: "create" | "get",
  mode: "hold" | "fail",
): Promise<void> {
  await page.evaluate(
    ([which, how]) => {
      const scope = globalThis as unknown as AppWindow & {
        navigator: {
          credentials: Record<"create" | "get", (options: unknown) => Promise<unknown>>;
        };
        DOMException: new (message: string, name: string) => Error;
      };
      const credentials = scope.navigator.credentials;
      const original = credentials[which].bind(credentials);
      credentials[which] = async (options: unknown) => {
        credentials[which] = original;
        if (how === "fail") throw new scope.DOMException("closed", "NotAllowedError");
        await new Promise<void>((resolve) => {
          scope.__assistantHold = { release: resolve, failNext: false };
        });
        return original(options);
      };
    },
    [method, mode] as const,
  );
}

const release = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (globalThis as unknown as AppWindow).__assistantHold?.release();
  });

const bridge = <T>(page: Page, run: (app: DesktopApi) => Promise<T>): Promise<T> =>
  page.evaluate<T>(`(${run.toString()})(globalThis.app)`);

/** True when `element` has the focus (runs in the page; no DOM types in this tsconfig). */
const isFocused = (element: unknown): boolean =>
  element ===
  (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement;

/** Seconds since `from`, one decimal. */
const since = (from: number): number => Math.round((performance.now() - from) / 100) / 10;

describe("first run S12 (DIW-111)", () => {
  beforeAll(async () => {
    await mkdir(SHOTS, { recursive: true });
  });

  afterAll(async () => {
    await Promise.all(running.splice(0).map((app) => close(app)));
  });

  it("US-14: owner and workspace on this Mac in under 3 minutes, passkey added with a virtual authenticator (Conversation)", async () => {
    const dataDir = await emptyAppDataDir();
    const t0 = performance.now();
    const { app, page } = await launch(dataDir);
    try {
      const timings = {
        windowShown: since(t0),
        whereAnswered: 0,
        ownerCreated: 0,
        touchIdAdded: 0,
        aboutSaved: 0,
        workspaceCreated: 0,
      };

      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
      timings.whereAnswered = since(t0);
      await atB1(page);
      await say(page, OWNER.fullName);
      await panel(page).getByLabel("Email").fill(OWNER.email);
      await panel(page).getByLabel("Password", { exact: true }).fill(OWNER.password);
      await panel(page).getByLabel("Confirm password").fill(OWNER.password);
      await continueOwner(panel(page));
      await panel(page)
        .getByRole("button", { name: "Set up Touch ID" })
        .waitFor({ timeout: 150_000 });
      timings.ownerCreated = since(t0);
      await panel(page).getByRole("button", { name: "Set up Touch ID" }).click();
      await panel(page).getByLabel("I’ve saved my recovery codes somewhere safe").waitFor();
      timings.touchIdAdded = since(t0);
      await panel(page)
        .getByLabel("I’ve saved my recovery codes somewhere safe")
        .check({ force: true });
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await reply(page, "Sun–Thu, 9 to 6").click();
      // U1: the picked answer is the one saved (not the default it replaced).
      await reply(page, "Everything").click();
      await reply(page, "Home").waitFor();
      timings.aboutSaved = since(t0);
      await reply(page, "Home").click();
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await panel(page).getByRole("button", { name: "Create “Home”" }).click();
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
      timings.workspaceCreated = since(t0);

      const saved = await owner(page);
      expect(saved).toMatchObject({
        fullName: "Nasr Aldin",
        preferredName: "Nasr",
        email: OWNER.email,
        workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
        updatePreference: "everything",
      });
      expect((saved as { passkeys: unknown[] }).passkeys).toHaveLength(1);
      const workspaces = await bridge(
        page,
        async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
      );
      expect(workspaces).toMatchObject({
        workspaces: [
          { name: "Home", color: "tile/indigo", icon: "Home", defaultPresetId: "balanced" },
        ],
      });
      expect(await app.context().credentials.get({ rpId: RP_ID })).toHaveLength(1);

      console.info(`US-14 timings (s from launch): ${JSON.stringify(timings)}`);
      expect(timings.workspaceCreated).toBeLessThan(180);
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  it("resumes after a restart: B1 before the owner exists; then B1b, new codes at B1c until they are confirmed, B2 (U5); Sign in leads with the password without a passkey here (U9)", async () => {
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    try {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
      // Reach B1 and wait until the node is ready so a relaunch does not race install/start.
      // Budget matches LocalNode BRING_UP_MS (first start may download PostgreSQL).
      await atB1(page);
      await bridge(page, async (appBridge) => {
        const deadline = Date.now() + 360_000;
        for (;;) {
          const status = await appBridge.controlPlane.getStatus();
          if (status.phase === "ready" || status.phase === "degraded") return;
          if (status.phase === "failed") {
            throw new Error(status.error?.code ?? "control plane failed");
          }
          if (Date.now() > deadline) throw new Error("control plane not ready before quit");
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      });
      await close(app);

      // A2 was answered, no owner yet: back at B1 on this Mac.
      ({ app, page } = await launch(dataDir));
      await atB1(page);
      await say(page, OWNER.fullName);
      await createOwner(page);
      await panel(page)
        .getByRole("button", { name: "Set up Touch ID" })
        .waitFor({ timeout: 150_000 });
      // The main process wrote "created here" before B1b could show (R3-1): quitting at once
      // still resumes with the codes replaced, never as "set up on another device".
      const prefs = JSON.parse(await readFile(join(dataDir, "preferences.json"), "utf8")) as {
        firstRun: unknown;
      };
      expect(prefs.firstRun).toEqual({
        place: "this_mac",
        codesSaved: false,
        touchIdDecided: false,
        creating: false,
      });
      await close(app);

      // The owner exists; Touch ID was neither added nor skipped: B1b again. The transcript only
      // says what this window knows.
      ({ app, page } = await launch(dataDir));
      const setUp = panel(page).getByRole("button", { name: "Set up Touch ID" });
      await setUp.waitFor({ timeout: 300_000 });
      await log(page).getByText("Welcome back. Your owner account already exists").waitFor();
      expect(await log(page).innerText()).not.toMatch(/Touch ID is on|Nasr Aldin/u);
      await setUp.click();
      // The codes shown after B1 were never confirmed: B1c has new ones.
      const first = await recoveryCodes(page);
      expect(first).toHaveLength(10);
      await log(page).getByText("These are new codes.").waitFor();
      await close(app);

      // Touch ID added, codes still not confirmed: B1c again, with other new codes, and nothing
      // said about Touch ID (this window does not know whether it was added).
      ({ app, page } = await launch(dataDir));
      const second = await recoveryCodes(page);
      expect(second).toHaveLength(10);
      expect(second.filter((code) => first.includes(code))).toEqual([]);
      expect(await log(page).innerText()).not.toMatch(/Touch ID is on|sign in with your password/u);
      await panel(page)
        .getByLabel("I’ve saved my recovery codes somewhere safe")
        .check({ force: true });
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await reply(page, "Sun–Thu, 9 to 6").waitFor();
      await close(app);

      // Codes confirmed, no workspace yet: back at B2.
      ({ app, page } = await launch(dataDir));
      await reply(page, "Sun–Thu, 9 to 6").waitFor({ timeout: 300_000 });
      await close(app);

      // This Mac forgets its sign-in (and with it the passkey bound to it): Sign in leads with the
      // password, not Touch ID, then first run goes on at B2.
      await rm(join(dataDir, "session.bin"));
      ({ app, page } = await launch(dataDir));
      const password = page.getByLabel("Password", { exact: true });
      await password.waitFor({ timeout: 300_000 });
      expect(await page.getByRole("button", { name: "Sign in with Touch ID" }).count()).toBe(0);
      await password.fill(OWNER.password);
      await password.press("Enter");
      await reply(page, "Sun–Thu, 9 to 6").waitFor({ timeout: 60_000 });
    } finally {
      await finish(app, dataDir);
    }
  }, 600_000);

  it("covers the flow with Sign in when the session ends mid-flow; the flow is inert and resumes at its step (U4, UI-N1)", async () => {
    const dataDir = await emptyAppDataDir();
    const { app, page } = await launch(dataDir);
    try {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
      await atB1(page);
      await say(page, OWNER.fullName);
      await createOwner(page);
      await panel(page).getByRole("button", { name: "Skip for now" }).click({ timeout: 150_000 });
      await panel(page)
        .getByLabel("I’ve saved my recovery codes somewhere safe")
        .check({ force: true });
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await reply(page, "Sun–Thu, 9 to 6").waitFor();
      const composer = page.getByRole("textbox", { name: "Message Diwan" });
      await composer.focus();

      // A second device signs in and revokes this Mac: its session ends (stream closed 4401).
      const serverUrl = await page.evaluate(
        async () =>
          (await (globalThis as unknown as AppWindow).app.controlPlane.getStatus()).serverUrl ?? "",
      );
      const phone = (await (
        await fetch(`${serverUrl}/v1/auth/sign-in/password`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            password: OWNER.password,
            twoStepCode: null,
            device: { name: "Phone", platform: "ios", locale: "en" },
            credential: null,
          }),
        })
      ).json()) as { tokens: { accessToken: string }; device: { id: string } };
      const bearer = { authorization: `Bearer ${phone.tokens.accessToken}` };
      const { devices } = (await (
        await fetch(`${serverUrl}/v1/devices`, { headers: bearer })
      ).json()) as {
        devices: { id: string; name: string }[];
      };
      const mac = devices.find((device) => device.id !== phone.device.id);
      expect(mac).toBeDefined();
      const revoked = await fetch(`${serverUrl}/v1/devices/${mac?.id ?? ""}/revoke`, {
        method: "POST",
        headers: bearer,
      });
      expect(revoked.status).toBe(200);

      const dialog = page.getByRole("dialog", {
        name: "Sign in again to carry on setting up Diwan",
      });
      await dialog.waitFor({ timeout: 30_000 });
      // Focus is in the cover, and the flow underneath does not take keys.
      expect(
        await page.evaluate(() => {
          const doc = (
            globalThis as unknown as {
              document: { activeElement: { closest: (s: string) => unknown } | null };
            }
          ).document;
          return doc.activeElement?.closest("dialog, [role='dialog']") !== null;
        }),
      ).toBe(true);
      await page.keyboard.press("1");
      await page.keyboard.press("Meta+Enter");
      await expect.poll(() => page.locator(".dw-flow-host").getAttribute("inert")).not.toBeNull();
      await expect
        .poll(async () => {
          const owner = await fetch(`${serverUrl}/v1/owner`, { headers: bearer });
          return ((await owner.json()) as { workingHours: { days: number[] } }).workingHours.days;
        })
        .toEqual([7, 1, 2, 3, 4]);

      // Signing in again lifts the cover; the flow is still at B2.
      await dialog.getByLabel("Password", { exact: true }).fill(OWNER.password);
      await dialog.getByLabel("Password", { exact: true }).press("Enter");
      await dialog.waitFor({ state: "detached", timeout: 30_000 });
      await reply(page, "Sun–Thu, 9 to 6").waitFor();
      // Focus is back where it was before the cover, not on <body>.
      await expect.poll(() => composer.evaluate(isFocused)).toBe(true);
    } finally {
      await finish(app, dataDir);
    }
  }, 900_000);

  it("in Arabic from A1: an Arabic name, Arabic answers and the workspace «المنزل» (U10)", async () => {
    const dataDir = await emptyAppDataDir();
    const { app, page } = await launch(dataDir);
    try {
      await page.getByRole("button", { name: "Let’s start" }).waitFor();
      await setLanguage(page, "ar");
      await page.getByRole("button", { name: "لنبدأ" }).click();
      await page.getByRole("radio", { name: /على جهاز/u }).check({ force: true });
      // B1 has asked: the composer takes the name (not an A2 answer).
      // First serve may download PostgreSQL into the app's data folder.
      await page.getByText("لنُعِدّ حسابك الآن. ما اسمك؟").waitFor({ timeout: 300_000 });
      const composer = page.getByRole("textbox", { name: "رسالة إلى ديوان" });
      await composer.fill("نصر الدين");
      await composer.press("Enter");
      await panel(page).getByLabel("البريد الإلكتروني").fill(OWNER.email);
      await panel(page).getByLabel("كلمة المرور", { exact: true }).fill(OWNER.password);
      await panel(page).getByLabel("تأكيد كلمة المرور").fill(OWNER.password);
      await continueOwner(panel(page), "متابعة");
      const skip = panel(page).getByRole("button", { name: "ليس الآن" });
      await skip.waitFor({ timeout: 150_000 });
      await skip.click();
      await panel(page).getByLabel("حفظتُ رموز الاسترداد في مكان آمن").check({ force: true });
      await panel(page).getByRole("button", { name: "متابعة" }).click();
      const answers = (name: string | RegExp) =>
        page.getByRole("group", { name: "الإجابات" }).getByRole("button", { name });
      await answers(/الأحد/u).click();
      await answers("كل شيء").click();
      await answers("المنزل").click();
      await panel(page).getByRole("button", { name: "متابعة" }).click();
      // B3b: the suggested name follows the language until the owner writes their own.
      const create = panel(page).getByRole("button", { name: /إنشاء.*المنزل/u });
      await create.waitFor();
      await setLanguage(page, "en");
      await panel(page).getByRole("button", { name: "Create “Home”" }).waitFor();
      await setLanguage(page, "ar");
      await create.click();
      await page.getByRole("heading", { name: /نصر/u }).waitFor({ timeout: 30_000 });

      expect(await owner(page)).toMatchObject({
        fullName: "نصر الدين",
        preferredName: "نصر",
        updatePreference: "everything",
      });
      const workspaces = await bridge(
        page,
        async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
      );
      expect(workspaces).toMatchObject({ workspaces: [{ name: "المنزل" }] });
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  describe("Conversation, every state", () => {
    let app: ElectronApplication;
    let page: Page;
    let codes: string[] = [];
    let dataDir: string;

    beforeAll(async () => {
      dataDir = await emptyAppDataDir();
      ({ app, page } = await launch(dataDir));
    }, 300_000);

    // Quitting leaves the node running (DIW-975); uninstall so the next describe does not
    // share the host with this suite's Postgres.
    afterAll(async () => {
      await finish(app, dataDir);
    });

    it("A1 Welcome, both layouts", async () => {
      await page.getByRole("button", { name: "Let’s start" }).waitFor();
      expect(await page.title()).toBe("Diwan");
      await setLanguage(page, "ar");
      expect(await page.title()).toBe("ديوان");
      await setLanguage(page, "en");
      await shots(page, "s12-a1-conv");
      await focusShots(
        page,
        "s12-a1-conv-focus",
        page.getByRole("button", { name: /Let’s start|لنبدأ/u }),
      );
      await chooseLayout(page, "Step by step");
      await page.getByRole("button", { name: "Get started" }).waitFor();
      await shots(page, "s12-a1-step");
      await chooseLayout(page, "Conversation");
    });

    it("A2 Where Diwan runs: asking, answered On this Mac", async () => {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.getByRole("radio", { name: /On this Mac/ }).waitFor();
      await shots(page, "s12-a2-conv-asking");
      await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
      await page.getByRole("textbox", { name: "Message Diwan" }).waitFor();
      await shots(page, "s12-a2-conv-answered");
    });

    it("B1 Owner account: filling, weak password, breached password", async () => {
      await atB1(page);
      await say(page, OWNER.fullName);
      const form = panel(page);
      await form.getByLabel("Email").fill(OWNER.email);
      await form.getByLabel("Password", { exact: true }).fill("short");
      await form.getByLabel("Confirm password").fill("short");
      await form.getByLabel("Full name").focus();
      await shots(page, "s12-b1-conv-weak");
      await form.getByLabel("Password", { exact: true }).fill("password1234");
      await form.getByLabel("Confirm password").fill("password1234");
      // Breached is the server's answer: Continue is enabled once the embedded control plane
      // is ready (it shows "Diwan is starting…" until then), so wait for that state, then send.
      const send = form.getByRole("button", { name: "Continue" });
      await expect
        .poll(
          async () => (await send.getAttribute("aria-busy")) === null && (await send.isEnabled()),
          {
            timeout: 150_000,
          },
        )
        .toBe(true);
      await send.click();
      await form.getByText("This password has appeared in a data breach").waitFor();
      await shots(page, "s12-b1-conv-breached");
      await form.getByLabel("Password", { exact: true }).fill(OWNER.password);
      await form.getByLabel("Confirm password").fill(OWNER.password);
      await shots(page, "s12-b1-conv-filling");
      await continueOwner(form);
    });

    it("B1b Touch ID: offer, waiting, cancelled, then added", async () => {
      const setUp = panel(page).getByRole("button", { name: "Set up Touch ID" });
      await setUp.waitFor({ timeout: 60_000 });
      await shots(page, "s12-b1b-conv-offer");
      await holdWebAuthn(page, "create", "fail");
      await setUp.click();
      await panel(page).getByText("Touch ID isn’t set up").waitFor();
      await shots(page, "s12-b1b-conv-cancelled");
      await holdWebAuthn(page, "create", "hold");
      await panel(page)
        .getByRole("button", { name: /Try again|Set up Touch ID/ })
        .click();
      await panel(page)
        .getByRole("button", { name: /Touch the sensor/ })
        .waitFor();
      await shots(page, "s12-b1b-conv-waiting");
      await release(page);
      await panel(page).getByLabel("I’ve saved my recovery codes somewhere safe").waitFor();
    });

    it("B1c Recovery codes: not confirmed, saved", async () => {
      codes = (await panel(page).locator("ol li").allInnerTexts())
        .map((line) => /[0-9A-Z]{5}-[0-9A-Z]{5}/.exec(line)?.[0] ?? "")
        .filter((code) => code !== "");
      expect(codes).toHaveLength(10);
      await shots(page, "s12-b1c-conv-unsaved");
      await panel(page)
        .getByLabel("I’ve saved my recovery codes somewhere safe")
        .check({ force: true });
      await shots(page, "s12-b1c-conv-saved");
      await panel(page).getByRole("button", { name: "Continue" }).click();
    });

    it("B2 About you: working hours, how much to hear", async () => {
      await reply(page, "Sun–Thu, 9 to 6").waitFor();
      await shots(page, "s12-b2-conv-hours");
      await reply(page, "Sun–Thu, 9 to 6").click();
      await reply(page, "Balanced").waitFor();
      await shots(page, "s12-b2-conv-hear");
      // U1: the picked answer is the one saved.
      await reply(page, "Only what needs me").click();
      await reply(page, "Home").waitFor();
      expect(await owner(page)).toMatchObject({ updatePreference: "needs_me_only" });
    });

    it("B3 First workspace and B3b Agent freedom: naming, choosing, creating", async () => {
      await reply(page, "Home").waitFor();
      await shots(page, "s12-b3-conv-naming");
      await reply(page, "Home").click();
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await panel(page).getByRole("button", { name: "Create “Home”" }).waitFor();
      await shots(page, "s12-b3b-conv-choosing");
      await panel(page).getByRole("button", { name: "Create “Home”" }).click();
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
      await shots(page, "s12-done-home");
    });

    it("Sign in: Touch ID, waiting, password, wrong password and recovery code", async () => {
      await bridge(page, (appBridge) => appBridge.session.signOut());
      const touchId = page.getByRole("button", { name: "Sign in with Touch ID" });
      await touchId.waitFor();
      await page.getByRole("heading", { name: "Welcome back, Nasr" }).waitFor();
      await shots(page, "s12-signin-touchid");
      await holdWebAuthn(page, "get", "hold");
      await touchId.click();
      await page.getByRole("button", { name: /Touch the sensor/ }).waitFor();
      await shots(page, "s12-signin-waiting");
      await release(page);
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });

      // A restart keeps the device and the passkey: Touch ID again, after relaunching.
      const saved = await app.context().credentials.get({ rpId: RP_ID });
      await bridge(page, (app) => app.session.signOut());
      await close(app);
      ({ app, page } = await launch(dataDir));
      for (const credential of saved) {
        await app.context().credentials.create(credential.rpId, credential);
      }
      // The sign-in page may have painted before the virtual authenticator had the passkey;
      // reload so "Sign in with Touch ID" is offered.
      await page.reload();
      await page.getByRole("heading", { name: "Welcome back, Nasr" }).waitFor({ timeout: 300_000 });
      await page.getByRole("button", { name: "Sign in with Touch ID" }).click();
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
      await bridge(page, (app) => app.session.signOut());

      await page.getByRole("button", { name: "Use password" }).click();
      const password = page.getByLabel("Password", { exact: true });
      await password.fill("••••••••••••");
      await shots(page, "s12-signin-password");
      await password.fill("not the right password");
      await password.press("Enter");
      await page.getByText("That password isn’t right").waitFor();
      await shots(page, "s12-signin-wrong");

      await page.getByRole("button", { name: /Use a recovery code/ }).click();
      await page.getByLabel("Recovery code").fill(codes[0] ?? "");
      await shots(page, "s12-signin-recovery");
      await page.getByRole("button", { name: "Use code" }).click();
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
    }, 240_000);
  });

  describe("Step by step, every state", () => {
    let app: ElectronApplication;
    let page: Page;
    let dataDir: string;

    beforeAll(async () => {
      dataDir = await emptyAppDataDir();
      await writeFile(
        join(dataDir, "preferences.json"),
        JSON.stringify({ version: 1, locale: "en", connection: null, layout: "step-by-step" }),
      );
      ({ app, page } = await launch(dataDir));
    }, 300_000);

    afterAll(async () => {
      await finish(app, dataDir);
    });

    // Same budget as continueOwner: B1 waits for the node ("Diwan is starting…") before the
    // label is Continue again; 30 s was too short after a long Conversation suite on macOS CI.
    const next = (name: string | RegExp = "Continue") =>
      page.getByRole("button", { name }).click({ timeout: 150_000 });

    it("A2, B1, B1b, B1c, B2, B3, B3b", async () => {
      await page.getByRole("button", { name: "Get started" }).click();
      await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
      await shots(page, "s12-a2-step");
      await next();
      await page.getByLabel("Full name").fill(OWNER.fullName);
      await page.getByLabel("What should the app call you?").fill("Nasr");
      await page.getByLabel("Email").fill(OWNER.email);
      await page.getByLabel("Password", { exact: true }).fill("short");
      await page.getByLabel("Confirm password").fill("short");
      await page.getByLabel("Full name").focus();
      await shots(page, "s12-b1-step-weak");
      await page.getByLabel("Password", { exact: true }).fill("password1234");
      await page.getByLabel("Confirm password").fill("password1234");
      await next();
      await page
        .getByText("This password has appeared in a data breach")
        .waitFor({ timeout: 150_000 });
      await shots(page, "s12-b1-step-breached");
      await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
      await page.getByLabel("Confirm password").fill(OWNER.password);
      await shots(page, "s12-b1-step-filling");
      await next();

      const setUp = page.getByRole("button", { name: "Set up Touch ID" });
      await setUp.waitFor({ timeout: 60_000 });
      await shots(page, "s12-b1b-step-offer");
      await holdWebAuthn(page, "create", "fail");
      await expect.poll(() => setUp.isEnabled()).toBe(true);
      await setUp.click();
      await page.getByText("Touch ID isn’t set up").waitFor();
      await shots(page, "s12-b1b-step-cancelled");
      await holdWebAuthn(page, "create", "hold");
      await page.getByRole("button", { name: /Try again|Set up Touch ID/ }).click();
      await page.getByRole("button", { name: /Touch the sensor/ }).waitFor();
      await shots(page, "s12-b1b-step-waiting");
      await release(page);

      const saved = page.getByLabel("I’ve saved my recovery codes somewhere safe");
      await saved.waitFor();
      await shots(page, "s12-b1c-step-unsaved");
      await saved.check({ force: true });
      await shots(page, "s12-b1c-step-saved");
      await next();

      await page
        .getByRole("radio", { name: /Balanced/ })
        .first()
        .waitFor();
      await shots(page, "s12-b2-step");
      await next();

      // B3 holds the presets; Fine-tune actions opens B3b (Figma 53:23484).
      await page.getByRole("button", { name: "Create workspace" }).waitFor();
      await shots(page, "s12-b3-step");
      await next("Fine-tune actions");
      await page.getByRole("heading", { name: "How much freedom do agents get?" }).waitFor();
      await shots(page, "s12-b3b-step");
      await next(/^Create “/u);
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
    }, 300_000);

    it("locks the owner after five failed passwords on a fresh sign-in budget", async () => {
      await bridge(page, (appBridge) => appBridge.session.signOut());

      await page.getByRole("button", { name: "Use password" }).click();
      // Each attempt waits for its answer (typing clears the last error): a click while one is
      // still with the server is ignored, and would not count towards the lock. Argon2 under
      // host load can exceed 30 s; the session client allows 90 s for password work.
      const wrong = page.getByText("That password isn’t right");
      const locked = page.getByText("Too many attempts");
      const submit = page.getByRole("button", { name: "Sign in", exact: true });
      for (let attempt = 0; attempt < 5 && !(await locked.isVisible()); attempt += 1) {
        const field = page.getByLabel("Password", { exact: true });
        await field.fill(`wrong password ${String(attempt)}`);
        expect(await wrong.isVisible()).toBe(false);
        await submit.click();
        await wrong.or(locked).waitFor({ timeout: 90_000 });
      }
      await locked.waitFor();
      await shots(page, "s12-signin-locked");
    }, 240_000);
  });

  describe("A2 On my server (both layouts)", () => {
    let app: ElectronApplication;
    let page: Page;
    let dataDir: string;
    let silent: Server;
    /** A port nothing listens on (bound, then closed). */
    let closed: Server;
    let appServer: Server;
    let ownerExists = false;

    beforeAll(async () => {
      // A server that accepts and never answers: Checking stays on screen.
      silent = createServer(() => undefined).listen(0, "127.0.0.1");
      closed = createServer().listen(0, "127.0.0.1");
      await new Promise((resolve) => closed.once("listening", resolve));
      const closedAddress = closed.address();
      await new Promise((resolve) => closed.close(resolve));
      closed.address = () => closedAddress;
      // A Diwan server as the contracts describe it (health, auth status), for Reachable and
      // Owner already exists. Creating the owner on a real server is covered by DIW-115.
      appServer = createServer((request, response) => {
        response.setHeader("content-type", "application/json");
        if (request.url === "/v1/health") {
          response.end(JSON.stringify({ status: "ok", database: "up", version: "0.1.0" }));
        } else if (request.url === "/v1/auth/status") {
          response.end(JSON.stringify({ ownerExists, setupCodeRequired: !ownerExists }));
        } else {
          response.statusCode = 404;
          response.end(JSON.stringify({ code: "not_found", issues: [], retryAfterSeconds: null }));
        }
      }).listen(0, "127.0.0.1");
      dataDir = await emptyAppDataDir();
      ({ app, page } = await launch(dataDir));
    }, 300_000);

    afterAll(async () => {
      silent.close();
      appServer.close();
      await finish(app, dataDir);
    });

    const url = (server: Server) =>
      `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;

    it("Conversation: checking, unreachable, reachable, owner already exists", async () => {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.getByRole("radio", { name: /On my server/ }).check({ force: true });
      await say(page, url(silent));
      await page.getByText("Checking connection…").waitFor();
      await shots(page, "s12-a2-server-conv-checking");
      // Unreachable from a port known to be closed: refused at once, no timeout to wait out.
      await say(page, url(closed));
      await page.getByText(/Can’t reach this address/).waitFor();
      await shots(page, "s12-a2-server-conv-unreachable");
      await say(page, url(appServer));
      await page.getByText("Connected · no owner yet").waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-conv-reachable");
      ownerExists = true;
      await say(page, url(appServer));
      await page.getByText("This server already has an owner").waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-conv-taken");
    }, 240_000);

    it("Step by step: checking, unreachable, reachable, owner already exists", async () => {
      ownerExists = false;
      await chooseLayout(page, "Step by step");
      const field = page.getByRole("textbox", { name: /address|URL/i });
      await field.fill(url(silent));
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText("Checking connection…").waitFor();
      await shots(page, "s12-a2-server-step-checking");
      await field.fill(url(closed));
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText(/Can’t reach this address/).waitFor();
      await shots(page, "s12-a2-server-step-unreachable");
      await field.fill(url(appServer));
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText("Connected · no owner yet").waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-step-reachable");
      ownerExists = true;
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText("This server already has an owner").waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-step-taken");
    }, 240_000);
  });
});
