import { brand } from "@diwan/contracts/brand";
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
 *   catalogs complete, so a missing key is a bug and shows as the key itself. So does a
 *   message that cannot be formatted, such as a plural without its value.
 * - Numbers in messages use Western digits in both languages (docs/16 §4).
 * - Values are not HTML-escaped here; the renderer (React) escapes them.
 */
export async function createI18n(locale: Locale): Promise<i18n> {
  const instance = i18next.createInstance();
  await instance
    .use(
      new ICU({
        parseLngForICU: (lng) => (isLocale(lng) ? intlLocale(lng) : lng),
        // A message that cannot be formatted (a missing plural value) shows its key, as a
        // missing key does, never raw ICU source.
        parseErrorHandler: (_error, key) => key,
      }),
    )
    .init({
      lng: locale,
      supportedLngs: [...locales],
      fallbackLng: false,
      // Copies: i18next writes into its resources (addResource), and the shared catalogs are frozen.
      resources: {
        en: { translation: { ...catalogs.en } },
        ar: { translation: { ...catalogs.ar } },
      },
      keySeparator: false,
      nsSeparator: false,
      interpolation: { escapeValue: false, defaultVariables: { brand: brand.name[locale] } },
      returnNull: false,
    });
  return instance;
}
