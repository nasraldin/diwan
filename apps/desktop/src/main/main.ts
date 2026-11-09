import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { BrowserWindow, app, ipcMain, safeStorage } from "electron";

import { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import { postgresBinaries } from "../control-plane/postgres.js";
import { vendoredPath } from "../vendor/vendor.js";
import { registerControlPlaneIpc } from "./ipc.js";
import { DATA_DIR_NAME, resolveDataDir, unpackedPath, vendorRoot } from "./paths.js";
import { safeStorageProtector } from "./safe-storage.js";

/**
 * Electron main process: the thin layer around the embedded control plane. It picks the data
 * folder, keeps one app per folder, wires the Keychain and the IPC bridge, and stops everything
 * in order before the app quits. The renderer page is DIW-113's; this one only carries the
 * preload bridge.
 */

app.setName(app.isPackaged ? DATA_DIR_NAME.packaged : DATA_DIR_NAME.development);
const dataDir = resolveDataDir(process.env, {
  appData: app.getPath("appData"),
  packaged: app.isPackaged,
});
// Electron's own files and its single-instance lock follow the data folder.
app.setPath("userData", dataDir);

const here = fileURLToPath(new URL(".", import.meta.url));
const pageFile = join(here, "..", "renderer", "index.html");
const pageUrl = pathToFileURL(pageFile).href;

let window: BrowserWindow | null = null;

function createWindow(): BrowserWindow {
  const created = new BrowserWindow({
    width: 1280,
    height: 800,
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
  void created.loadURL(pageUrl);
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

  void app.whenReady().then(() => {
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
    registerControlPlaneIpc(ipcMain, running, {
      trustedUrl: pageUrl,
      targets: () => (window === null ? [] : [window.webContents]),
    });
    running.logger.info({ packaged: app.isPackaged }, "app ready");
    window = createWindow();
    void running.start();
  });
}
