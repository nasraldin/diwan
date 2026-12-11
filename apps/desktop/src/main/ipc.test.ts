import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import { describe, expect, it } from "vitest";

import type { LocalNode } from "../node/local-node.js";
import type { ControlPlaneStatus } from "../node/status.js";
import {
  CONTROL_PLANE_CHANNELS,
  PREFERENCES_CHANNELS,
  SESSION_CHANNELS,
  WINDOW_CHANNELS,
} from "./channels.js";
import {
  pageGuard,
  registerControlPlaneIpc,
  registerPreferencesIpc,
  registerSessionIpc,
  registerWindowIpc,
} from "./ipc.js";
import { PreferencesStore } from "./preferences.js";
import type { OwnerSession } from "./session.js";

const ORIGIN = "https://app.diwan.localhost";
const PAGE = `${ORIGIN}/index.html`;
const guard = pageGuard(ORIGIN);
const status = { phase: "ready" } as ControlPlaneStatus;

/** Stand-ins for Electron's ipcMain and the control plane: only what the bridge touches. */
function setup() {
  const handlers = new Map<string, (event: IpcMainInvokeEvent) => unknown>();
  const ipcMain = {
    handle: (channel: string, handler: (event: IpcMainInvokeEvent) => unknown) => {
      handlers.set(channel, handler);
    },
    removeHandler: (channel: string) => {
      handlers.delete(channel);
    },
  } as unknown as IpcMain;
  let listener: ((status: ControlPlaneStatus) => void) | null = null;
  const controlPlane = {
    status: () => status,
    retry: () => Promise.resolve(status),
    setupCode: () => ({ code: "ABCD-EFGH-JKMN", expiresAt: "2026-11-08T12:00:00.000Z" }),
    subscribe: (each: (status: ControlPlaneStatus) => void) => {
      listener = each;
      return () => {
        listener = null;
      };
    },
  } as unknown as LocalNode;
  const sent: unknown[] = [];
  const contents = {
    isDestroyed: () => false,
    send: (channel: string, value: unknown) => sent.push([channel, value]),
  } as unknown as WebContents;
  const dispose = registerControlPlaneIpc(ipcMain, controlPlane, {
    targets: () => [contents],
    guard,
  });
  const call = (channel: string, frame: { url: string; parent: object | null } | null) => {
    const handler = handlers.get(channel);
    if (handler === undefined) throw new Error(`no handler for ${channel}`);
    return handler({ senderFrame: frame } as unknown as IpcMainInvokeEvent);
  };
  return { call, handlers, sent, dispose, push: (value: ControlPlaneStatus) => listener?.(value) };
}

describe("registerControlPlaneIpc", () => {
  it("answers the app's own page in its main frame", () => {
    const { call } = setup();
    expect(call(CONTROL_PLANE_CHANNELS.getStatus, { url: PAGE, parent: null })).toBe(status);
    expect(call(CONTROL_PLANE_CHANNELS.getSetupCode, { url: PAGE, parent: null })).toMatchObject({
      code: "ABCD-EFGH-JKMN",
    });
  });

  it("answers the page on any route (the route is the hash)", () => {
    const { call } = setup();
    expect(call(CONTROL_PLANE_CHANNELS.getStatus, { url: `${PAGE}#/runs/1`, parent: null })).toBe(
      status,
    );
  });

  it.each([
    ["another page", { url: "https://attacker.example/", parent: null }],
    [
      "the old file:// page",
      {
        url: "file:///Applications/Diwan.app/Contents/Resources/app.asar/dist/renderer/index.html",
        parent: null,
      },
    ],
    ["another page of the app's origin", { url: `${ORIGIN}/other.html`, parent: null }],
    [
      "another host under the RP ID",
      { url: "https://evil.diwan.localhost/index.html", parent: null },
    ],
    ["the old diwan:// page", { url: "app://app/index.html", parent: null }],
    [
      "plain http on the app's host",
      { url: "http://app.diwan.localhost/index.html", parent: null },
    ],
    ["a sub-frame of the app's page", { url: PAGE, parent: {} }],
    ["no frame", null],
  ])("refuses %s, setup code included", (_name, frame) => {
    const { call } = setup();
    for (const channel of [
      CONTROL_PLANE_CHANNELS.getStatus,
      CONTROL_PLANE_CHANNELS.getSetupCode,
      CONTROL_PLANE_CHANNELS.retry,
    ]) {
      expect(() => call(channel, frame)).toThrow(/refused/);
    }
  });

  it("pushes every status to the window and unregisters cleanly", () => {
    const { push, sent, dispose, handlers } = setup();
    push(status);
    expect(sent).toEqual([[CONTROL_PLANE_CHANNELS.status, status]]);
    dispose();
    expect(handlers.size).toBe(0);
  });
});

describe("registerSessionIpc", () => {
  function setupSession(embeddedCode: string | null = null) {
    const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
    const ipcMain = {
      handle: (
        channel: string,
        handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
      ) => {
        handlers.set(channel, handler);
      },
      removeHandler: (channel: string) => {
        handlers.delete(channel);
      },
    } as unknown as IpcMain;
    const calls: string[] = [];
    const owners: unknown[] = [];
    const session = {
      state: () => ({ status: "signed_out", reason: null, ownerName: null }),
      createOwner: (input: unknown, setupCode: string | null) => {
        owners.push({ input, setupCode });
        return Promise.resolve({ ok: true, recoveryCodes: [] });
      },
      addPasskey: (response: unknown) => {
        calls.push("addPasskey");
        return Promise.resolve({ ok: true, response });
      },
      call: (route: { operationId: string }) => {
        calls.push(route.operationId);
        return Promise.resolve({ status: 200, body: {} });
      },
    } as unknown as OwnerSession;
    const saved: string[] = [];
    const dispose = registerSessionIpc(ipcMain, session, {
      guard,
      chooseFolder: () => Promise.resolve(null),
      saveText: (name, text) => {
        saved.push(name, text);
        return Promise.resolve(true);
      },
      copyText: () => undefined,
      embeddedSetupCode: () => embeddedCode,
    });
    const invoke = (channel: string, url: string, ...args: unknown[]) => {
      const handler = handlers.get(channel);
      if (handler === undefined) throw new Error(`no handler for ${channel}`);
      return handler(
        { senderFrame: { url, parent: null } } as unknown as IpcMainInvokeEvent,
        ...args,
      );
    };
    return { invoke, calls, dispose, handlers, saved, owners };
  }

  it("lets the page call only the owner routes it needs, and only from the app's page", async () => {
    const { invoke, calls } = setupSession();
    await invoke(SESSION_CHANNELS.call, PAGE, "listRuns", { query: { scope: "active" } });
    await invoke(SESSION_CHANNELS.call, PAGE, "createRunnerEnrollment", {});
    expect(calls).toEqual(["listRuns", "createRunnerEnrollment"]);
    expect(() => invoke(SESSION_CHANNELS.call, PAGE, "signIn", {})).toThrow(/refused/);
    expect(() => invoke(SESSION_CHANNELS.call, PAGE, "createOwner", {})).toThrow(/refused/);
    expect(() =>
      invoke(SESSION_CHANNELS.call, "https://attacker.example/", "listRuns", {}),
    ).toThrow(/refused/);
    expect(() => invoke(SESSION_CHANNELS.getSession, "file:///index.html")).toThrow(/refused/);
  });

  const OWNER = {
    fullName: "Nasr Aldin",
    preferredName: "Nasr",
    email: "nasr@example.com",
    password: "correct horse battery staple",
    timezone: "Asia/Dubai",
  };

  it("creates the owner with the embedded server's own setup code on this Mac", async () => {
    const { invoke, owners } = setupSession("ABCD-EFGH-JKMN");
    await invoke(SESSION_CHANNELS.createOwner, PAGE, { ...OWNER, setupCode: null });
    expect(owners).toEqual([{ input: OWNER, setupCode: "ABCD-EFGH-JKMN" }]);
  });

  it("creates the owner on a server with the code the owner typed", async () => {
    const { invoke, owners } = setupSession(null);
    await invoke(SESSION_CHANNELS.createOwner, PAGE, { ...OWNER, setupCode: "abcd efgh jkmn" });
    expect(owners).toEqual([{ input: OWNER, setupCode: "abcd efgh jkmn" }]);
  });

  it.each([
    ["a short password", { ...OWNER, password: "short", setupCode: null }],
    ["an unknown timezone", { ...OWNER, timezone: "Mars/Olympus", setupCode: null }],
    ["no email", { ...OWNER, email: "nasr", setupCode: null }],
    ["a malformed setup code", { ...OWNER, setupCode: "1234" }],
  ])("answers bad_request instead of creating the owner with %s", async (_name, input) => {
    const { invoke, owners } = setupSession();
    expect(await invoke(SESSION_CHANNELS.createOwner, PAGE, input)).toMatchObject({
      ok: false,
      code: "bad_request",
    });
    expect(owners).toEqual([]);
  });

  it("answers a malformed recovery code as the server would, so the page never hangs", async () => {
    const { invoke } = setupSession();
    expect(await invoke(SESSION_CHANNELS.signInWithRecoveryCode, PAGE, "K7QM-2XP")).toEqual({
      ok: false,
      code: "bad_request",
      issues: ["validation.recoveryCode"],
      retryAfterSeconds: null,
    });
  });

  it("passes on only passkey responses shaped like WebAuthn JSON", async () => {
    const { invoke, calls } = setupSession();
    expect(await invoke(SESSION_CHANNELS.addPasskey, PAGE, { id: "x" })).toMatchObject({
      ok: false,
      code: "bad_request",
    });
    await invoke(SESSION_CHANNELS.addPasskey, PAGE, {
      id: "AAAA",
      rawId: "AAAA",
      type: "public-key",
      clientExtensionResults: {},
      response: { clientDataJSON: "AAAA", attestationObject: "AAAA" },
    });
    expect(calls).toEqual(["addPasskey"]);
  });

  it("accepts only bare text, JSON and Markdown export names from the app page", async () => {
    const { invoke, saved } = setupSession();
    await invoke(SESSION_CHANNELS.saveText, PAGE, "Diwan recovery codes.txt", "AAAAA-BBBBB");
    expect(saved).toEqual(["Diwan recovery codes.txt", "AAAAA-BBBBB"]);
    const language = JSON.stringify({ "nav.library": "Library for reviews" });
    expect(await invoke(SESSION_CHANNELS.saveText, PAGE, "en.json", language)).toBe(true);
    expect(saved.slice(-2)).toEqual(["en.json", language]);
    const document = "# Refund rules\nApply the cutoff to each booking.";
    expect(await invoke(SESSION_CHANNELS.saveText, PAGE, "refund-rules.md", document)).toBe(true);
    expect(saved.slice(-2)).toEqual(["refund-rules.md", document]);
    for (const name of [
      "../../.zshrc",
      "codes.sh",
      "report.html",
      "a/b.txt",
      "a/b.json",
      "a/b.md",
    ]) {
      expect(await invoke(SESSION_CHANNELS.saveText, PAGE, name, "x")).toBe(false);
    }
    expect(saved).toHaveLength(6);
    expect(() =>
      invoke(SESSION_CHANNELS.saveText, "https://attacker.example/", "codes.txt", "x"),
    ).toThrow(/refused/);
  });

  it("answers a route input of the wrong shape with 400 instead of throwing (S6)", async () => {
    const { invoke, calls } = setupSession();
    expect(await invoke(SESSION_CHANNELS.call, PAGE, "listRuns", { query: { scope: {} } })).toEqual(
      {
        status: 400,
        body: { code: "bad_request", issues: [], retryAfterSeconds: null },
      },
    );
    expect(calls).toEqual([]);
  });

  it("unregisters cleanly", () => {
    const { dispose, handlers } = setupSession();
    dispose();
    expect(handlers.size).toBe(0);
  });
});

describe("registerWindowIpc (DIW-859)", () => {
  function windowSetup() {
    const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
    const ipcMain = {
      handle: (channel: string, handler: (event: IpcMainInvokeEvent) => unknown) => {
        handlers.set(channel, handler);
      },
      removeHandler: (channel: string) => {
        handlers.delete(channel);
      },
    } as unknown as IpcMain;
    const modes: string[] = [];
    const dispose = registerWindowIpc(ipcMain, (mode) => modes.push(mode), guard);
    const send = (mode: unknown, url = PAGE) => {
      const handler = handlers.get(WINDOW_CHANNELS.setSidebarMode);
      if (handler === undefined) throw new Error("no handler");
      return handler({ senderFrame: { url, parent: null } } as unknown as IpcMainInvokeEvent, mode);
    };
    return { handlers, modes, dispose, send };
  }

  it("passes on the sidebar mode the page reports", () => {
    const { modes, send } = windowSetup();
    send("collapsed");
    send("expanded");
    expect(modes).toEqual(["collapsed", "expanded"]);
  });

  it.each([["Collapsed"], ["rail"], [18], [null], [{ mode: "collapsed" }]])(
    "refuses %j, which is not a sidebar mode",
    (value) => {
      const { modes, send } = windowSetup();
      expect(() => send(value)).toThrow();
      expect(modes).toEqual([]);
    },
  );

  it("refuses another page, and unregisters cleanly", () => {
    const { handlers, modes, dispose, send } = windowSetup();
    expect(() => send("collapsed", "https://attacker.example/")).toThrow(/refused/);
    expect(modes).toEqual([]);
    dispose();
    expect(handlers.size).toBe(0);
  });

  it("passes on a valid app menu from the page and refuses anything else", () => {
    const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
    const menus: unknown[] = [];
    const ipcMain = {
      handle: (channel: string, handler: (event: IpcMainInvokeEvent) => unknown) => {
        handlers.set(channel, handler);
      },
      removeHandler: (channel: string) => {
        handlers.delete(channel);
      },
    } as unknown as IpcMain;
    registerWindowIpc(
      ipcMain,
      () => undefined,
      guard,
      undefined,
      (state) => menus.push(state),
    );
    const send = (state: unknown, url = PAGE) =>
      handlers.get(WINDOW_CHANNELS.setMenu)?.(
        { senderFrame: { url, parent: null } } as unknown as IpcMainInvokeEvent,
        state,
      );
    const names = [
      "about",
      "checkUpdates",
      "settings",
      "services",
      "hide",
      "hideOthers",
      "showAll",
      "quit",
    ];
    const more = ["edit", "undo", "redo", "cut", "copy", "paste", "selectAll", "view"];
    const rest = ["toggleFullScreen", "window", "minimize", "zoom", "close", "front"];
    const labels = Object.fromEntries([...names, ...more, ...rest].map((name) => [name, name]));
    const about = {
      appName: "Diwan",
      version: "Version",
      copyVersion: "Copy version info",
      checkUpdates: "Check for Updates…",
      copyright: "Copyright © 2026 Nasr Aldin. All rights reserved.",
      updatesTitle: "Updates are not available yet",
      updatesBody: "Automatic updates are not available in this build yet.",
      copied: "Copied",
    };
    send({ labels, about, settings: true, locale: "en", dark: true });
    expect(menus).toEqual([{ labels, about, settings: true, locale: "en", dark: true }]);
    expect(() => send({ labels: { about: "About" }, settings: true })).toThrow();
    expect(() =>
      send(
        { labels, about, settings: true, locale: "en", dark: true },
        "https://attacker.example/",
      ),
    ).toThrow(/refused/);
    expect(menus).toHaveLength(1);
  });
});

describe("registerPreferencesIpc", () => {
  it("merges single-field UI preference patches without resetting other saved fields", async () => {
    const dir = await mkdtemp(join(tmpdir(), "diwan-ipc-prefs-"));
    const store = new PreferencesStore(dir, ["en-GB"]);
    const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
    const ipcMain = {
      handle: (
        channel: string,
        handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
      ) => {
        handlers.set(channel, handler);
      },
      removeHandler: (channel: string) => {
        handlers.delete(channel);
      },
    } as unknown as IpcMain;

    const dispose = registerPreferencesIpc(ipcMain, store, () => undefined, guard);
    const invoke = (channel: string, url: string, ...args: unknown[]) => {
      const handler = handlers.get(channel);
      if (handler === undefined) throw new Error(`no handler for ${channel}`);
      return handler(
        { senderFrame: { url, parent: null } } as unknown as IpcMainInvokeEvent,
        ...args,
      );
    };

    await invoke(PREFERENCES_CHANNELS.setUiPreferences, PAGE, { theme: "dark" });
    await invoke(PREFERENCES_CHANNELS.setUiPreferences, PAGE, { fontCode: "jetbrains-mono" });
    const afterAccent = (await invoke(PREFERENCES_CHANNELS.setUiPreferences, PAGE, {
      accent: "teal",
    })) as Awaited<ReturnType<PreferencesStore["get"]>>;

    expect(afterAccent.ui).toMatchObject({
      theme: "dark",
      accent: "teal",
      fontCode: "jetbrains-mono",
    });

    expect(() =>
      invoke(PREFERENCES_CHANNELS.setUiPreferences, PAGE, { accent: "not-an-accent" }),
    ).toThrow();
    expect(() =>
      invoke(PREFERENCES_CHANNELS.setUiPreferences, "https://attacker.example/", {
        theme: "light",
      }),
    ).toThrow(/refused/);

    dispose();
    expect(handlers.size).toBe(0);
  });
});
