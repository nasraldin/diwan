import i18next, { type i18n } from "i18next";
import ICU from "i18next-icu";

import { type Locale, catalogs, locales } from "./catalogs.js";
import { intlLocale } from "./locale.js";

const isLocale = (value: string): value is Locale => (locales as readonly string[]).includes(value);

/**
 * A ready i18next instance for one UI language, with ICU MessageFormat (plurals, selects).
 *
 * - Keys are flat: `t("settings.approvals.timeout.label")`.
 * - No fallback to English: an Arabic screen never shows English (docs/19 §4). Tests keep the
 *   catalogs complete, so a missing key is a bug and shows as the key itself.
 * - Numbers in messages use Western digits in both languages (docs/16 §4).
 * - Values are not HTML-escaped here; the renderer (React) escapes them.
 */
export async function createI18n(locale: Locale): Promise<i18n> {
  const instance = i18next.createInstance();
  await instance
    .use(
      new ICU({
        parseLngForICU: (lng) => (isLocale(lng) ? intlLocale(lng) : lng),
      }),
    )
    .init({
      lng: locale,
      supportedLngs: [...locales],
      fallbackLng: false,
      resources: {
        en: { translation: catalogs.en },
        ar: { translation: catalogs.ar },
      },
      keySeparator: false,
      nsSeparator: false,
      interpolation: { escapeValue: false },
      returnNull: false,
    });
  return instance;
}
