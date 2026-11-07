/**
 * @diwan/i18n: English and Arabic message catalogs and glossary keys (docs/glossary.md,
 * docs/19-voice-and-copy.md). Keys are flat and dotted; values are ICU MessageFormat.
 */
export {
  type Catalog,
  type Locale,
  type MessageKey,
  catalogs,
  isMessageKey,
  locales,
} from "./catalogs.js";
export { direction, intlLocale } from "./locale.js";
export { type IssueCode, type IssueLike, issueCodes, validationMessageKey } from "./validation.js";
export { createI18n } from "./create.js";
