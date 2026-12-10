import type { MenuItemConstructorOptions } from "electron";
import { z } from "zod";

const Label = z.string().trim().min(1).max(80);
const LongLabel = z.string().trim().min(1).max(240);

/**
 * The macOS menu bar in the app's own language. Electron's role labels are English only, so the
 * page, which holds the catalogs, sends every label.
 */
export const AppMenuLabels = z
  .object({
    about: Label,
    checkUpdates: Label,
    settings: Label,
    services: Label,
    hide: Label,
    hideOthers: Label,
    showAll: Label,
    quit: Label,
    edit: Label,
    undo: Label,
    redo: Label,
    cut: Label,
    copy: Label,
    paste: Label,
    selectAll: Label,
    view: Label,
    toggleFullScreen: Label,
    window: Label,
    minimize: Label,
    zoom: Label,
    close: Label,
    front: Label,
  })
  .strict();
export type AppMenuLabels = z.infer<typeof AppMenuLabels>;

/** Strings for the custom About box (icon, version, buttons, copyright, updates notice). */
export const AboutLabels = z
  .object({
    appName: Label,
    version: Label,
    copyVersion: Label,
    checkUpdates: Label,
    copyright: LongLabel,
    updatesTitle: Label,
    updatesBody: LongLabel,
    copied: Label,
  })
  .strict();
export type AboutLabels = z.infer<typeof AboutLabels>;

/** What the page tells the menu: its labels, and whether Settings can open (signed in). */
export const AppMenuState = z
  .object({
    labels: AppMenuLabels,
    about: AboutLabels,
    settings: z.boolean(),
    locale: z.enum(["en", "ar"]),
    /** About box chrome: follows the page theme, not only the OS. */
    dark: z.boolean(),
  })
  .strict();
export type AppMenuState = z.infer<typeof AppMenuState>;

export function appMenuTemplate(
  state: AppMenuState,
  options: {
    appName: string;
    development: boolean;
    openAbout: () => void;
    checkForUpdates: () => void;
    openSettings: () => void;
  },
): MenuItemConstructorOptions[] {
  const { labels } = state;
  return [
    {
      label: options.appName,
      submenu: [
        { label: labels.about, click: options.openAbout },
        { label: labels.checkUpdates, click: options.checkForUpdates },
        { type: "separator" },
        {
          label: labels.settings,
          accelerator: "CommandOrControl+,",
          enabled: state.settings,
          click: options.openSettings,
        },
        { type: "separator" },
        { role: "services", label: labels.services },
        { type: "separator" },
        { role: "hide", label: labels.hide },
        { role: "hideOthers", label: labels.hideOthers },
        { role: "unhide", label: labels.showAll },
        { type: "separator" },
        { role: "quit", label: labels.quit },
      ],
    },
    {
      label: labels.edit,
      submenu: [
        { role: "undo", label: labels.undo },
        { role: "redo", label: labels.redo },
        { type: "separator" },
        { role: "cut", label: labels.cut },
        { role: "copy", label: labels.copy },
        { role: "paste", label: labels.paste },
        { role: "selectAll", label: labels.selectAll },
      ],
    },
    {
      label: labels.view,
      submenu: [
        ...(options.development
          ? ([
              { role: "reload" },
              { role: "toggleDevTools" },
              { type: "separator" },
            ] satisfies MenuItemConstructorOptions[])
          : []),
        { role: "togglefullscreen", label: labels.toggleFullScreen },
      ],
    },
    {
      label: labels.window,
      role: "windowMenu",
      submenu: [
        { role: "minimize", label: labels.minimize },
        { role: "zoom", label: labels.zoom },
        { role: "close", label: labels.close },
        { type: "separator" },
        { role: "front", label: labels.front },
      ],
    },
  ];
}
