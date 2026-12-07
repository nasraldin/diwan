import { useEffect } from "react";

import type { AboutLabels, AppMenuLabels } from "../main/app-menu.js";
import { desktop } from "./bridge.js";
import { useT } from "./i18n.js";
import { useUiPrefs } from "./ui-prefs.js";

const LABEL_NAMES = [
  "about",
  "checkUpdates",
  "settings",
  "services",
  "hide",
  "hideOthers",
  "showAll",
  "quit",
  "edit",
  "undo",
  "redo",
  "cut",
  "copy",
  "paste",
  "selectAll",
  "view",
  "toggleFullScreen",
  "window",
  "minimize",
  "zoom",
  "close",
  "front",
] as const satisfies readonly (keyof AppMenuLabels)[];

function pageIsDark(theme: "system" | "light" | "dark"): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Keeps the macOS menu bar in the page's language and opens Settings when the menu asks. */
export function AppMenu(): null {
  const { t, locale } = useT();
  const { settingsAvailable, openSettings, prefs } = useUiPrefs();

  useEffect(() => {
    const labels = Object.fromEntries(
      LABEL_NAMES.map((name) => [name, t(`appMenu.${name}`)]),
    ) as AppMenuLabels;
    const about: AboutLabels = {
      appName: t("about.appName"),
      version: t("about.version"),
      copyVersion: t("about.copyVersion"),
      checkUpdates: t("appMenu.checkUpdates"),
      copyright: t("about.copyright", { year: new Date().getFullYear() }),
      updatesTitle: t("about.updatesTitle"),
      updatesBody: t("about.updatesBody"),
      copied: t("firstRun.codes.copied"),
    };
    void desktop.window.setMenu({
      labels,
      about,
      settings: settingsAvailable,
      locale,
      dark: pageIsDark(prefs.theme),
    });
  }, [t, settingsAvailable, locale, prefs.theme]);

  useEffect(
    () =>
      desktop.window.onOpenSettings(() => {
        openSettings();
      }),
    [openSettings],
  );

  return null;
}
