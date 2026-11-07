import ar from "./locales/ar.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };

/** UI languages, as `Locale` in @diwan/contracts. */
export const locales = ["en", "ar"] as const;
export type Locale = (typeof locales)[number];

/** Every message key. English is the reference catalog; a test keeps Arabic identical. */
export type MessageKey = keyof typeof en;

/** One language's messages: ICU MessageFormat strings by flat, dotted key. */
export type Catalog = Readonly<Record<MessageKey, string>>;

/** The English and Arabic catalogs. Keys are flat (`settings.approvals.timeout.label`), never nested. */
export const catalogs: Readonly<Record<Locale, Catalog>> = Object.freeze({
  en: Object.freeze(en),
  ar: Object.freeze(ar satisfies Catalog),
});

const keys = new Set<string>(Object.keys(en));

/** Whether a string is a key in the catalogs, e.g. a `validation.*` message carried by a Zod issue. */
export function isMessageKey(value: string): value is MessageKey {
  return keys.has(value);
}
