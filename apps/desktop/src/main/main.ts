import { hostname } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { BrowserWindow, app, dialog, ipcMain, protocol, safeStorage } from "electron";

import { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import { postgresBinaries } from "../control-plane/postgres.js";
import { vendoredPath } from "../vendor/vendor.js";
import { SESSION_CHANNELS } from "./channels.js";
import { EventStream } from "./event-stream.js";
import { registerControlPlaneIpc, registerPreferencesIpc, registerSessionIpc } from "./ipc.js";
import { FileStreamCursor } from "./stream-cursor.js";
import { DATA_DIR_NAME, resolveDataDir, unpackedPath, vendorRoot } from "./paths.js";
import { type Preferences, PreferencesStore } from "./preferences.js";
import { APP_SCHEME, PAGE_URL, serveAppRequest } from "./protocol.js";
import { OwnerSession } from "./session.js";
import { safeStorageProtector } from "./safe-storage.js";

/**
 * Electron main process: the thin layer around the embedded control plane. It picks the data
 * folder, keeps one app per folder, wires the Keychain and the IPC bridge, and stops everything
 * in order before the app quits. The page is served from `diwan://app/` (src/main/protocol.ts).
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

// Before ready: the app scheme is a standard, secure origin (fetch, relative URLs, storage).
protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const preferences = new PreferencesStore(dataDir, app.getPreferredSystemLanguages());
let window: BrowserWindow | null = null;
let locale: Preferences["locale"] = "en";

/**
 * The window controls sit inside the sidebar on the start side (docs/12 §5.1): top-left in
 * English, top-right in Arabic, 24 px from the window's corner as in the Figma frames.
 */
const TRAFFIC_LIGHTS = { inset: 24, width: 52 } as const;
function placeWindowButtons(target: BrowserWindow): void {
  if (process.platform !== "darwin" || target.isDestroyed()) return;
  const [width = 0] = target.getContentSize();
  const x =
    locale === "ar" ? width - TRAFFIC_LIGHTS.inset - TRAFFIC_LIGHTS.width : TRAFFIC_LIGHTS.inset;
  target.setWindowButtonPosition({ x, y: TRAFFIC_LIGHTS.inset });
}

function createWindow(): BrowserWindow {
  const created = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: TRAFFIC_LIGHTS.inset, y: TRAFFIC_LIGHTS.inset },
    webPreferences: {
      preload: join(here, "preload.cjs"),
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
  void created.loadURL(PAGE_URL);
  return created;
}

if (!app.requestSingleInstanceLock()) {
  // Another Diwan already runs on this data folder: it gets focus, this one leaves.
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

  void app.whenReady().then(async () => {
    protocol.handle(APP_SCHEME, (request) => serveAppRequest(rendererRoot, request));
    locale = (await preferences.get()).locale;
    registerPreferencesIpc(ipcMain, preferences, (saved) => {
      locale = saved.locale;
      if (window !== null) placeWindowButtons(window);
    });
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
      embeddedEntry: unpackedPath(fileURLToPath(import.meta.resolve("@diwan/server/embedded"))),
      postgresBinaries: () => {
        const found = postgresBinaries();
        return { initdb: unpackedPath(found.initdb), postgres: unpackedPath(found.postgres) };
      },
      keyProtector: safeStorageProtector(safeStorage),
      logLevel: app.isPackaged ? "info" : "debug",
    });
    controlPlane = running;

    const send = (channel: string, value: unknown) => {
      if (window !== null && !window.webContents.isDestroyed())
        window.webContents.send(channel, value);
    };
    const session = new OwnerSession({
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
      onChange: (state) => {
        send(SESSION_CHANNELS.session, state);
        if (state.status === "signed_in") stream.start();
        else stream.stop();
      },
    });
    const stream = new EventStream({
      session,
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
    registerSessionIpc(ipcMain, session, async () => {
      const options = { properties: ["openDirectory" as const] };
      const picked =
        window === null
          ? await dialog.showOpenDialog(options)
          : await dialog.showOpenDialog(window, options);
      return picked.canceled ? null : (picked.filePaths[0] ?? null);
    });
    // The session and the event stream follow the embedded API: usable only while it is ready.
    running.subscribe((status) => {
      const url = status.phase === "ready" || status.phase === "degraded" ? status.serverUrl : null;
      void session.setServer(url).catch((error: unknown) => {
        running.logger.error({ err: error }, "session restore failed");
      });
      stream.setServer(url);
    });
    registerControlPlaneIpc(ipcMain, running, {
      targets: () => (window === null ? [] : [window.webContents]),
    });
    running.logger.info({ packaged: app.isPackaged }, "app ready");
    window = createWindow();
    void running.start();
  });
}
