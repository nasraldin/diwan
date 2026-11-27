import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { BrowserWindow, app, clipboard, dialog, ipcMain, safeStorage, session } from "electron";

import { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import { postgresBinaries } from "../control-plane/postgres.js";
import { vendoredPath } from "../vendor/vendor.js";
import { CONNECTION_CHANNELS, SESSION_CHANNELS } from "./channels.js";
import { copyWithExpiry } from "./clipboard.js";
import { Connections } from "./connection.js";
import { EventStream } from "./event-stream.js";
import {
  pageGuard,
  registerConnectionIpc,
  registerControlPlaneIpc,
  registerPreferencesIpc,
  registerSessionIpc,
  registerWindowIpc,
} from "./ipc.js";
import { FileStreamCursor } from "./stream-cursor.js";
import { DATA_DIR_NAME, resolveDataDir, unpackedPath, vendorRoot } from "./paths.js";
import { type Preferences, PreferencesStore } from "./preferences.js";
import { APP_PARTITION, pageRequestAllowed, pageUrl, serveAppRequest } from "./protocol.js";
import { relyingParty } from "./relying-party.js";
import { OwnerSession } from "./session.js";
import { safeStorageProtector } from "./safe-storage.js";
import { type SidebarMode, windowButtonPosition } from "./window-buttons.js";

/**
 * Electron main process: the thin layer around the embedded control plane. It picks the data
 * folder, keeps one app per folder, wires the Keychain and the IPC bridge, and stops everything
 * in order before the app quits. The page is served at `https://app.<rpId>/` from its own
 * session partition (src/main/protocol.ts, src/main/relying-party.ts). The embedded control
 * plane starts once the owner picks "On this Mac" (first run A2), or at launch after that.
 */

app.setName(app.isPackaged ? DATA_DIR_NAME.packaged : DATA_DIR_NAME.development);
const dataDir = resolveDataDir(process.env, {
  appData: app.getPath("appData"),
  packaged: app.isPackaged,
});
// Electron's own files and its single-instance lock follow the data folder.
app.setPath("userData", dataDir);

const here = fileURLToPath(new URL(".", import.meta.url));
const rendererRoot = join(here, "..", "renderer");

/** The WebAuthn relying party: packaging writes it under `passkeys` in package.json. */
const packagedMetadata = (
  JSON.parse(readFileSync(join(app.getAppPath(), "package.json"), "utf8")) as { passkeys?: unknown }
).passkeys;
const rp = relyingParty(app.isPackaged ? {} : process.env, packagedMetadata);
const guard = pageGuard(rp.pageOrigin);

const preferences = new PreferencesStore(dataDir, app.getPreferredSystemLanguages());
let window: BrowserWindow | null = null;
let locale: Preferences["locale"] = "en";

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

function createWindow(): BrowserWindow {
  sidebarMode = "expanded";
  const created = new BrowserWindow({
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
  created.on("closed", () => {
    if (window === created) window = null;
  });
  created.on("resize", () => {
    placeWindowButtons(created);
  });
  placeWindowButtons(created);
  void created.loadURL(pageUrl(rp.pageOrigin));
  return created;
}

if (!app.requestSingleInstanceLock()) {
  // Another Moca Studio already runs on this data folder: it gets focus, this one leaves.
  app.quit();
} else {
  const vendor = vendorRoot({
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
  });
  let controlPlane: EmbeddedControlPlane | null = null;
  let stopped = false;

  app.on("second-instance", () => {
    if (window === null) {
      window = createWindow();
      return;
    }
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  app.on("activate", () => {
    if (window === null && app.isReady()) window = createWindow();
  });

  // macOS apps stay open without windows; the control plane keeps running (docs/03 §2.7).
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  // Ordered stop (API → Temporal → Postgres) before the process exits.
  app.on("before-quit", (event) => {
    if (stopped || controlPlane === null) return;
    event.preventDefault();
    const running = controlPlane;
    void running
      .stop()
      .catch((error: unknown) => {
        running.logger.error({ err: error }, "control plane stop failed");
      })
      .finally(() => {
        running.logger.info("app quitting");
        running.closeLogs();
        stopped = true;
        app.quit();
      });
  });
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
    process.on(signal, () => {
      app.quit();
    });
  }

  // Not a top-level await: Electron emits `ready` only after the ESM entry has finished
  // evaluating, so awaiting it here would never return.
  void app.whenReady().then(async () => {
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
    // One owner per Moca Studio: a discoverable Touch ID sign-in has one account to pick. Without a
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
    );
    const running = new EmbeddedControlPlane({
      dataDir,
      // The guard, the API and Postgres run outside Electron, so packaged they are the
      // unpacked copies (an asar is readable only by Electron itself).
      runtime: {
        nodePath: vendoredPath(vendor, "node"),
        guardPath: unpackedPath(
          fileURLToPath(new URL("../control-plane/guard.js", import.meta.url)),
        ),
      },
      temporalPath: vendoredPath(vendor, "temporal"),
      embeddedEntry: unpackedPath(fileURLToPath(import.meta.resolve("@repo/server/embedded"))),
      postgresBinaries: () => {
        const found = postgresBinaries();
        return { initdb: unpackedPath(found.initdb), postgres: unpackedPath(found.postgres) };
      },
      keyProtector: safeStorageProtector(safeStorage),
      logLevel: app.isPackaged ? "info" : "debug",
      webauthn: { rpId: rp.rpId, origins: rp.serverOrigins },
    });
    controlPlane = running;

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
    const pointAt = (url: string | null, place: string | null) => {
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
        setupCode: () => running.setupCode(),
      },
      onServerUrl: pointAt,
      onChange: (state) => {
        send(CONNECTION_CHANNELS.state, state);
      },
      // Signed in, or a saved session still being checked: where Moca Studio runs stays put (S1).
      signedIn: () => ownerSession.state().status === "signed_in" || ownerSession.checking(),
      onError: (error) => {
        running.logger.error({ err: error }, "control plane start failed");
      },
    });
    registerConnectionIpc(ipcMain, connections, guard);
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
      saveText: async (defaultName, text) => {
        const options = {
          defaultPath: join(app.getPath("documents"), defaultName),
          filters: [{ name: "Text", extensions: ["txt"] }],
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
    window = createWindow();
  });
}
