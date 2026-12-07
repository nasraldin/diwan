import type { MenuItemConstructorOptions } from "electron";
import { describe, expect, it } from "vitest";

import { AppMenuState, appMenuTemplate } from "./app-menu.js";

const labels = {
  about: "About Diwan",
  checkUpdates: "Check for Updates…",
  settings: "Settings…",
  services: "Services",
  hide: "Hide Diwan",
  hideOthers: "Hide Others",
  showAll: "Show All",
  quit: "Quit Diwan",
  edit: "Edit",
  undo: "Undo",
  redo: "Redo",
  cut: "Cut",
  copy: "Copy",
  paste: "Paste",
  selectAll: "Select All",
  view: "View",
  toggleFullScreen: "Toggle Full Screen",
  window: "Window",
  minimize: "Minimize",
  zoom: "Zoom",
  close: "Close Window",
  front: "Bring All to Front",
};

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

function items(menu: MenuItemConstructorOptions): MenuItemConstructorOptions[] {
  return Array.isArray(menu.submenu) ? menu.submenu : [];
}

function build(
  settings: boolean,
  development = false,
  handlers: {
    openAbout?: () => void;
    checkForUpdates?: () => void;
    openSettings?: () => void;
  } = {},
) {
  return appMenuTemplate(
    { labels, about, settings, locale: "en", dark: true },
    {
      appName: "Diwan",
      development,
      openAbout: handlers.openAbout ?? (() => undefined),
      checkForUpdates: handlers.checkForUpdates ?? (() => undefined),
      openSettings: handlers.openSettings ?? (() => undefined),
    },
  );
}

describe("appMenuTemplate", () => {
  it("names the app menu and offers About, Check for Updates… and Settings… with ⌘,", () => {
    let opened = 0;
    let aboutOpened = 0;
    let updates = 0;
    const [app] = build(true, false, {
      openSettings: () => {
        opened += 1;
      },
      openAbout: () => {
        aboutOpened += 1;
      },
      checkForUpdates: () => {
        updates += 1;
      },
    });
    expect(app?.label).toBe("Diwan");
    const settings = items(app ?? {}).find((item) => item.label === "Settings…");
    expect(settings?.accelerator).toBe("CommandOrControl+,");
    expect(settings?.enabled).toBe(true);
    (settings?.click as () => void)();
    expect(opened).toBe(1);
    const aboutItem = items(app ?? {}).find((item) => item.label === "About Diwan");
    (aboutItem?.click as () => void)();
    expect(aboutOpened).toBe(1);
    const check = items(app ?? {}).find((item) => item.label === "Check for Updates…");
    (check?.click as () => void)();
    expect(updates).toBe(1);
    expect(items(app ?? {}).map((item) => item.role ?? item.type ?? item.label)).toEqual([
      "About Diwan",
      "Check for Updates…",
      "separator",
      "Settings…",
      "separator",
      "services",
      "separator",
      "hide",
      "hideOthers",
      "unhide",
      "separator",
      "quit",
    ]);
  });

  it("turns Settings… off while no Settings can open (signed out)", () => {
    const [app] = build(false);
    expect(items(app ?? {}).find((item) => item.label === "Settings…")?.enabled).toBe(false);
  });

  it("labels every item in the page's language and keeps the Edit shortcuts", () => {
    const menus = build(true);
    expect(menus.map((menu) => menu.label)).toEqual(["Diwan", "Edit", "View", "Window"]);
    const edit = items(menus[1] ?? {});
    expect(edit.filter((item) => item.role !== undefined).map((item) => item.role)).toEqual([
      "undo",
      "redo",
      "cut",
      "copy",
      "paste",
      "selectAll",
    ]);
    for (const item of menus.flatMap(items)) {
      if (item.type !== "separator") expect(item.label, String(item.role)).toBeTruthy();
    }
  });

  it("adds reload and the developer tools only in development", () => {
    const roles = (development: boolean) =>
      items(build(true, development)[2] ?? {}).map((item) => item.role);
    expect(roles(false)).toEqual(["togglefullscreen"]);
    expect(roles(true)).toEqual(["reload", "toggleDevTools", undefined, "togglefullscreen"]);
  });
});

describe("AppMenuState", () => {
  it("refuses a missing, empty, extra or overlong label", () => {
    expect(
      AppMenuState.safeParse({ labels, about, settings: true, locale: "en", dark: false }).success,
    ).toBe(true);
    const missing: Partial<typeof labels> = { ...labels };
    delete missing.quit;
    for (const bad of [
      { labels: missing, about, settings: true, locale: "en", dark: false },
      { labels: { ...labels, quit: " " }, about, settings: true, locale: "en", dark: false },
      { labels: { ...labels, extra: "x" }, about, settings: true, locale: "en", dark: false },
      {
        labels: { ...labels, quit: "x".repeat(81) },
        about,
        settings: true,
        locale: "en",
        dark: false,
      },
      { labels, about, settings: "yes", locale: "en", dark: false },
      { labels, about, settings: true, locale: "fr", dark: false },
      { labels, settings: true, locale: "en", dark: false },
    ]) {
      expect(AppMenuState.safeParse(bad).success).toBe(false);
    }
  });
});
