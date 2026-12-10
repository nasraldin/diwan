/**
 * @diwan/i18n: English and Arabic message catalogs, glossary keys (docs/glossary.md,
 * docs/19-voice-and-copy.md) and the catalog validator (docs/21 §5). Keys are flat and
 * dotted; values are ICU MessageFormat.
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
export {
  type CatalogErrorCode,
  type CatalogIssue,
  type CatalogReport,
  type CatalogWarningCode,
  type Messages,
  type ValidateCatalogOptions,
  MAX_MESSAGE_LENGTH,
  MAX_PACK_BYTES,
  catalogErrorCodes,
  canonicalTag,
  catalogWarningCodes,
  textDirection,
  unisolatedRuns,
  validateCatalog,
} from "./validate.js";
export { type CatalogContext, type MessageContext, catalogContext } from "./context.js";
export {
  type MessageStructure,
  type UnsupportedFeature,
  type Variant,
  type VariantPart,
  IcuSyntaxError,
  MAX_VARIANTS,
  PLURAL_CATEGORIES,
  parseMessage,
  pluralOptionSources,
  renderVariant,
} from "./icu.js";
export { hasVisibleText, labelSkeleton } from "./skeleton.js";
