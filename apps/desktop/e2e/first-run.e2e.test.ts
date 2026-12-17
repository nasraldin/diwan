import { execFile, execFileSync, spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { CreateOwnerResult, RunnerList, TotpEnrolment } from "@diwan/contracts";
import { catalogs } from "@diwan/i18n";
import { type ElectronApplication, type Locator, type Page, _electron } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ControlPlaneStatus, DesktopApi } from "../src/main/api.js";
import { CONTROL_PLANE_CHANNELS } from "../src/main/channels.js";
import { appnodeBinary, controlNode, releaseNodeFixture } from "../test/appnode.js";
import { emptyAppDataDir, eventually } from "../test/helpers.js";
import { type RendererCoverage, collectRendererCoverage } from "../test/renderer-coverage.js";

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
const coverage = new Map<ElectronApplication, RendererCoverage>();

async function launch(dataDir: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [APP_DIR],
    env: { ...process.env, APP_DATA_DIR: dataDir, APP_RP_ID: RP_ID },
    timeout: 60_000,
  });
  running.push(app);
  const page = await app.firstWindow();
  const capture = await collectRendererCoverage(page);
  if (capture !== undefined) coverage.set(app, capture);
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  await page.waitForLoadState("load");
  await app.context().credentials.install();
  return { app, page };
}

async function close(app: ElectronApplication): Promise<void> {
  try {
    const capture = coverage.get(app);
    coverage.delete(app);
    await capture?.stop();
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
    await releaseNodeFixture(dataDir);
  }
}

async function waitNodeReady(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const api = (globalThis as unknown as AppWindow).app;
    const deadline = Date.now() + 300_000;
    for (;;) {
      const status = await api.controlPlane.getStatus();
      if ((status.phase === "ready" || status.phase === "degraded") && status.serverUrl !== null)
        return status.serverUrl;
      if (status.phase === "failed") {
        throw new Error(status.error?.code ?? "control plane failed");
      }
      if (Date.now() > deadline) throw new Error("control plane not ready in time");
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  });
}

async function setLanguage(page: Page, locale: "en" | "ar"): Promise<void> {
  const trigger = page.locator(".dw-locale-menu__trigger").first();
  await trigger.click();
  await page
    .locator('.dw-locale-menu [role="menuitemradio"]')
    .nth(locale === "en" ? 0 : 1)
    .click();
  await expect
    .poll(() => page.locator("html").getAttribute("dir"))
    .toBe(locale === "en" ? "ltr" : "rtl");
}

async function captureFirstHome(page: Page, locale: "en" | "ar"): Promise<void> {
  const folder = fileURLToPath(new URL("./screenshots/", import.meta.url));
  await mkdir(folder, { recursive: true });
  await page.emulateMedia({ colorScheme: "light" });
  await page
    .locator('section[aria-labelledby="needs-you"] .dw-empty-state')
    .waitFor({ timeout: 30_000 });
  await page.screenshot({
    path: join(folder, `s12-done-home.${locale}.light.jpg`),
    animations: "disabled",
    type: "jpeg",
  });
}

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

const bridge = <T>(page: Page, run: (app: DesktopApi) => Promise<T>): Promise<T> =>
  page.evaluate<T>(`(${run.toString()})(globalThis.app)`);

async function checkRemoteSetupBeforeEnrollment(page: Page): Promise<void> {
  const copy = catalogs.en;
  await page.evaluate(() => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = "#/overview";
  });
  const checklist = page.locator(".dw-setup");
  await checklist.getByText(copy["setup.machine.server"], { exact: true }).waitFor();
  expect(
    await checklist.getByRole("button", { name: copy["setup.machine.setUp"], exact: true }).count(),
  ).toBe(0);
  await checklist.getByRole("button", { name: copy["machines.addMachine"], exact: true }).click();
  const dialog = page.getByRole("dialog", { name: copy["machines.addMachine"], exact: true });
  await dialog.getByText(copy["setup.addMachine.waiting"], { exact: true }).waitFor();
  await dialog
    .getByRole("button", { name: copy["common.close"], exact: true })
    .filter({ hasText: copy["common.close"] })
    .click();
  await dialog.waitFor({ state: "hidden" });
  const runners = RunnerList.parse(
    await bridge(page, async (app) => (await app.api.call("listRunners")).body),
  );
  expect(runners.runners).toEqual([]);
}

async function enrollMachineFromDesktop(
  page: Page,
  dataDir: string,
  serverUrl: string,
): Promise<void> {
  const copy = catalogs.en;
  const name = "Enrollment test runner";
  const machineHome = await mkdtemp(join(dataDir, "machine-enrollment-"));
  await page.evaluate(() => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = "#/machines";
  });
  const table = page.getByRole("table", { name: copy["shell.machines"], includeHidden: true });
  const row = table.getByRole("row", { includeHidden: true }).filter({ hasText: name });
  expect(await row.count()).toBe(0);
  await page
    .locator(".dw-installation-heading")
    .getByRole("button", { name: copy["machines.addMachine"], exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: copy["machines.addMachine"], exact: true });
  const waiting = dialog.getByText(copy["setup.addMachine.waiting"], { exact: true });
  await waiting.waitFor();
  const code = dialog.locator(".dw-add-machine__code");
  const token = await code.locator("code").innerText();
  await code.getByRole("button", { name: copy["setup.addMachine.copy"], exact: true }).click();
  await code.getByRole("button", { name: copy["firstRun.codes.copied"] }).waitFor();
  const enrollment = [
    "runner",
    "enroll",
    "--server",
    serverUrl,
    "--token",
    token,
    "--home",
    machineHome,
    "--name",
    name,
    "--key-store",
    "file",
  ];
  const enrolled = await new Promise<boolean>((resolve) => {
    execFile(appnodeBinary(), enrollment, { timeout: 60_000, windowsHide: true }, (error) => {
      // The CLI's error includes its arguments. Keep the one-time code out of the test log.
      resolve(error === null);
    });
  });
  if (!enrolled) throw new Error("The native runner could not enrol");

  const list = async () =>
    RunnerList.parse(await bridge(page, async (app) => (await app.api.call("listRunners")).body))
      .runners;
  // Registration creates a row before the runner opens the authenticated channel.
  await row.getByText(copy["runner.state.offline"], { exact: true }).waitFor();
  expect(await waiting.isVisible()).toBe(true);
  expect(await code.isVisible()).toBe(false);
  const registered = (await list()).find((runner) => runner.name === name);
  if (registered === undefined) throw new Error("The node did not list the enrolled runner");

  const daemon = spawn(
    appnodeBinary(),
    ["runner", "start", "--home", machineHome, "--max-concurrency", "1"],
    { stdio: "ignore", windowsHide: true },
  );
  const exited = new Promise<void>((resolve) => {
    daemon.once("error", () => {
      resolve();
    });
    daemon.once("close", () => {
      resolve();
    });
  });
  try {
    await Promise.race([
      dialog
        .getByText(copy["setup.addMachine.connected"].replace("{name}", name), { exact: true })
        .waitFor(),
      exited.then(() => {
        throw new Error("The native runner exited before connecting");
      }),
    ]);
    await dialog.getByRole("button", { name: copy["common.done"], exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await row.getByText(copy["runner.state.online"], { exact: true }).waitFor();
    expect((await list()).find(({ id }) => id === registered.id)).toMatchObject({
      name,
      state: "online",
      maxConcurrency: 1,
    });
  } finally {
    daemon.kill();
    await exited;
  }

  await page.evaluate(() => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = "#/overview";
  });
  const machines = page.locator(".dw-setup .dw-checklist-item").filter({
    has: page.getByText(copy["setup.machines.title"], { exact: true }),
  });
  await machines.getByRole("button", { name: copy["setup.change"], exact: true }).click();
  await machines
    .getByText(copy["setup.machines.offlineTitle"].replace("{name}", name), { exact: true })
    .waitFor();
  await machines.getByRole("button", { name: copy["setup.machines.add"], exact: true }).waitFor();
}

async function provisionOwnerAndWorkspace(
  page: Page,
): Promise<{ serverUrl: string; recoveryCode: string; accessToken: string }> {
  await page.evaluate(() => (globalThis as unknown as AppWindow).app.connection.useThisMac());
  const serverUrl = await waitNodeReady(page);
  const created = await fetch(`${serverUrl}/v1/owner`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...OWNER, setupCode: null }),
  });
  expect(created.status).toBe(201);
  const createdJson = CreateOwnerResult.parse(await created.json());
  const recoveryCode = createdJson.recoveryCodes.codes[0];
  if (recoveryCode === undefined) throw new Error("The node did not issue a recovery code");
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
  return { serverUrl, recoveryCode, accessToken: createdJson.tokens.accessToken };
}

/** Generates a code for the temporary authenticator enrolled by the test. */
function authenticatorCode(secret: string, step: number): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes: number[] = [];
  let value = 0;
  let bits = 0;
  for (const digit of secret) {
    value = (value << 5) | alphabet.indexOf(digit);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = digest.readUInt8(digest.length - 1) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fff_ffff) % 1_000_000).padStart(6, "0");
}

/** True when `element` has the focus (runs in the page; no DOM types in this tsconfig). */
const isFocused = (element: unknown): boolean =>
  element ===
  (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement;

/** Seconds since `from`, one decimal. */
const since = (from: number): number => Math.round((performance.now() - from) / 100) / 10;

describe("first run & sign-in", () => {
  afterAll(async () => {
    await Promise.all(running.splice(0).map((app) => close(app).catch(() => undefined)));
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
      await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
      timings.whereAnswered = since(t0);
      await atB1(page);
      await say(page, OWNER.fullName);
      await waitNodeReady(page);
      const progress = page.getByRole("progressbar", { name: "Ready on this Mac" });
      await expect.poll(() => progress.getAttribute("value")).toBe("100");
      const email = panel(page).getByLabel("Email");
      const password = panel(page).getByLabel("Password", { exact: true });
      const confirmation = panel(page).getByLabel("Confirm password");
      await email.fill(OWNER.email);
      await email.press("Enter");
      await expect.poll(() => password.evaluate(isFocused)).toBe(true);
      await password.fill(OWNER.password);
      await password.press("Enter");
      await expect.poll(() => confirmation.evaluate(isFocused)).toBe(true);
      await confirmation.fill(OWNER.password);
      await confirmation.press("Enter");
      await panel(page)
        .getByRole("button", { name: "Set up Touch ID" })
        .waitFor({ timeout: 150_000 });
      timings.ownerCreated = since(t0);
      await panel(page).getByRole("button", { name: "Set up Touch ID" }).click();
      await panel(page).getByLabel("I’ve saved my recovery codes somewhere safe").waitFor();
      timings.touchIdAdded = since(t0);
      await panel(page)
        .getByText("I’ve saved my recovery codes somewhere safe", { exact: true })
        .click();
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await reply(page, "Sun–Thu, 9 to 6").click();
      // U1: the picked answer is the one saved (not the default it replaced).
      await reply(page, "Everything").click();
      await reply(page, "Home").waitFor();
      timings.aboutSaved = since(t0);
      await reply(page, "Home").click();
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await panel(page).getByRole("button", { name: "Create “Home”" }).click();
      await page.locator(".dw-app").waitFor({ timeout: 30_000 });
      timings.workspaceCreated = since(t0);
      await captureFirstHome(page, "en");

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

      await page.locator("button.dw-account-row").click();
      await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
      const touchId = page.getByRole("button", { name: "Sign in with Touch ID", exact: true });
      await touchId.waitFor();
      await expect.poll(() => page.locator(".dw-app").count()).toBe(0);
      await touchId.click();
      await page.locator(".dw-app").waitFor({ timeout: 30_000 });
      expect(await owner(page)).toMatchObject({ email: OWNER.email, preferredName: "Nasr" });
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  it("completes step-by-step setup with custom working days and a supervised workspace", async () => {
    const dataDir = await emptyAppDataDir();
    const { app, page } = await launch(dataDir);
    const form = page.locator("form.dw-fr-page");
    const next = form.getByRole("button", { name: "Continue", exact: true });
    try {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await chooseLayout(page, "Step by step");
      await next.click();
      const serverUrl = await waitNodeReady(page);

      await form.getByLabel("Full name").fill(OWNER.fullName);
      await form.getByLabel("What should the app call you?").fill("Release engineer");
      await form.getByLabel("Email").fill(OWNER.email);
      const password = form.getByLabel("Password", { exact: true });
      await password.fill("short");
      await password.press("Tab");
      const passwordError = form.getByText(
        "Use at least 12 characters. A short phrase works well",
        {
          exact: true,
        },
      );
      const strength = form.locator(".dw-password-strength");
      const errorId = await passwordError.getAttribute("id");
      const strengthId = await strength.getAttribute("id");
      expect(errorId).toBeTruthy();
      expect(strengthId).toBeTruthy();
      expect((await password.getAttribute("aria-describedby"))?.split(" ")).toEqual([
        errorId,
        strengthId,
      ]);
      await password.fill(OWNER.password);
      await passwordError.waitFor({ state: "hidden" });
      expect(await password.getAttribute("aria-describedby")).toBe(strengthId);
      const confirmation = form.getByLabel("Confirm password");
      await password.press("Enter");
      await expect.poll(() => confirmation.evaluate(isFocused)).toBe(true);
      await confirmation.fill("these passwords differ");
      await expect.poll(() => next.isEnabled()).toBe(false);

      // This is a public fixture from the Go node's bundled breach list.
      const listedPassword = "q1w2e3r4t5y6";
      await password.fill(listedPassword);
      await confirmation.fill(listedPassword);
      await expect.poll(() => next.isEnabled()).toBe(true);
      await confirmation.press("Enter");
      const breached = form.getByText(
        "This password has appeared in a data breach. Choose another one",
        {
          exact: true,
        },
      );
      await breached.waitFor();
      expect(await password.getAttribute("aria-invalid")).toBe("true");
      const auth = await fetch(`${serverUrl}/v1/auth/status`);
      expect(await auth.json()).toMatchObject({ ownerExists: false });

      await password.fill(OWNER.password);
      await confirmation.fill(OWNER.password);
      await expect.poll(() => next.isEnabled()).toBe(true);
      await confirmation.press("Enter");

      await form.getByRole("button", { name: "Skip for now", exact: true }).click();
      await form.locator(".dw-recovery-codes__list > li").nth(9).waitFor();
      await expect.poll(() => next.isEnabled()).toBe(false);
      await form.getByText("I’ve saved my recovery codes somewhere safe", { exact: true }).click();
      await next.click();

      const timezone = form.getByRole("combobox", { name: "Timezone", exact: true });
      const zones = form.getByRole("listbox", { name: "World timezones" });
      await timezone.fill("UTC+00:00");
      await zones.getByRole("option", { name: "UTC UTC+00:00", exact: true }).click();
      await zones.waitFor({ state: "hidden" });
      expect(await timezone.inputValue()).toBe("UTC");
      await timezone.fill("no timezone by this name");
      await zones.getByText("No matching timezones", { exact: true }).waitFor();
      await timezone.press("Escape");
      await zones.waitFor({ state: "hidden" });
      expect(await timezone.evaluate(isFocused)).toBe(true);
      await timezone.press("ArrowDown");
      const options = zones.getByRole("option");
      await options.first().waitFor();
      await timezone.press("ArrowDown");
      const nextOption = await options.nth(1).getAttribute("id");
      expect(nextOption).toBeTruthy();
      await expect.poll(() => timezone.getAttribute("aria-activedescendant")).toBe(nextOption);
      // Opening or scrolling the menu can move an option under a stationary mouse.
      await options.first().dispatchEvent("mouseover");
      expect(await timezone.getAttribute("aria-activedescendant")).toBe(nextOption);
      await timezone.press("ArrowUp");
      const firstOption = await options.first().getAttribute("id");
      await expect.poll(() => timezone.getAttribute("aria-activedescendant")).toBe(firstOption);
      await options.nth(1).hover();
      await expect.poll(() => timezone.getAttribute("aria-activedescendant")).toBe(nextOption);
      await timezone.fill("Tokyo");
      await zones.getByRole("option", { name: /Asia\/Tokyo/u }).waitFor();
      await timezone.press("Enter");
      await zones.waitFor({ state: "hidden" });
      expect(await timezone.inputValue()).toBe("Asia/Tokyo");

      await form.getByText("Custom", { exact: true }).click();
      const customDays = form.getByRole("group", { name: "Days you work" });
      for (const day of ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]) {
        await customDays.getByRole("button", { name: `Remove ${day}`, exact: true }).click();
      }
      await form.getByRole("alert").getByText("Pick at least one day", { exact: true }).waitFor();
      await expect.poll(() => next.isEnabled()).toBe(false);
      await customDays.getByRole("button", { name: "Tue", exact: true }).click();
      await customDays.getByRole("button", { name: "Thu", exact: true }).click();
      const start = form.getByLabel("Start", { exact: true });
      const end = form.getByLabel("End", { exact: true });
      await start.fill("");
      await expect.poll(() => next.isEnabled()).toBe(false);
      await start.press("Enter");
      await expect.poll(() => end.evaluate(isFocused)).toBe(true);
      await start.fill("09:00");
      await form.getByText("Only what needs me", { exact: true }).click();
      await expect.poll(() => next.isEnabled()).toBe(true);
      await end.press("Enter");

      const name = form.getByLabel("Workspace name");
      const saveError = form.locator('[data-step="about"]').getByRole("alert");
      await eventually(async () => {
        if (await saveError.isVisible()) {
          throw new Error(`Saving the working week failed: ${await saveError.innerText()}`);
        }
        return name.isVisible();
      });
      await name.fill("   ");
      const fineTune = form.getByRole("button", { name: "Fine-tune actions" });
      await expect.poll(() => fineTune.isEnabled()).toBe(false);
      await name.fill("Release engineering");
      await fineTune.click();
      const freedom = form.getByRole("heading", { name: "How much freedom do agents get?" });
      await freedom.waitFor();
      await freedom.press("1");
      const supervised = form.locator('input[value="supervised"]');
      await expect.poll(() => supervised.isChecked()).toBe(true);
      await form.getByRole("button", { name: "Reset to Balanced" }).click();
      await expect.poll(() => form.locator('input[value="balanced"]').isChecked()).toBe(true);
      await freedom.press("1");
      await form.getByRole("button", { name: "Create “Release engineering”" }).click();
      await page.locator(".dw-app").waitFor({ timeout: 30_000 });

      expect(await owner(page)).toMatchObject({
        preferredName: "Release engineer",
        timezone: "Asia/Tokyo",
        workingHours: { days: [2, 4], start: "09:00", end: "18:00" },
        updatePreference: "needs_me_only",
      });
      const workspaces = await bridge(
        page,
        async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
      );
      expect(workspaces).toMatchObject({
        workspaces: [{ name: "Release engineering", defaultPresetId: "supervised" }],
      });
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  it("finishes deferred onboarding after repairing the real local node configuration", async () => {
    const dataDir = await emptyAppDataDir();
    const program = join(dataDir, "node", "program");
    const config = join(program, "node.json");
    const rejectedConfig = "an incomplete node configuration\n";
    await mkdir(program, { recursive: true, mode: 0o700 });
    await writeFile(config, rejectedConfig, { mode: 0o600 });
    const { app, page } = await launch(dataDir);
    try {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
      await atB1(page);
      const retry = page
        .locator(".dw-flow__service")
        .getByRole("button", { name: "Try again", exact: true });
      await retry.waitFor({ timeout: 90_000 });
      const failed = await bridge(page, (appBridge) => appBridge.controlPlane.getStatus());
      expect(failed.phase).toBe("failed");
      expect(await readFile(config, "utf8")).toBe(rejectedConfig);

      await say(page, OWNER.fullName);
      await createOwner(page);
      await reply(page, "Sun–Thu, 9 to 6").click();
      await reply(page, "Everything").click();
      await reply(page, "Home").click();
      await panel(page).getByRole("button", { name: "Continue", exact: true }).click();
      const create = panel(page).getByRole("button", { name: "Create “Home”" });
      await create.click();
      await page.getByText(/is still starting on this Mac/).waitFor();

      await rename(config, join(program, "node.json.previous"));
      await retry.click();
      const address = await waitNodeReady(page);
      const health = await fetch(new URL("/v1/health", address));
      expect(await health.json()).toMatchObject({ status: "ok", database: "up" });
      expect(await readFile(join(program, "node.json.previous"), "utf8")).toBe(rejectedConfig);

      await create.click();
      await panel(page).getByRole("button", { name: "Skip for now" }).click();
      expect(await recoveryCodes(page)).toHaveLength(10);
      await panel(page)
        .getByText("I’ve saved my recovery codes somewhere safe", { exact: true })
        .click();
      await panel(page).getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator(".dw-app").waitFor();
      expect(await owner(page)).toMatchObject({
        email: OWNER.email,
        updatePreference: "everything",
      });
      const workspaces = await bridge(
        page,
        async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
      );
      expect(workspaces).toMatchObject({ workspaces: [{ name: "Home" }] });
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  it("recovers a workspace that the node already created and keeps its saved settings", async () => {
    const dataDir = await emptyAppDataDir();
    const { app, page } = await launch(dataDir);
    try {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
      await atB1(page);
      await say(page, OWNER.fullName);
      await waitNodeReady(page);
      await createOwner(page);
      await panel(page).getByRole("button", { name: "Skip for now" }).click();
      await panel(page)
        .getByText("I’ve saved my recovery codes somewhere safe", { exact: true })
        .click();
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await reply(page, "Sun–Thu, 9 to 6").click();
      await reply(page, "Everything").click();
      await reply(page, "Home").click();
      await panel(page).getByRole("button", { name: "Continue" }).click();
      const create = panel(page).getByRole("button", { name: "Create “Home”" });
      await create.waitFor();

      // The node accepts the first request before the wizard submits again.
      const original = await bridge(
        page,
        async (appBridge) =>
          (
            await appBridge.api.call("createWorkspace", {
              body: {
                name: "home",
                color: "tile/blue",
                icon: "Home",
                defaultPresetId: "supervised",
              },
            })
          ).body,
      );
      expect(original).toMatchObject({
        name: "home",
        color: "tile/blue",
        defaultPresetId: "supervised",
      });

      await create.click();
      await page.locator(".dw-app").waitFor({ state: "visible", timeout: 30_000 });
      const saved = await bridge(
        page,
        async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
      );
      expect(saved).toEqual({ workspaces: [original] });
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  it("checks local machine enrollment from the checklist using the current user's permissions", async () => {
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    const copy = catalogs.en;
    try {
      const { serverUrl, accessToken } = await provisionOwnerAndWorkspace(page);
      await close(app);
      ({ app, page } = await launch(dataDir));
      const password = page.locator('input[type="password"]');
      await password.fill(OWNER.password);
      await password.press("Enter");
      await page.locator(".dw-app").waitFor();
      await page.evaluate(() => {
        (globalThis as unknown as { location: { hash: string } }).location.hash = "#/overview";
      });

      const runners = async () => {
        const response = await fetch(`${serverUrl}/v1/runners`, {
          headers: { authorization: `Bearer ${accessToken}` },
        });
        expect(response.status).toBe(200);
        return RunnerList.parse(await response.json()).runners;
      };
      const home = join(dataDir, "checklist-runner");
      const invalidHome = join(dataDir, "not-a-runner-folder");
      await writeFile(invalidHome, "A regular file cannot hold the runner's database.");
      const picker = await app.evaluateHandle(
        ({ dialog }, [home, invalidHome]) => {
          const original = Reflect.getOwnPropertyDescriptor(dialog, "showOpenDialog");
          let calls = 0;
          dialog.showOpenDialog = () => {
            calls += 1;
            if (calls === 1) return Promise.resolve({ canceled: true, filePaths: [] });
            return Promise.resolve({
              canceled: false,
              filePaths: [calls === 2 ? invalidHome : home],
            });
          };
          return {
            calls: () => calls,
            restore: () => {
              if (original === undefined) Reflect.deleteProperty(dialog, "showOpenDialog");
              else Reflect.defineProperty(dialog, "showOpenDialog", original);
            },
          };
        },
        [home, invalidHome] as const,
      );
      let machineId: string | undefined;
      try {
        const checklist = page.locator(".dw-setup");
        const setUp = checklist.getByRole("button", {
          name: copy["setup.machine.setUp"],
          exact: true,
        });
        await setUp.click();
        await expect.poll(() => picker.evaluate(({ calls }) => calls())).toBe(1);
        await expect.poll(() => setUp.isEnabled()).toBe(true);
        expect(await runners()).toEqual([]);

        await setUp.click();
        const error = checklist.getByText(copy["start.machineSetupFailed"], { exact: true });
        await error.waitFor();
        expect(await runners()).toEqual([]);

        await setUp.click();
        await expect.poll(() => picker.evaluate(({ calls }) => calls())).toBe(3);
        const elevatedWindows =
          process.platform === "win32" &&
          execFileSync(
            "powershell.exe",
            [
              "-NoProfile",
              "-NonInteractive",
              "-Command",
              "([Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)",
            ],
            { encoding: "utf8", windowsHide: true },
          ).trim() === "True";
        if (elevatedWindows) {
          // Windows refuses to enable an agent with the elevated installer token.
          await error.waitFor();
          expect(await runners()).toEqual([]);
        } else {
          await expect
            .poll(runners, { timeout: 45_000 })
            .toMatchObject([{ state: "online", homeFolder: home }]);
          const machine = (await runners())[0];
          if (machine === undefined) throw new Error("The installed node did not list the runner");
          machineId = machine.id;
        }
      } finally {
        await picker.evaluate(({ restore }) => {
          restore();
        });
        await picker.dispose();
      }
      await close(app);
      const expectedRunners =
        machineId === undefined ? [] : [{ id: machineId, state: "online", homeFolder: home }];
      expect(await runners()).toMatchObject(expectedRunners);
      await controlNode(dataDir, "stop");
      await controlNode(dataDir, "start");
      await expect.poll(runners, { timeout: 45_000 }).toMatchObject(expectedRunners);
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  it.each(["relaunch during recovery", "retry after startup fails"] as const)(
    "requires recovery codes after deferred owner creation when we %s",
    async (scenario) => {
      const dataDir = await emptyAppDataDir();
      let { app, page } = await launch(dataDir);
      const reportStatus = (status: ControlPlaneStatus) =>
        app.evaluate(
          ({ BrowserWindow, ipcMain }, { channels, status }) => {
            ipcMain.removeHandler(channels.getStatus);
            ipcMain.handle(channels.getStatus, () => status);
            BrowserWindow.getAllWindows()[0]?.webContents.send(channels.status, status);
          },
          { channels: CONTROL_PLANE_CHANNELS, status },
        );

      try {
        await page.getByRole("button", { name: "Let’s start" }).click();
        await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
        await atB1(page);
        await say(page, OWNER.fullName);
        await waitNodeReady(page);
        const ready = await bridge(page, (appBridge) => appBridge.controlPlane.getStatus());
        await reportStatus({ ...ready, phase: "starting" });
        await page.getByText("Starting on this Mac", { exact: true }).waitFor();

        await createOwner(page);
        await reply(page, "Sun–Thu, 9 to 6").click();
        await reply(page, "Everything").click();
        await reply(page, "Home").click();
        await panel(page).getByRole("button", { name: "Continue" }).click();
        const create = panel(page).getByRole("button", { name: "Create “Home”" });
        await create.click();
        await panel(page).locator('button[aria-busy="true"]').waitFor();

        if (scenario === "retry after startup fails") {
          await reportStatus({ ...ready, phase: "failed" });
          const unavailable = panel(page).getByText(/is still starting on this Mac/);
          await expect.poll(() => unavailable.isVisible()).toBe(true);
          await reportStatus({ ...ready, phase: "starting" });
          await create.click();
          await panel(page).locator('button[aria-busy="true"]').waitFor();
        }
        await reportStatus(ready);

        await panel(page).getByRole("button", { name: "Skip for now" }).click();
        const first = await recoveryCodes(page);
        expect(first).toHaveLength(10);
        expect(
          await bridge(
            page,
            async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
          ),
        ).toMatchObject({ workspaces: [] });
        if (scenario === "retry after startup fails") {
          await panel(page)
            .getByText("I’ve saved my recovery codes somewhere safe", { exact: true })
            .click();
          await panel(page).getByRole("button", { name: "Continue" }).click();
          await page.locator(".dw-app").waitFor({ timeout: 30_000 });
          expect(
            await bridge(
              page,
              async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
            ),
          ).toMatchObject({ workspaces: [{ name: "Home" }] });
          return;
        }

        await close(app);
        ({ app, page } = await launch(dataDir));
        const fresh = await recoveryCodes(page);
        expect(fresh).toHaveLength(10);
        expect(fresh.filter((code) => first.includes(code))).toEqual([]);
      } finally {
        await finish(app, dataDir);
      }
    },
    360_000,
  );

  it("resumes after a restart: B1 before the owner exists; then B1b, new codes at B1c until they are confirmed, B2 (U5); Sign in leads with the password without a passkey here (U9)", async () => {
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    try {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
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
      await waitNodeReady(page);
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
        .getByText("I’ve saved my recovery codes somewhere safe", { exact: true })
        .click();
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
      const password = page.locator('input[type="password"]');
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
      await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
      await atB1(page);
      await say(page, OWNER.fullName);
      await waitNodeReady(page);
      await createOwner(page);
      await panel(page).getByRole("button", { name: "Skip for now" }).click({ timeout: 150_000 });
      await panel(page)
        .getByText("I’ve saved my recovery codes somewhere safe", { exact: true })
        .click();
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
      await page.locator('.dw-choice-card:has(input[value="this_mac"])').click();
      // B1 has asked: the composer takes the name (not an A2 answer).
      // First serve may download PostgreSQL into the app's data folder.
      await page.getByText("لنُعِدّ حسابك الآن. ما اسمك؟").waitFor({ timeout: 300_000 });
      const composer = page.getByRole("textbox", { name: "رسالة إلى ديوان" });
      await composer.fill("نصر الدين");
      await composer.press("Enter");
      await waitNodeReady(page);
      await panel(page).getByLabel("البريد الإلكتروني").fill(OWNER.email);
      await panel(page).getByLabel("كلمة المرور", { exact: true }).fill(OWNER.password);
      await panel(page).getByLabel("تأكيد كلمة المرور").fill(OWNER.password);
      await continueOwner(panel(page), "متابعة");
      const skip = panel(page).getByRole("button", { name: "ليس الآن" });
      await skip.waitFor({ timeout: 150_000 });
      await skip.click();
      await panel(page).getByText("حفظتُ رموز الاسترداد في مكان آمن", { exact: true }).click();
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
      await captureFirstHome(page, "ar");
    } finally {
      await finish(app, dataDir);
    }
  }, 300_000);

  describe("A2 On my server (both layouts)", () => {
    let app: ElectronApplication | undefined;
    let page: Page;
    let dataDir: string | undefined;
    let ownerExists = false;
    const silent = createServer(() => undefined);
    /** A port nothing listens on (bound, then closed). */
    const closed = createServer();
    // A Diwan server as the contracts describe it, for Reachable and Owner already exists.
    const appServer = createServer((request, response) => {
      response.setHeader("content-type", "application/json");
      if (request.url === "/app.system.v1.SystemService/GetHealth") {
        response.end(
          JSON.stringify({
            status: "HEALTH_STATUS_OK",
            database: "DATABASE_STATE_UP",
            version: "0.1.0",
          }),
        );
      } else if (request.url === "/app.auth.v1.AuthService/GetAuthStatus") {
        response.end(JSON.stringify({ hasOwner: ownerExists, setupCodeRequired: !ownerExists }));
      } else {
        response.statusCode = 404;
        response.end(JSON.stringify({ code: "not_found", issues: [], retryAfterSeconds: null }));
      }
    });

    beforeAll(async () => {
      // A server that accepts and never answers: Checking stays on screen.
      await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
      await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
      const closedAddress = closed.address();
      await new Promise<void>((resolve) => appServer.listen(0, "127.0.0.1", resolve));
      await new Promise((resolve) => closed.close(resolve));
      closed.address = () => closedAddress;
      dataDir = await emptyAppDataDir();
      ({ app, page } = await launch(dataDir));
    }, 300_000);

    afterAll(async () => {
      silent.close();
      appServer.close();
      if (dataDir !== undefined) {
        if (app !== undefined) await finish(app, dataDir);
        else await releaseNodeFixture(dataDir);
      }
    });

    const url = (server: Server) =>
      `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;

    it("Conversation: checking, unreachable, reachable, owner already exists", async () => {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="server"])').click();
      const conversation = log(page);
      const composer = page.getByRole("textbox", { name: "Message Diwan" });
      const unreachable = conversation.getByText(/Can’t reach this address/);
      await say(page, url(silent));
      await page.getByText("Checking connection…").waitFor();
      const closedUrl = url(closed);
      await composer.fill(closedUrl);
      await unreachable.waitFor({ timeout: 30_000 });
      expect(await composer.inputValue()).toBe(closedUrl);
      await composer.press("Enter");
      // Both failures show the same message. Wait for the new address in the transcript
      // before reading its result so the previous failure cannot satisfy the wait.
      await conversation.getByText(closedUrl, { exact: true }).waitFor();
      await unreachable.waitFor();
      await expect.poll(() => composer.inputValue()).toBe(closedUrl);
      await say(page, url(appServer));
      await page.getByText("Connected · no owner yet").waitFor({ timeout: 30_000 });
      ownerExists = true;
      await say(page, url(appServer));
      await expect
        .poll(
          () => page.getByText("This server already has an owner", { exact: true }).isVisible(),
          {
            timeout: 30_000,
          },
        )
        .toBe(true);
    }, 240_000);

    it("Step by step: checking, unreachable, reachable, owner already exists", async () => {
      ownerExists = false;
      await chooseLayout(page, "Step by step");
      const field = page.getByRole("textbox", { name: /address|URL/i });
      await field.fill(url(silent));
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText("Checking connection…").waitFor();
      await field.fill(url(closed));
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText(/Can’t reach this address/).waitFor();
      await field.fill(url(appServer));
      await page.getByRole("button", { name: "Check connection" }).click();
      await page.getByText("Connected · no owner yet").waitFor({ timeout: 30_000 });
      ownerExists = true;
      await page.getByRole("button", { name: "Check connection" }).click();
      await expect
        .poll(
          () => page.getByText("This server already has an owner", { exact: true }).isVisible(),
          {
            timeout: 30_000,
          },
        )
        .toBe(true);
    }, 240_000);
  });

  it("signs in to the chosen server and keeps that connection across a desktop restart", async () => {
    const serverDir = await emptyAppDataDir();
    const clientDir = await emptyAppDataDir();
    const server = await launch(serverDir);
    let client: Awaited<ReturnType<typeof launch>> | undefined;
    try {
      const { serverUrl: endpoint } = await provisionOwnerAndWorkspace(server.page);
      await close(server.app);
      client = await launch(clientDir);
      const { page } = client;
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="server"])').click();

      const insecureEndpoint = "http://diwan.example.test";
      await say(page, insecureEndpoint);
      await log(page)
        .getByText(/This address isn’t encrypted/)
        .waitFor();
      const composer = page.getByRole("textbox", { name: "Message Diwan" });
      await expect.poll(() => composer.inputValue()).toBe(insecureEndpoint);
      expect(await bridge(page, (appBridge) => appBridge.connection.get())).toEqual({
        kind: "none",
      });

      await say(page, endpoint);
      await reply(page, "Sign in instead").click();

      const password = page.locator('input[type="password"]');
      await password.fill(OWNER.password);
      await password.press("Enter");
      await page.locator(".dw-app").waitFor({ timeout: 30_000 });
      expect(await owner(page)).toMatchObject({ email: OWNER.email });
      expect(await bridge(page, (appBridge) => appBridge.connection.get())).toMatchObject({
        kind: "server",
        url: endpoint,
      });
      expect(await bridge(page, (appBridge) => appBridge.controlPlane.getStatus())).toMatchObject({
        phase: "stopped",
      });

      await checkRemoteSetupBeforeEnrollment(page);
      await enrollMachineFromDesktop(page, clientDir, endpoint);

      await close(client.app);
      client = await launch(clientDir);
      await client.page.locator(".dw-app").waitFor({ timeout: 30_000 });
      expect(await bridge(client.page, (appBridge) => appBridge.connection.get())).toMatchObject({
        kind: "server",
        url: endpoint,
      });
      expect(await owner(client.page)).toMatchObject({ email: OWNER.email });
      await client.page.evaluate(() => {
        (globalThis as unknown as { location: { hash: string } }).location.hash = "#/app/settings";
      });
      await client.page
        .locator(".dw-installation-page")
        .getByText(new URL(endpoint).host, { exact: true })
        .waitFor();
      expect(
        await bridge(client.page, (appBridge) => appBridge.controlPlane.getStatus()),
      ).toMatchObject({
        phase: "stopped",
      });
    } finally {
      try {
        if (client !== undefined && running.includes(client.app)) await close(client.app);
        if (running.includes(server.app)) await close(server.app);
      } finally {
        try {
          await releaseNodeFixture(serverDir);
        } finally {
          await releaseNodeFixture(clientDir);
        }
      }
    }
  }, 360_000);

  it("finishes owner setup on a separate Go node after restarting the desktop", async () => {
    const serverDir = await emptyAppDataDir();
    const clientDir = await emptyAppDataDir();
    const server = await launch(serverDir);
    let client: Awaited<ReturnType<typeof launch>> | undefined;
    try {
      await bridge(server.page, (appBridge) => appBridge.connection.useThisMac());
      const endpoint = await waitNodeReady(server.page);
      const authStatus = async () => (await fetch(`${endpoint}/v1/auth/status`)).json();
      expect(await authStatus()).toMatchObject({ ownerExists: false });
      await close(server.app);

      client = await launch(clientDir);
      const { page } = client;
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="server"])').click();
      await say(page, endpoint);
      await page.getByText("Connected · no owner yet").waitFor();
      await reply(page, "Continue").click();
      await atB1(page);
      await say(page, OWNER.fullName);
      await createOwner(page);
      await panel(page).getByRole("button", { name: "Skip for now" }).click();
      expect(await recoveryCodes(page)).toHaveLength(10);
      const saved = panel(page).getByRole("checkbox", {
        name: "I’ve saved my recovery codes somewhere safe",
      });
      await saved.press("Space");
      expect(await saved.isChecked()).toBe(true);
      await panel(page).getByRole("button", { name: "Continue" }).click();
      await reply(page, "Sun–Thu, 9 to 6").waitFor();
      expect(await authStatus()).toMatchObject({ ownerExists: true });

      await close(client.app);
      client = await launch(clientDir);
      const resumed = client.page;
      await reply(resumed, "Sun–Thu, 9 to 6").click();
      await reply(resumed, "Everything").click();
      await reply(resumed, "Home").click();
      await panel(resumed).getByRole("button", { name: "Continue" }).click();
      await panel(resumed).getByRole("button", { name: "Create “Home”" }).click();
      await resumed.locator(".dw-app").waitFor();
      expect(await owner(resumed)).toMatchObject({
        email: OWNER.email,
        updatePreference: "everything",
      });
      expect(
        await bridge(
          resumed,
          async (appBridge) => (await appBridge.api.call("listWorkspaces")).body,
        ),
      ).toMatchObject({ workspaces: [{ name: "Home" }] });
      expect(await bridge(resumed, (appBridge) => appBridge.connection.get())).toMatchObject({
        kind: "server",
        url: endpoint,
      });
      expect(
        await bridge(resumed, (appBridge) => appBridge.controlPlane.getStatus()),
      ).toMatchObject({ phase: "stopped" });
    } finally {
      try {
        if (client !== undefined && running.includes(client.app)) await close(client.app);
        if (running.includes(server.app)) await close(server.app);
      } finally {
        try {
          await releaseNodeFixture(serverDir);
        } finally {
          await releaseNodeFixture(clientDir);
        }
      }
    }
  }, 360_000);

  it("requires an unused two-step code when signing in on a new device", async () => {
    const serverDir = await emptyAppDataDir();
    const clientDir = await emptyAppDataDir();
    const server = await launch(serverDir);
    let client: Awaited<ReturnType<typeof launch>> | undefined;
    try {
      const { serverUrl, accessToken } = await provisionOwnerAndWorkspace(server.page);
      const headers = {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        "Connect-Protocol-Version": "1",
      };
      const auth = `${serverUrl}/app.auth.v1.AuthService`;
      const enrolment = await fetch(`${auth}/StartTotpEnrolment`, {
        method: "POST",
        headers,
        body: "{}",
      });
      expect(enrolment.status).toBe(200);
      const { secret } = TotpEnrolment.parse(await enrolment.json());
      const enrolmentStep = Math.floor(Date.now() / 30_000);
      const enrolledCode = authenticatorCode(secret, enrolmentStep);
      const confirmation = await fetch(`${auth}/ConfirmTotp`, {
        method: "POST",
        headers,
        body: JSON.stringify({ code: enrolledCode }),
      });
      expect(confirmation.status).toBe(200);
      await close(server.app);

      client = await launch(clientDir);
      const { page } = client;
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.locator('.dw-choice-card:has(input[value="server"])').click();
      await say(page, serverUrl);
      await reply(page, "Sign in instead").click();
      const password = page.locator('input[type="password"]');
      await password.fill(OWNER.password);
      await password.press("Enter");
      const code = page.getByRole("textbox", { name: "Two-step code" });
      await code.waitFor();
      expect(await page.locator(".dw-app").isVisible()).toBe(false);

      await code.fill(enrolledCode);
      await code.press("Enter");
      await page.getByText(/That two-step code didn’t work/u).waitFor();
      expect(await page.locator(".dw-app").isVisible()).toBe(false);

      await expect
        .poll(() => Math.floor(Date.now() / 30_000), { timeout: 35_000 })
        .toBeGreaterThan(enrolmentStep);
      await code.fill(authenticatorCode(secret, Math.floor(Date.now() / 30_000)));
      await code.press("Enter");
      await page.locator(".dw-app").waitFor();
      expect(await owner(page)).toMatchObject({ twoStepEnabled: true });
      await page.evaluate(() => {
        (globalThis as unknown as { location: { hash: string } }).location.hash = "#/app/settings";
      });
      await page
        .locator(".dw-installation-page")
        .getByRole("button", { name: "Appearance", exact: true })
        .click();
      const settings = page.getByRole("dialog", { name: "Settings", exact: true });
      await settings.getByRole("button", { name: "Security", exact: true }).click();
      const twoStep = settings
        .locator(".dw-settings-row")
        .filter({ hasText: "Two-step verification" });
      await twoStep.getByText("Enabled", { exact: true }).waitFor();
    } finally {
      try {
        if (client !== undefined && running.includes(client.app)) await close(client.app);
        if (running.includes(server.app)) await close(server.app);
      } finally {
        try {
          await releaseNodeFixture(serverDir);
        } finally {
          await releaseNodeFixture(clientDir);
        }
      }
    }
  }, 360_000);

  it("rotates recovery codes in Settings and accepts a replacement code once", async () => {
    const copy = catalogs.en;
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    try {
      const { recoveryCode } = await provisionOwnerAndWorkspace(page);
      await close(app);
      ({ app, page } = await launch(dataDir));

      const password = page.locator('input[type="password"]');
      await password.fill(OWNER.password, { timeout: 60_000 });
      await password.press("Enter");
      await page.locator(".dw-app").waitFor({ timeout: 30_000 });
      await page
        .locator(".dw-sidebar")
        .getByRole("button", { name: copy["nav.settings"], exact: true })
        .click();
      const settings = page.getByRole("dialog", { name: copy["nav.settings"], exact: true });
      await settings.getByRole("button", { name: copy["prefs.nav.security"], exact: true }).click();
      await settings
        .getByRole("button", { name: copy["prefs.security.regenerate"], exact: true })
        .click();

      const codesDialog = page.getByRole("dialog", { name: copy["prefs.security.newCodesTitle"] });
      const displayed = codesDialog.locator(".dw-recovery-codes__code");
      await expect.poll(() => displayed.count()).toBe(10);
      const codes = await displayed.allTextContents();
      const newCode = codes[0];
      if (newCode === undefined || codes.includes(recoveryCode) || new Set(codes).size !== 10) {
        throw new Error("Recovery code rotation did not produce ten unique replacement codes");
      }
      await codesDialog
        .getByRole("button", { name: copy["firstRun.codes.copy"], exact: true })
        .click();
      try {
        await expect
          .poll(() =>
            app.evaluate(
              async ({ clipboard }, expected) => (await clipboard.readText()) === expected,
              codes.join("\n"),
            ),
          )
          .toBe(true);
      } finally {
        await app.evaluate(({ clipboard }) => {
          clipboard.clear();
        });
      }
      await codesDialog.getByRole("button", { name: copy["common.done"], exact: true }).click();
      await codesDialog.waitFor({ state: "hidden" });
      await settings.getByRole("button", { name: copy["common.close"], exact: true }).click();

      async function signOut(): Promise<void> {
        await page.locator(".dw-account-row").click();
        await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
      }
      await signOut();
      const recovery = page.getByRole("button", { name: "Can’t sign in? Use a recovery code" });
      const input = page.getByRole("textbox", { name: "Recovery code", exact: true });
      const rejected = page.getByText("That code isn’t right, or it’s already been used.", {
        exact: true,
      });

      await recovery.click();
      await expect.poll(() => input.evaluate(isFocused)).toBe(true);
      await input.fill(recoveryCode);
      await input.press("Enter");
      await rejected.waitFor({ timeout: 15_000 });
      expect(await page.locator(".dw-app").count()).toBe(0);

      await input.fill(`  ${newCode.replaceAll("-", "").toLowerCase()}  `);
      await input.press("Enter");
      await page.locator(".dw-app").waitFor({ timeout: 30_000 });
      expect(await owner(page)).toMatchObject({ email: OWNER.email });

      await signOut();
      await recovery.click();
      await input.fill(newCode);
      await input.press("Enter");
      await rejected.waitFor({ timeout: 15_000 });
      expect(await input.getAttribute("aria-invalid")).toBe("true");
      expect(await page.locator(".dw-app").count()).toBe(0);
    } finally {
      await finish(app, dataDir);
    }
  }, 360_000);

  it("rejects wrong passwords and signs in cleanly without leaking tokens", async () => {
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    try {
      await provisionOwnerAndWorkspace(page);
      await close(app);

      // Relaunch: owner + workspace exist, no session -> sign-in screen renders.
      ({ app, page } = await launch(dataDir));
      const passwordInput = page.locator('input[type="password"]');
      await passwordInput.waitFor({ state: "visible", timeout: 60_000 });
      const language = page.getByRole("button", { name: /^Language:/u });
      await language.press("ArrowDown");
      const englishMenu = page.getByRole("menu", { name: "Language", exact: true });
      const english = englishMenu.getByRole("menuitemradio", { name: /English/u });
      const arabic = englishMenu.getByRole("menuitemradio", { name: /العربية/u });
      await expect.poll(() => english.evaluate(isFocused)).toBe(true);
      await english.press("ArrowUp");
      await expect.poll(() => arabic.evaluate(isFocused)).toBe(true);
      await arabic.press("Escape");
      await englishMenu.waitFor({ state: "hidden" });
      await expect.poll(() => language.evaluate(isFocused)).toBe(true);
      expect(await passwordInput.isVisible()).toBe(true);
      await language.press("ArrowDown");
      await english.press("End");
      await expect.poll(() => arabic.evaluate(isFocused)).toBe(true);
      await arabic.press("Enter");
      await expect.poll(() => page.locator("html").getAttribute("dir")).toBe("rtl");

      const arabicLanguage = page.getByRole("button", { name: /^اللغة:/u });
      await arabicLanguage.press("ArrowUp");
      const arabicMenu = page.getByRole("menu", { name: "اللغة", exact: true });
      const checked = arabicMenu.getByRole("menuitemradio", { checked: true });
      expect(await checked.innerText()).toContain("العربية");
      await checked.press("Home");
      const englishInArabic = arabicMenu.getByRole("menuitemradio", { name: /English/u });
      await expect.poll(() => englishInArabic.evaluate(isFocused)).toBe(true);
      await englishInArabic.press("Enter");
      await expect.poll(() => page.locator("html").getAttribute("dir")).toBe("ltr");

      const submitBtn = page.locator('form button[type="submit"]').first();
      const rejected = page.getByText("That password isn’t right. Try again.", { exact: true });
      const locked = page.getByText("Too many attempts", { exact: true });
      // Allow the real node to hash and record each attempt while the runner is busy.
      const replyTimeout = 15_000;

      // Wrong password stays on sign-in and marks the password field invalid.
      await passwordInput.fill("wrong password value");
      await submitBtn.click();
      await rejected.waitFor({ timeout: replyTimeout });
      expect(await passwordInput.getAttribute("aria-invalid")).toBe("true");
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

      await bridge(page, (appBridge) => appBridge.session.signOut());
      await passwordInput.waitFor({ state: "visible" });
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await passwordInput.fill(`incorrect password ${String(attempt)}`);
        await rejected.waitFor({ state: "hidden", timeout: replyTimeout });
        await submitBtn.click();
        if (attempt < 4) {
          await rejected.waitFor({ timeout: replyTimeout });
          expect(await passwordInput.getAttribute("aria-invalid")).toBe("true");
        }
      }
      await locked.waitFor({ timeout: replyTimeout });
      await expect.poll(() => submitBtn.isDisabled()).toBe(true);
    } finally {
      await finish(app, dataDir);
    }
  }, 360_000);
});
