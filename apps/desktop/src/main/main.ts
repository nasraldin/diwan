import { brand } from "@diwan/contracts/brand";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BrowserWindow,
  Menu,
  app,
  clipboard,
  dialog,
  ipcMain,
  powerMonitor,
  safeStorage,
  session,
} from "electron";

import { createRunnerEnrollment, RunnerEnrollment } from "@diwan/contracts";
import { attachRunner } from "../node/enroll-runner.js";
import { LocalNode } from "../node/local-node.js";
import { type AppMenuState, appMenuTemplate } from "./app-menu.js";
import { showAboutWindow, showUpdatesUnavailable } from "./about-window.js";
import { CONNECTION_CHANNELS, SESSION_CHANNELS, WINDOW_CHANNELS } from "./channels.js";
import { copyWithExpiry } from "./clipboard.js";
import { Connections } from "./connection.js";
import { EventStream } from "@diwan/api-client/desktop";
import {
  pageGuard,
  registerConnectionIpc,
  registerControlPlaneIpc,
  registerPreferencesIpc,
  registerSessionIpc,
  registerWindowIpc,
} from "./ipc.js";
import { FileStreamCursor } from "./stream-cursor.js";
import { DATA_DIR_NAME, resolveDataDir } from "./paths.js";
import { type Preferences, PreferencesStore } from "./preferences.js";
import { APP_PARTITION, pageRequestAllowed, pageUrl, serveAppRequest } from "./protocol.js";
import { relyingParty } from "./relying-party.js";
import { OwnerSession } from "./session.js";
import { safeStorageProtector } from "./safe-storage.js";
import { type SidebarMode, windowButtonPosition } from "./window-buttons.js";

/**
 * Electron main process: the thin layer around the node on this Mac. It picks the data folder,
 * keeps one app per folder, wires the Keychain and the IPC bridge, and leaves the node running
 * when the app quits. The page is served at `https://app.<rpId>/` from its own session partition
 * (src/main/protocol.ts, src/main/relying-party.ts). The node starts once the owner picks
 * "On this Mac" (first run A2), or at launch after that.
 */

app.setName(app.isPackaged ? DATA_DIR_NAME.packaged : DATA_DIR_NAME.development);
const dataDir = resolveDataDir(process.env, {
  appData: app.getPath("appData"),
  packaged: app.isPackaged,
});
// Electron's own files and its single-instance lock follow the data folder.
app.setPath("userData", dataDir);

// Record block coverage in Electron tests before Chromium starts the renderer.
if (!app.isPackaged && process.env["NODE_V8_COVERAGE"] !== undefined) {
  const jsFlags = app.commandLine.getSwitchValue("js-flags");
  const coverageFlags = "--no-opt --no-maglev --no-sparkplug --no-compilation-cache";
  app.commandLine.appendSwitch("js-flags", `${jsFlags} ${coverageFlags}`.trim());
}

const here = fileURLToPath(new URL(".", import.meta.url));
const rendererRoot = join(here, "..", "renderer");

/** The node program: `DIWAN_BINARY` in tests, beside the packaged app, or the build output in development. */
function nodeBinary(): string {
  const fromEnv = process.env["DIWAN_BINARY"];
  if (!app.isPackaged && fromEnv !== undefined && fromEnv !== "") return fromEnv;
  const name = process.platform === "win32" ? `${brand.slug}.exe` : brand.slug;
  if (app.isPackaged) return join(process.resourcesPath, name);
  return fileURLToPath(new URL(`../${name}`, import.meta.url));
}

/** The WebAuthn relying party: packaging writes it under `passkeys` in package.json. */
const packagedMetadata = (
  JSON.parse(readFileSync(join(app.getAppPath(), "package.json"), "utf8")) as { passkeys?: unknown }
).passkeys;
const rp = relyingParty(app.isPackaged ? {} : process.env, packagedMetadata);
const guard = pageGuard(rp.pageOrigin);

const preferences = new PreferencesStore(dataDir, app.getPreferredSystemLanguages());
let window: BrowserWindow | null = null;
let locale: Preferences["locale"] = "en";
/** True once Quit / Cmd+Q / a signal starts tearing the process down. */
let isQuitting = false;
let initialized = false;

/** How the page draws its sidebar; a new page starts expanded and reports any change. */
let sidebarMode: SidebarMode = "expanded";

/**
 * The window controls sit inside the sidebar on the start side (docs/12 §5.1): top-left in
 * English, top-right in Arabic; 24 px from the corner when the sidebar is expanded, centred
 * over the rail when it is collapsed. Runs on every change of mode, language or window size.
 */
function placeWindowButtons(target: BrowserWindow): void {
  if (process.platform !== "darwin" || target.isDestroyed()) return;
  const [contentWidth = 0] = target.getContentSize();
  target.setWindowButtonPosition(windowButtonPosition({ mode: sidebarMode, locale, contentWidth }));
}

/** The page's last menu state: kept so closing the window can turn Settings… off. */
let menuState: AppMenuState | null = null;

function applyMenu(state: AppMenuState): void {
  menuState = state;
  if (process.platform !== "darwin") return;
  const openAbout = () => {
    showAboutWindow({
      app,
      parent: window,
      labels: { ...state.about, appName: app.name },
      locale: state.locale,
      dark: state.dark,
      mainDir: here,
    });
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      appMenuTemplate(state, {
        appName: app.name,
        development: !app.isPackaged,
        openAbout,
        checkForUpdates: () => {
          showUpdatesUnavailable({
            parent: window,
            title: state.about.updatesTitle,
            body: state.about.updatesBody,
          });
        },
        openSettings: () => {
          if (window === null || window.webContents.isDestroyed()) return;
          window.show();
          window.focus();
          window.webContents.send(WINDOW_CHANNELS.openSettings);
        },
      }),
    ),
  );
}

function createWindow(): BrowserWindow {
  sidebarMode = "expanded";
  const created = new BrowserWindow({
    ...(process.platform === "linux"
      ? {
          icon: app.isPackaged
            ? join(process.resourcesPath, "window-icon.png")
            : join(app.getAppPath(), "../../brand/desktop/linux/256x256.png"),
        }
      : {}),
    ...(process.platform === "win32" && !app.isPackaged
      ? { icon: join(app.getAppPath(), "../../brand/desktop/windows/icon.ico") }
      : {}),
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: windowButtonPosition({
      mode: sidebarMode,
      locale: "en",
      contentWidth: 0,
    }),
    webPreferences: {
      preload: join(here, "preload.cjs"),
      partition: APP_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  created.webContents.on("will-navigate", (event) => {
    event.preventDefault();
  });
  created.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  // macOS: the red traffic light hides the UI; the process and the node stay up
  // (docs/03 §2.7). Dock / activate shows the same window instead of a cold reload.
  created.on("close", (event) => {
    if (process.platform === "darwin" && !isQuitting) {
      event.preventDefault();
      created.hide();
    }
  });
  created.on("closed", () => {
    if (window === created) window = null;
    if (menuState?.settings === true) applyMenu({ ...menuState, settings: false });
  });
  created.on("resize", () => {
    placeWindowButtons(created);
  });
  placeWindowButtons(created);
  void created.loadURL(pageUrl(rp.pageOrigin));
  return created;
}

/** Activation requests must wait for the renderer protocol and IPC registration. */
function showDesktopWindow(): void {
  if (!initialized || isQuitting) return;
  if (window === null) {
    window = createWindow();
    return;
  }
  if (window.isMinimized()) window.restore();
  if (!window.isVisible()) window.show();
  window.focus();
}

if (!app.requestSingleInstanceLock()) {
  // Another Diwan already runs on this data folder: it gets focus, this one leaves.
  app.quit();
} else {
  app.on("second-instance", showDesktopWindow);
  app.on("activate", showDesktopWindow);

  // macOS apps stay open without windows. The node keeps running either way (docs/03 §2.7).
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("before-quit", () => {
    isQuitting = true;
  });

  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
    process.on(signal, () => {
      isQuitting = true;
      app.quit();
    });
  }

  // Electron emits ready after the main entry point finishes evaluating.
  app.once("ready", () => {
    void initializeDesktop();
  });

  async function initializeDesktop(): Promise<void> {
    // A packaged app carries its icon (electron-builder); a development run would show
    // Electron's own in the Dock.
    if (!app.isPackaged && process.platform === "darwin") {
      app.dock?.setIcon(join(app.getAppPath(), "../../brand/desktop/linux/512x512.png"));
    }
    // The window's partition answers only the app's origin, from the renderer folder; any
    // other request it makes never reaches the network (src/main/protocol.ts).
    const pageSession = session.fromPartition(APP_PARTITION);
    pageSession.protocol.handle("https", (request) =>
      serveAppRequest(rendererRoot, rp.pageOrigin, request),
    );
    pageSession.protocol.handle("http", () => new Response(null, { status: 404 }));
    // The page needs no browser permission (camera, location, notifications, devices…): its
    // clipboard and file saves go through the bridge. Refuse every request and check.
    pageSession.setPermissionRequestHandler((_contents, _permission, callback) => {
      callback(false);
    });
    pageSession.setPermissionCheckHandler(() => false);
    pageSession.setDevicePermissionHandler(() => false);
    // Defence in depth behind the CSP: nothing but the app's own origin leaves the page,
    // WebSockets included (protocol.handle does not see them).
    pageSession.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !pageRequestAllowed(details.url, rp.pageOrigin) });
    });
    // Passkeys (ADR-0014). Touch ID needs the `keychain-access-groups` entitlement and platform
    // passkeys Associated Domains: both only in a build the owner signs (docs/14 §3).
    if (process.platform === "darwin" && (rp.keychainAccessGroup !== null || rp.platformPasskeys)) {
      app.configureWebAuthn({
        ...(rp.keychainAccessGroup === null
          ? {}
          : { touchID: { keychainAccessGroup: rp.keychainAccessGroup } }),
        platformPasskeys: rp.platformPasskeys,
      });
    }
    // One owner per Diwan: a discoverable Touch ID sign-in has one account to pick. Without a
    // listener Electron cancels every discoverable Touch ID request.
    pageSession.on("select-webauthn-account", (_event, details, callback) => {
      callback(details.accounts[0]?.credentialId ?? null);
    });

    locale = (await preferences.get()).locale;
    registerPreferencesIpc(
      ipcMain,
      preferences,
      (saved) => {
        locale = saved.locale;
        if (window !== null) placeWindowButtons(window);
      },
      guard,
    );
    registerWindowIpc(
      ipcMain,
      (mode) => {
        sidebarMode = mode;
        if (window !== null) placeWindowButtons(window);
      },
      guard,
      (action) => {
        if (window === null || window.isDestroyed()) return;
        if (action === "close") window.close();
        else if (action === "minimize") window.minimize();
        else if (window.isMaximized()) window.unmaximize();
        else window.maximize();
      },
      applyMenu,
    );
    const nodeRoot =
      app.isPackaged || process.env["APP_DATA_DIR"] === undefined
        ? undefined
        : (() => {
            // Canonicalize symlinks (e.g. macOS /tmp -> /private/tmp) so diwan's PostgreSQL
            // process-path check matches the real command line of the running server.
            mkdirSync(dataDir, { recursive: true });
            return join(realpathSync(dataDir), "node");
          })();
    const running = new LocalNode({
      binary: nodeBinary(),
      packaged: app.isPackaged,
      ...(nodeRoot === undefined ? {} : { root: nodeRoot }),
      rpId: rp.rpId,
      origins: rp.serverOrigins,
    });

    const send = (channel: string, value: unknown) => {
      if (window !== null && !window.webContents.isDestroyed())
        window.webContents.send(channel, value);
    };
    const ownerSession = new OwnerSession({
      dataDir,
      protector: safeStorageProtector(safeStorage),
      device: () => ({
        name:
          hostname()
            .replace(/\.local$/, "")
            .slice(0, 80) || "Mac",
        platform: "macos",
        locale,
      }),
      // First-run progress for the place the owner was created on (resume, docs/17 §4).
      onCreating: async (place) => {
        await preferences.setFirstRunProgress({
          place,
          codesSaved: false,
          touchIdDecided: false,
          creating: true,
        });
      },
      onOwnerCreated: async (place) => {
        await preferences.setFirstRunProgress({
          place,
          codesSaved: false,
          touchIdDecided: false,
          creating: false,
        });
      },
      onCreateRefused: async (place) => {
        const current = (await preferences.get()).firstRun;
        if (current?.place === place && current.creating)
          await preferences.setFirstRunProgress(null);
      },
      onChange: (state) => {
        send(SESSION_CHANNELS.session, state);
        if (state.status === "signed_in") stream.start();
        else stream.stop();
      },
    });
    const stream = new EventStream({
      session: ownerSession,
      cursor: new FileStreamCursor(dataDir),
      onMalformed: (detail) => {
        running.logger.warn({ detail }, "ignored a malformed event stream frame");
      },
      onEvent: (event) => {
        send(SESSION_CHANNELS.event, event);
      },
      onConnected: (connected) => {
        send(SESSION_CHANNELS.connected, connected);
      },
    });
    ipcMain.handle(
      SESSION_CHANNELS.streamStatus,
      guard(() => stream.status()),
    );
    powerMonitor.on("suspend", () => {
      stream.suspend();
    });
    powerMonitor.on("resume", () => {
      stream.resume();
    });
    app.once("will-quit", () => {
      stream.stop();
    });
    const pointAt = (url: string | null, place: string | null) => {
      const socket = place === "this_mac" ? running.socketPath() : null;
      ownerSession.setLocalSocket(socket);
      stream.setLocalFetch(socket === null ? null : (running.socketFetch() ?? null));
      void ownerSession.setServer(url, place).catch((error: unknown) => {
        running.logger.error({ err: error }, "session restore failed");
      });
      stream.setServer(url);
    };
    const embeddedUrl = () => {
      const status = running.status();
      return status.phase === "ready" || status.phase === "degraded" ? status.serverUrl : null;
    };
    const connections = new Connections({
      preferences,
      embedded: {
        start: () => running.start(),
        stop: () => running.stop(),
        serverUrl: embeddedUrl,
        socketFetch: () => running.socketFetch(),
        setupCode: () => running.setupCode(),
      },
      onServerUrl: pointAt,
      onChange: (state) => {
        send(CONNECTION_CHANNELS.state, state);
      },
      // Signed in, or a saved session still being checked: where Diwan runs stays put (S1).
      signedIn: () => ownerSession.state().status === "signed_in" || ownerSession.checking(),
      onError: (error) => {
        running.logger.error({ err: error }, "control plane start failed");
      },
    });
    registerConnectionIpc(ipcMain, connections, guard);
    let enablingRunner: Promise<boolean> | undefined;
    const enableRunner = async () => {
      const url = running.serverUrl();
      if (
        !url ||
        connections.state().kind !== "this_mac" ||
        ownerSession.state().status !== "signed_in"
      )
        return false;
      const picked = await dialog.showOpenDialog({
        defaultPath: join(homedir(), "Diwan"),
        properties: ["openDirectory", "createDirectory"],
      });
      const home = picked.filePaths[0];
      if (picked.canceled || !home) return true;
      if (connections.state().kind !== "this_mac" || running.serverUrl() !== url) return false;
      const answer = await ownerSession.call(createRunnerEnrollment, {});
      if (
        answer.status !== 201 ||
        connections.state().kind !== "this_mac" ||
        running.serverUrl() !== url
      )
        return false;
      const { token } = RunnerEnrollment.parse(answer.body);
      await attachRunner(nodeBinary(), nodeRoot, url, home, token);
      return true;
    };
    ipcMain.handle(
      SESSION_CHANNELS.enableRunner,
      guard(() => {
        enablingRunner ??= enableRunner()
          .catch(() => false)
          .finally(() => {
            enablingRunner = undefined;
          });
        return enablingRunner;
      }),
    );
    registerSessionIpc(ipcMain, ownerSession, {
      guard,
      chooseFolder: async () => {
        const options = { properties: ["openDirectory" as const] };
        const picked =
          window === null
            ? await dialog.showOpenDialog(options)
            : await dialog.showOpenDialog(window, options);
        return picked.canceled ? null : (picked.filePaths[0] ?? null);
      },
      chooseImage: async () => {
        const options = {
          properties: ["openFile" as const],
          filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
        };
        const picked =
          window === null
            ? await dialog.showOpenDialog(options)
            : await dialog.showOpenDialog(window, options);
        const filePath = picked.filePaths[0];
        if (picked.canceled || !filePath) return null;
        const buf = await readFile(filePath);
        if (buf.byteLength > 8 * 1024 * 1024) return null;
        const ext = filePath.split(".").pop()?.toLowerCase() ?? "png";
        const mime = ext === "jpg" ? "jpeg" : ext;
        return `data:image/${mime};base64,${buf.toString("base64")}`;
      },
      saveText: async (defaultName, text) => {
        const extension = extname(defaultName).slice(1);
        const format: Record<string, string> = { json: "JSON", md: "Markdown", txt: "Text" };
        const options = {
          defaultPath: join(app.getPath("documents"), defaultName),
          filters: [{ name: format[extension] ?? "Text", extensions: [extension] }],
        };
        const picked =
          window === null
            ? await dialog.showSaveDialog(options)
            : await dialog.showSaveDialog(window, options);
        if (picked.canceled || picked.filePath === "") return false;
        await writeFile(picked.filePath, text, { mode: 0o600 });
        return true;
      },
      copyText: (text) =>
        copyWithExpiry(clipboard, text, {
          onError: (error) => {
            running.logger.warn({ err: error }, "could not clear the clipboard");
          },
        }),
      embeddedSetupCode: () => connections.embeddedSetupCode(),
    });
    // On this Mac, the session and the event stream follow the embedded API: usable only while
    // it is ready. On a server they stay on its URL.
    running.subscribe(() => {
      if (connections.state().kind === "this_mac") pointAt(embeddedUrl(), "this_mac");
    });
    registerControlPlaneIpc(ipcMain, running, {
      targets: () => (window === null ? [] : [window.webContents]),
      guard,
    });
    running.logger.info({ packaged: app.isPackaged, rpId: rp.rpId }, "app ready");
    await connections.start();
    initialized = true;
    showDesktopWindow();
  }
}
