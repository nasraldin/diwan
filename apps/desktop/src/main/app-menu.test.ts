import type { MenuItemConstructorOptions } from "electron";
import { describe, expect, it } from "vitest";

import { AppMenuState, appMenuTemplate } from "./app-menu.js";

const labels = {
  about: "About Diwan",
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

function items(menu: MenuItemConstructorOptions): MenuItemConstructorOptions[] {
  return Array.isArray(menu.submenu) ? menu.submenu : [];
}

function build(settings: boolean, development = false, openSettings = () => undefined) {
  return appMenuTemplate({ labels, settings }, { appName: "Diwan", development, openSettings });
}

describe("appMenuTemplate", () => {
  it("names the app menu and offers Settings… with ⌘, that opens Settings", () => {
    let opened = 0;
    const [app] = build(true, false, () => {
      opened += 1;
    });
    expect(app?.label).toBe("Diwan");
    const settings = items(app ?? {}).find((item) => item.label === "Settings…");
    expect(settings?.accelerator).toBe("CommandOrControl+,");
    expect(settings?.enabled).toBe(true);
    (settings?.click as () => void)();
    expect(opened).toBe(1);
    expect(items(app ?? {}).map((item) => item.role ?? item.type ?? item.label)).toEqual([
      "about",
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
    expect(AppMenuState.safeParse({ labels, settings: true }).success).toBe(true);
    const missing: Partial<typeof labels> = { ...labels };
    delete missing.quit;
    for (const bad of [
      { labels: missing, settings: true },
      { labels: { ...labels, quit: " " }, settings: true },
      { labels: { ...labels, extra: "x" }, settings: true },
      { labels: { ...labels, quit: "x".repeat(81) }, settings: true },
      { labels, settings: "yes" },
    ]) {
      expect(AppMenuState.safeParse(bad).success).toBe(false);
    }
  });
});
