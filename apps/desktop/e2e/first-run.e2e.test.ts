import { mkdir, writeFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { type ElectronApplication, type Locator, type Page, _electron } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { DiwanDesktopApi } from "../src/main/api.js";
import { emptyAppDataDir } from "../test/helpers.js";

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
const onMac = process.platform === "darwin";
const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
const SHOTS = fileURLToPath(new URL("screenshots/", import.meta.url));
const ELECTRON = createRequire(import.meta.url)("electron") as unknown as string;
const RP_ID = "diwan.localhost";
/** Home's greeting: the shell is on screen. */
const HOME = /^Good (morning|afternoon|evening), Nasr\.$/;

interface AppWindow {
  diwan: DiwanDesktopApi;
  /** Test hook: holds `navigator.credentials.create/get` until released (B1b Waiting shots). */
  __diwanHold?: { release: () => void; failNext: boolean };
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

async function launch(dataDir: string): Promise<Running> {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [APP_DIR],
    env: { ...process.env, DIWAN_DATA_DIR: dataDir, DIWAN_RP_ID: RP_ID },
    timeout: 60_000,
  });
  running.push(app);
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  // The virtual authenticator replaces navigator.credentials in this context's pages.
  await app.context().credentials.install();
  await page.reload();
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
}

async function close(app: ElectronApplication): Promise<void> {
  await app.close();
  running.splice(running.indexOf(app), 1);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(300);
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
  await page.getByRole("radio", { name: locale === "en" ? "EN" : "عربي", exact: true }).click();
  await expect.poll(() => pageDirection(page)).toBe(locale === "ar" ? "rtl" : "ltr");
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

/** The quick replies of the conversation, by label. */
const reply = (page: Page, name: string | RegExp): Locator =>
  page.getByRole("group", { name: "Answers" }).getByRole("button", { name });
/** The conversation's rich panel on the right. */
const panel = (page: Page): Locator => page.locator("section.dw-chat-panel");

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
          scope.__diwanHold = { release: resolve, failNext: false };
        });
        return original(options);
      };
    },
    [method, mode] as const,
  );
}

const release = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (globalThis as unknown as AppWindow).__diwanHold?.release();
  });

const bridge = <T>(page: Page, run: (diwan: DiwanDesktopApi) => Promise<T>): Promise<T> =>
  page.evaluate<T>(`(${run.toString()})(globalThis.diwan)`);

/** Seconds since `from`, one decimal. */
const since = (from: number): number => Math.round((performance.now() - from) / 100) / 10;

describe.skipIf(!onMac)("first run S12 (DIW-111)", () => {
  beforeAll(async () => {
    await mkdir(SHOTS, { recursive: true });
  });

  afterAll(async () => {
    await Promise.all(running.splice(0).map((app) => app.close().catch(() => undefined)));
  });

  it("US-14: owner and workspace on this Mac in under 3 minutes, passkey added with a virtual authenticator (Conversation)", async () => {
    const dataDir = await emptyAppDataDir();
    const t0 = performance.now();
    const { app, page } = await launch(dataDir);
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
    await say(page, OWNER.fullName);
    await panel(page).getByLabel("Email").fill(OWNER.email);
    await panel(page).getByLabel("Password", { exact: true }).fill(OWNER.password);
    await panel(page).getByLabel("Confirm password").fill(OWNER.password);
    await panel(page).getByRole("button", { name: "Continue" }).click();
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
    await reply(page, "Balanced").click();
    await reply(page, "Home").waitFor();
    timings.aboutSaved = since(t0);
    await reply(page, "Home").click();
    await panel(page).getByRole("button", { name: "Continue" }).click();
    await panel(page).getByRole("button", { name: "Create “Home”" }).click();
    await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
    timings.workspaceCreated = since(t0);

    const owner = await bridge(page, async (diwan) => (await diwan.api.call("getOwner")).body);
    expect(owner).toMatchObject({
      fullName: "Nasr Aldin",
      preferredName: "Nasr",
      email: OWNER.email,
      workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
      updatePreference: "balanced",
    });
    expect((owner as { passkeys: unknown[] }).passkeys).toHaveLength(1);
    const workspaces = await bridge(
      page,
      async (diwan) => (await diwan.api.call("listWorkspaces")).body,
    );
    expect(workspaces).toMatchObject({
      workspaces: [
        { name: "Home", color: "tile/indigo", icon: "Home", defaultPresetId: "balanced" },
      ],
    });
    expect((await app.context().credentials.get({ rpId: RP_ID })).length).toBe(1);

    console.info(`US-14 timings (s from launch): ${JSON.stringify(timings)}`);
    expect(timings.workspaceCreated).toBeLessThan(180);
    await close(app);
  }, 300_000);

  it("resumes after a restart: at B1 before the owner exists, at B2 after it", async () => {
    const dataDir = await emptyAppDataDir();
    let { app, page } = await launch(dataDir);
    await page.getByRole("button", { name: "Let’s start" }).click();
    await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
    await page.getByRole("textbox", { name: "Message Diwan" }).waitFor();
    await close(app);

    // A2 was answered, no owner yet: back at B1 on this Mac.
    ({ app, page } = await launch(dataDir));
    await page.getByText("Now let’s make this Diwan yours. What’s your name?").waitFor({
      timeout: 120_000,
    });
    await say(page, OWNER.fullName);
    await panel(page).getByLabel("Email").fill(OWNER.email);
    await panel(page).getByLabel("Password", { exact: true }).fill(OWNER.password);
    await panel(page).getByLabel("Confirm password").fill(OWNER.password);
    await panel(page).getByRole("button", { name: "Continue" }).click();
    await panel(page)
      .getByRole("button", { name: "Set up Touch ID" })
      .waitFor({ timeout: 150_000 });
    await close(app);

    // The owner exists and this Mac is signed in, but there is no workspace: back at B2.
    ({ app, page } = await launch(dataDir));
    await reply(page, "Sun–Thu, 9 to 6").waitFor({ timeout: 120_000 });
    await close(app);
  }, 420_000);

  describe("Conversation, every state", () => {
    let app: ElectronApplication;
    let page: Page;
    let codes: string[] = [];
    let dataDir: string;

    beforeAll(async () => {
      dataDir = await emptyAppDataDir();
      ({ app, page } = await launch(dataDir));
    }, 120_000);

    it("A1 Welcome, both layouts", async () => {
      await page.getByRole("button", { name: "Let’s start" }).waitFor();
      await shots(page, "s12-a1-conv");
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await shots(page, "s12-a1-conv-focus");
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
      await say(page, OWNER.fullName);
      const form = panel(page);
      await form.getByLabel("Email").fill(OWNER.email);
      await form.getByLabel("Password", { exact: true }).fill("short");
      await form.getByLabel("Confirm password").fill("short");
      await form.getByLabel("Full name").focus();
      await shots(page, "s12-b1-conv-weak");
      await form.getByLabel("Password", { exact: true }).fill("password1234");
      await form.getByLabel("Confirm password").fill("password1234");
      // Breached is the server's answer: wait for the embedded control plane, then send.
      await form.getByRole("button", { name: "Continue" }).click();
      await form
        .getByText("This password has appeared in a data breach")
        .waitFor({ timeout: 150_000 });
      await shots(page, "s12-b1-conv-breached");
      await form.getByLabel("Password", { exact: true }).fill(OWNER.password);
      await form.getByLabel("Confirm password").fill(OWNER.password);
      await shots(page, "s12-b1-conv-filling");
      await form.getByRole("button", { name: "Continue" }).click();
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
      await reply(page, "Balanced").click();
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

    it("Sign in: Touch ID, waiting, password, wrong password, recovery code, locked", async () => {
      await bridge(page, (diwan) => diwan.session.signOut());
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
      await bridge(page, (diwan) => diwan.session.signOut());
      await close(app);
      ({ app, page } = await launch(dataDir));
      for (const credential of saved) {
        await app.context().credentials.create(credential.rpId, credential);
      }
      await page.getByRole("heading", { name: "Welcome back, Nasr" }).waitFor({ timeout: 120_000 });
      await page.getByRole("button", { name: "Sign in with Touch ID" }).click();
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
      await bridge(page, (diwan) => diwan.session.signOut());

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
      await bridge(page, (diwan) => diwan.session.signOut());

      await page.getByRole("button", { name: "Use password" }).click();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await page
          .getByLabel("Password", { exact: true })
          .fill(`wrong password ${String(attempt)}`);
        await page.getByLabel("Password", { exact: true }).press("Enter");
        await page.waitForTimeout(400);
      }
      await page.getByText("Too many attempts").waitFor();
      await shots(page, "s12-signin-locked");
    }, 240_000);
  });

  describe("Step by step, every state", () => {
    let page: Page;

    beforeAll(async () => {
      const dataDir = await emptyAppDataDir();
      await writeFile(
        join(dataDir, "preferences.json"),
        JSON.stringify({ version: 1, locale: "en", connection: null, layout: "step-by-step" }),
      );
      ({ page } = await launch(dataDir));
    }, 120_000);

    const next = (name: string | RegExp = "Continue") => page.getByRole("button", { name }).click();

    it("A2, B1, B1b, B1c, B2, B3, B3b", async () => {
      await page.getByRole("button", { name: "Get started" }).click();
      await page.getByRole("radio", { name: /On this Mac/ }).check({ force: true });
      await shots(page, "s12-a2-step");
      await next();
      await page.getByLabel("Full name").fill(OWNER.fullName);
      await page.getByLabel("What should Diwan call you?").fill("Nasr");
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

      await page.getByRole("button", { name: "Create workspace" }).waitFor();
      await shots(page, "s12-b3-step");
      await next("Fine-tune actions");
      await page.getByRole("button", { name: "Create “Home”" }).waitFor();
      await shots(page, "s12-b3b-step-finetune");
      await next("Create “Home”");
      await page.getByRole("heading", { name: HOME }).waitFor({ timeout: 30_000 });
    }, 300_000);
  });

  describe("A2 On my server (both layouts)", () => {
    let page: Page;
    let silent: Server;
    let diwan: Server;
    let ownerExists = false;

    beforeAll(async () => {
      // A server that accepts and never answers: Checking stays on screen.
      silent = createServer(() => undefined).listen(0, "127.0.0.1");
      // A Diwan server as the contracts describe it (health, auth status), for Reachable and
      // Owner already exists. Creating the owner on a real server is covered by DIW-115.
      diwan = createServer((request, response) => {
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
      ({ page } = await launch(await emptyAppDataDir()));
    }, 120_000);

    afterAll(() => {
      silent.close();
      diwan.close();
    });

    const url = (server: Server) =>
      `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;

    it("Conversation: checking, unreachable, reachable, owner already exists", async () => {
      await page.getByRole("button", { name: "Let’s start" }).click();
      await page.getByRole("radio", { name: /On my server/ }).check({ force: true });
      await say(page, url(silent));
      await page.getByText("Checking connection…").waitFor();
      await shots(page, "s12-a2-server-conv-checking");
      await page.getByText(/Can’t reach this address/).waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-conv-unreachable");
      await say(page, url(diwan));
      await page.getByText("Connected · no owner yet").waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-conv-reachable");
      ownerExists = true;
      await say(page, url(diwan));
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
      await page.getByText(/Can’t reach this address/).waitFor({ timeout: 30_000 });
      await shots(page, "s12-a2-server-step-unreachable");
      await field.fill(url(diwan));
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
