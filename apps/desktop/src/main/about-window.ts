import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { arch, platform, release, type as osType } from "node:os";

import { BrowserWindow, clipboard, dialog, ipcMain, type App } from "electron";

import type { AboutLabels } from "./app-menu.js";
import { aboutInfo, formatBuildDate, versionInfoText, type AboutInfo } from "./about-info.js";

export interface AboutWindowOptions {
  app: App;
  /** Parent window when the About box should sit above it. */
  parent: BrowserWindow | null;
  labels: AboutLabels;
  locale: string;
  dark: boolean;
  /** Directory that holds `preload.cjs` (the compiled main folder). */
  mainDir: string;
}

let aboutWindow: BrowserWindow | null = null;

/** Facts for this running process: version, optional commit and build time, runtime versions. */
export function collectAboutInfo(app: Pick<App, "isPackaged" | "getVersion">): AboutInfo {
  const build = app.isPackaged ? packagedBuild() : developmentBuild();
  const configuredCommit = process.env["DIWAN_COMMIT"]?.trim();
  return aboutInfo({
    version: app.getVersion(),
    commit: configuredCommit?.length ? configuredCommit : build.commit,
    builtAt: build.builtAt,
    versions: {
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      v8: process.versions.v8,
    },
    platform: platform(),
    arch: arch(),
    osType: osType(),
    osRelease: release(),
  });
}

type Build = Pick<AboutInfo, "commit" | "builtAt">;

function packagedBuild(): Build {
  try {
    return { commit: null, builtAt: statSync(process.execPath).mtime };
  } catch {
    return { commit: null, builtAt: null };
  }
}

function developmentBuild(): Build {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
  const git =
    process.platform === "win32" ? String.raw`C:\Program Files\Git\cmd\git.exe` : "/usr/bin/git";
  try {
    if (process.platform === "darwin") {
      // The system Git shim opens an installation prompt when no developer tools are selected.
      execFileSync("/usr/bin/xcode-select", ["-p"], { stdio: "ignore", timeout: 1_000 });
    }
    const [revision = "", committedAt = ""] = execFileSync(
      git,
      ["show", "-s", "--format=%H%n%cI", "HEAD"],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    )
      .trim()
      .split(/\r?\n/u);
    const date = new Date(committedAt);
    return {
      commit: revision || null,
      builtAt: Number.isNaN(date.getTime()) ? null : date,
    };
  } catch {
    return { commit: null, builtAt: null };
  }
}

function iconPath(app: App): string {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, "window-icon.png")]
    : [
        join(app.getAppPath(), "../../brand/png/diwan-app-icon-180.png"),
        join(app.getAppPath(), "../../brand/desktop/linux/256x256.png"),
      ];
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return candidates[0] ?? "";
}

/** data: URL so the sandboxed About page can show the icon (file: is blocked from a data: page). */
function iconDataUrl(app: App): string {
  const path = iconPath(app);
  if (path === "" || !existsSync(path)) return "";
  const base64 = readFileSync(path).toString("base64");
  return `data:image/png;base64,${base64}`;
}

function aboutHtml(input: {
  labels: AboutLabels;
  info: AboutInfo;
  locale: string;
  icon: string;
  dark: boolean;
}): string {
  const { labels, info, locale, icon, dark } = input;
  const versionLine = `${labels.version} ${info.version}`;
  const dateLine = info.builtAt === null ? "" : formatBuildDate(info.builtAt, new Date(), locale);
  const bg = dark ? "#2c2c2e" : "#f5f5f7";
  const fg = dark ? "#f5f5f7" : "#1d1d1f";
  const muted = dark ? "#a1a1a6" : "#6e6e73";
  const tertiary = dark ? "#8e8e93" : "#86868b";
  const buttonBg = dark ? "#3a3a3c" : "#e8e8ed";
  const buttonFg = fg;
  // Diwan accent (plummy), close to the design tokens' default accent.
  const accent = "#7c5cfc";
  const accentFg = "#ffffff";
  const escape = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const dir = locale.startsWith("ar") ? "rtl" : "ltr";
  return `<!doctype html>
<html lang="${escape(locale)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta
    http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
  />
  <title>${escape(labels.appName)}</title>
  <style>
    :root { color-scheme: ${dark ? "dark" : "light"}; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      block-size: 100%;
      overflow: hidden;
      background: ${bg};
      color: ${fg};
      font: 400 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      -webkit-user-select: none;
      user-select: none;
    }
    body {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    main {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 28px 28px 24px;
      gap: 0;
    }
    img.icon {
      inline-size: 128px;
      block-size: 128px;
      border-radius: 28px;
      margin-block-end: 20px;
    }
    h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .version {
      margin: 8px 0 0;
      color: ${muted};
      font-size: 13px;
    }
    .date {
      margin: 4px 0 0;
      color: ${tertiary};
      font-size: 12px;
    }
    .actions {
      display: flex;
      gap: 10px;
      margin-block-start: 28px;
      flex-wrap: nowrap;
      justify-content: center;
    }
    button {
      appearance: none;
      border: 0;
      border-radius: 8px;
      padding: 8px 14px;
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }
    button.secondary {
      background: ${buttonBg};
      color: ${buttonFg};
    }
    button.primary {
      background: ${accent};
      color: ${accentFg};
    }
    button:active { filter: brightness(0.95); }
    .copyright {
      margin: 28px 0 0;
      color: ${tertiary};
      font-size: 11px;
    }
  </style>
</head>
<body>
  <main>
    ${
      icon === ""
        ? ""
        : `<img class="icon" src="${escape(icon)}" alt="" width="128" height="128" />`
    }
    <h1>${escape(labels.appName)}</h1>
    <p class="version">${escape(versionLine)}</p>
    ${dateLine === "" ? "" : `<p class="date">${escape(dateLine)}</p>`}
    <div class="actions">
      <button type="button" class="secondary" id="check">${escape(labels.checkUpdates)}</button>
      <button type="button" class="primary" id="copy" data-copied="${escape(labels.copied)}">${escape(labels.copyVersion)}</button>
    </div>
    <p class="copyright">${escape(labels.copyright)}</p>
  </main>
  <script>
    const api = window.diwanAbout;
    const copy = document.getElementById("copy");
    const check = document.getElementById("check");
    const copied = copy.dataset.copied;
    const copyLabel = copy.textContent;
    copy.addEventListener("click", async () => {
      await api.copyVersionInfo();
      copy.textContent = copied;
      setTimeout(() => { copy.textContent = copyLabel; }, 2000);
    });
    check.addEventListener("click", () => { void api.checkForUpdates(); });
  </script>
</body>
</html>`;
}

/**
 * Shows the About box (or focuses it). Matches the layout of a professional Electron About
 * window: icon, name, version, build date, Check for Updates…, Copy version info, copyright.
 */
export function showAboutWindow(options: AboutWindowOptions): void {
  const { app, parent, labels, locale, dark, mainDir } = options;
  if (aboutWindow !== null && !aboutWindow.isDestroyed()) {
    aboutWindow.focus();
    return;
  }

  const info = collectAboutInfo(app);
  const icon = iconPath(app);
  const iconUrl = iconDataUrl(app);

  const win = new BrowserWindow({
    width: 400,
    height: info.builtAt === null ? 400 : 424,
    useContentSize: true,
    backgroundColor: dark ? "#2c2c2e" : "#f5f5f7",
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: labels.appName,
    ...(parent === null ? {} : { parent }),
    ...(process.platform === "darwin" || icon === "" ? {} : { icon }),
    webPreferences: {
      preload: join(mainDir, "about-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  aboutWindow = win;
  win.setMenuBarVisibility(false);

  const copy = () => {
    void clipboard.writeText(versionInfoText(info));
  };
  const checkUpdates = () => {
    void dialog.showMessageBox(win, {
      type: "info",
      message: labels.updatesTitle,
      detail: labels.updatesBody,
      buttons: ["OK"],
      defaultId: 0,
    });
  };

  ipcMain.removeHandler("app:about:copy-version");
  ipcMain.removeHandler("app:about:check-updates");
  ipcMain.handle("app:about:copy-version", ({ senderFrame }) => {
    if (!win.isDestroyed() && senderFrame === win.webContents.mainFrame) copy();
  });
  ipcMain.handle("app:about:check-updates", ({ senderFrame }) => {
    if (!win.isDestroyed() && senderFrame === win.webContents.mainFrame) checkUpdates();
  });

  win.on("closed", () => {
    if (aboutWindow === win) aboutWindow = null;
    ipcMain.removeHandler("app:about:copy-version");
    ipcMain.removeHandler("app:about:check-updates");
  });

  void win.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(
      aboutHtml({ labels, info, locale, icon: iconUrl, dark }),
    )}`,
  );
  win.once("ready-to-show", () => {
    win.show();
    win.focus();
  });
}

/**
 * Check for Updates… from the app menu: same honest notice as the About button, until
 * electron-updater ships (docs/superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md).
 */
export function showUpdatesUnavailable(options: {
  parent: BrowserWindow | null;
  title: string;
  body: string;
}): void {
  const box = {
    type: "info" as const,
    message: options.title,
    detail: options.body,
    buttons: ["OK"],
    defaultId: 0,
  };
  if (options.parent === null) {
    void dialog.showMessageBox(box);
    return;
  }
  void dialog.showMessageBox(options.parent, box);
}
