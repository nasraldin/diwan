import type { Locale } from "@diwan/i18n";
import { type FunctionComponent, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { vi } from "vitest";

import type { FirstRunActions } from "./use-first-run.js";

/**
 * Renders first-run components to HTML in node tests (vitest runs `*.test.ts` without a DOM).
 * The i18n provider and the bridge touch `window` and `document` when they load, so both are
 * stubbed before the modules are imported.
 */
vi.stubGlobal("window", { app: {} });
vi.stubGlobal("document", { documentElement: {} });
const { I18nProvider, loadTranslations } = await import("../i18n.js");
const translations = await loadTranslations();

/** HTML of `component` with `props`, in `locale`. */
export function render<P extends object>(
  component: FunctionComponent<P>,
  props: P,
  locale: Locale = "en",
): string {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { initial: locale, instances: translations },
      createElement(component, props),
    ),
  );
}

/** Every action as a spy; the components under test only render and call them. */
export function stubActions(): FirstRunActions {
  return {
    dispatch: vi.fn(),
    start: vi.fn(),
    useThisMac: vi.fn(() => Promise.resolve()),
    checkServer: vi.fn(() => Promise.resolve()),
    useServer: vi.fn(() => Promise.resolve("owner" as const)),
    retryControlPlane: vi.fn(() => Promise.resolve()),
    resetServer: vi.fn(() => Promise.resolve()),
    createOwner: vi.fn(() => Promise.resolve()),
    setUpTouchId: vi.fn(() => Promise.resolve()),
    skipTouchId: vi.fn(),
    downloadCodes: vi.fn(() => Promise.resolve()),
    copyCodes: vi.fn(() => Promise.resolve()),
    saveAbout: vi.fn(() => Promise.resolve()),
    confirmCodes: vi.fn(),
    loadCodes: vi.fn(() => Promise.resolve()),
    reauthenticate: vi.fn(() => Promise.resolve()),
    createWorkspace: vi.fn(() => Promise.resolve()),
    quickStart: vi.fn(() => Promise.resolve()),
    back: vi.fn(),
    goToStep: vi.fn(),
  };
}
