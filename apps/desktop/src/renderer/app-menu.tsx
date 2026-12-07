import { useEffect } from "react";

import type { AppMenuLabels } from "../main/app-menu.js";
import { desktop } from "./bridge.js";
import { useT } from "./i18n.js";
import { useUiPrefs } from "./ui-prefs.js";

const LABEL_NAMES = [
  "about",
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

/** Keeps the macOS menu bar in the page's language and opens Settings when the menu asks. */
export function AppMenu(): null {
  const { t } = useT();
  const { settingsAvailable, openSettings } = useUiPrefs();

  useEffect(() => {
    const labels = Object.fromEntries(
      LABEL_NAMES.map((name) => [name, t(`appMenu.${name}`)]),
    ) as AppMenuLabels;
    void desktop.window.setMenu({ labels, settings: settingsAvailable });
  }, [t, settingsAvailable]);

  useEffect(
    () =>
      desktop.window.onOpenSettings(() => {
        openSettings();
      }),
    [openSettings],
  );

  return null;
}
