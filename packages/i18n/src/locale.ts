import type { Locale } from "./catalogs.js";

/** Text direction for the root element (`<html dir>`). */
export function direction(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

/**
 * The BCP 47 tag to give `Intl` and ICU for a UI language (docs/16 §4, docs/19 §3–§4).
 * English is British, which also gives the 24-hour clock. Arabic always uses Western digits
 * (`nu-latn`): some engines and regions default Arabic to Arabic-Indic digits.
 */
export function intlLocale(locale: Locale): string {
  return locale === "ar" ? "ar-u-nu-latn" : "en-GB";
}
