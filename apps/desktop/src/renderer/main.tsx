import "@diwan/tokens/tokens.css";
import "@diwan/ui/styles.css";
import "./app.css";

import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app.js";
import { AppMenu } from "./app-menu.js";
import { desktop } from "./bridge.js";
import { I18nProvider, loadTranslations } from "./i18n.js";
import { UiPrefsProvider } from "./ui-prefs.js";

const root = document.getElementById("root");
if (root === null) throw new Error("the page has no #root");

const [preferences, instances] = await Promise.all([desktop.preferences.get(), loadTranslations()]);

createRoot(root).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <I18nProvider initial={preferences.locale} instances={instances}>
        <UiPrefsProvider initial={preferences.ui}>
          <AppMenu />
          <App />
        </UiPrefsProvider>
      </I18nProvider>
    </MotionConfig>
  </StrictMode>,
);
