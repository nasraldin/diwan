import { type Locale, type MessageKey, catalogs, locales } from "./catalogs.js";
import { type CatalogContext, catalogContext } from "./context.js";
import {
  IcuSyntaxError,
  type MessageStructure,
  type Variant,
  parseMessage,
  renderVariant,
} from "./icu.js";
import { intlLocale } from "./locale.js";
import { hasVisibleText, labelSkeleton, visibleLength } from "./skeleton.js";

/** Longest message, in characters of its ICU source (docs/21 §5). */
export const MAX_MESSAGE_LENGTH = 1000;
/** Largest pack, in bytes of its messages as UTF-8 JSON (docs/21 §5). */
export const MAX_PACK_BYTES = 2 * 1024 * 1024;

/** Problems that block import and publish (docs/21 §5). */
export const catalogErrorCodes = [
  "unknownKey",
  "invalidIcu",
  "unsupportedIcu",
  "argumentMissing",
  "argumentUnknown",
  "formMissing",
  "markup",
  "bidiOverride",
  "isolateUnbalanced",
  "empty",
  "tooLong",
  "packTooLarge",
  "protectedEmpty",
  "protectedDuplicate",
] as const;
export type CatalogErrorCode = (typeof catalogErrorCodes)[number];

/** Problems shown, acknowledged once, that never block (docs/21 §5). */
export const catalogWarningCodes = [
  "sameAsSource",
  "overMaxLength",
  "glossaryTerm",
  "unisolatedRun",
  "endPunctuation",
] as const;
export type CatalogWarningCode = (typeof catalogWarningCodes)[number];

/** One finding. `reason` is the message key that explains it, `textCheck.<code>`, with `params`. */
export interface CatalogIssue<Code extends string = CatalogErrorCode | CatalogWarningCode> {
  /** The message key, or `null` for the whole pack (`packTooLarge`). */
  readonly key: string | null;
  readonly code: Code;
  readonly reason: MessageKey;
  readonly params?: Readonly<Record<string, string | number>>;
}

export interface CatalogReport {
  readonly errors: readonly CatalogIssue<CatalogErrorCode>[];
  readonly warnings: readonly CatalogIssue<CatalogWarningCode>[];
}

/** Messages by key, as a catalog file or a bundle holds them. */
export type Messages = Readonly<Record<string, string>>;

export interface ValidateCatalogOptions {
  /**
   * The text this language is translated from: its tag and messages. For Arabic, English; for a
   * pack, its base language as resolved; for custom text in a built-in language, that language's
   * built-in catalog. Keys outside it are unknown; arguments must match it.
   */
  readonly base: { readonly tag: string; readonly messages: Messages };
  /** Translator context; defaults to the built-in `context.json`. */
  readonly context?: CatalogContext;
  /**
   * The text in force for this language without `messages` (built-in + custom text + draft).
   * Protected groups are checked on it with `messages` applied over it (docs/21 §5).
   */
  readonly resolved?: Messages;
}

const OVERRIDES = /[\u202A-\u202E]/;
const MARKUP = /<[\p{L}/!]/u;
const ISOLATE_OPEN = new Set(["\u2066", "\u2067", "\u2068"]);
const ISOLATE_CLOSE = "\u2069";
/** Invisible format characters (bidi marks and isolates, ZWJ, ZWNJ…), not counted as text. */
const FORMAT = /\p{Cf}/gu;
const PLACEHOLDER = "\uFFFC";

/** The canonical form of a BCP 47 tag (`AR-eg` → `ar-EG`); `RangeError` if it isn't one. */
export function canonicalTag(tag: string): string {
  const [canonical] = Intl.getCanonicalLocales(tag);
  if (canonical === undefined) throw new RangeError(`Not a language tag: ${tag}`);
  return canonical;
}

const isBuiltIn = (tag: string): tag is Locale => (locales as readonly string[]).includes(tag);
const numberLocale = (tag: string): string => (isBuiltIn(tag) ? intlLocale(tag) : tag);
/** Length in Unicode code points, as people count characters (not UTF-16 units). */
function codePoints(text: string): number {
  return text.length - (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0);
}
/** Bytes of a string in UTF-8 (no TextEncoder: this also runs where only ECMAScript is). */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff) {
      bytes += 4; // a surrogate pair is one code point of 4 bytes
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** Scripts written right to left (ISO 15924), for runtimes without `getTextInfo`. */
const RTL_SCRIPTS = new Set([
  "Arab",
  "Hebr",
  "Syrc",
  "Thaa",
  "Nkoo",
  "Adlm",
  "Rohg",
  "Mand",
  "Samr",
  "Yezi",
]);

/** Text direction of a language, from its script (`Intl.Locale#getTextInfo`). */
export function textDirection(tag: string): "ltr" | "rtl" {
  const locale = new Intl.Locale(tag) as Intl.Locale & {
    getTextInfo?: () => { direction?: string };
    textInfo?: { direction?: string };
  };
  const info = locale.getTextInfo?.() ?? locale.textInfo;
  if (info?.direction !== undefined) return info.direction === "rtl" ? "rtl" : "ltr";
  // Runtimes without text info: decide from the likely script.
  const script = locale.maximize().script ?? "";
  return RTL_SCRIPTS.has(script) ? "rtl" : "ltr";
}

/**
 * Latin, code or symbol runs in right-to-left text that are not wrapped in a left-to-right
 * isolate (U+2066 … U+2069). Without the isolate the bidi algorithm reorders them: `<50` shows
 * as `50<`, `09:30` can split around the text. Plain numbers and sentence punctuation need none.
 */
export function unisolatedRuns(text: string): string[] {
  const outside = text.replaceAll(/\u2066[^\u2066\u2069]*\u2069/g, " ");
  // Right-to-left scripts: Hebrew, Arabic, Syriac, Thaana, NKo… and their presentation forms.
  const runs = outside.match(/[^\s\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF«»()]+/g) ?? [];
  return runs.filter((run) => !/^[0-9]*[.…]*$/.test(run.replace(FORMAT, "")));
}

/** Whether every isolate opener (U+2066–U+2068) has its U+2069, properly nested. */
function balancedIsolates(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (ISOLATE_OPEN.has(char)) depth += 1;
    else if (char === ISOLATE_CLOSE) {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

type Ending =
  "none" | "stop" | "question" | "exclamation" | "ellipsis" | "colon" | "semicolon" | "comma";
const ENDINGS: Record<string, Ending> = {
  ".": "stop",
  "。": "stop",
  "۔": "stop",
  "।": "stop",
  "։": "stop",
  "።": "stop",
  "?": "question",
  "؟": "question",
  "？": "question",
  "!": "exclamation",
  "！": "exclamation",
  "…": "ellipsis",
  ":": "colon",
  "：": "colon",
  ";": "semicolon",
  "؛": "semicolon",
  ",": "comma",
  "،": "comma",
  "，": "comma",
};

function ending(text: string): Ending {
  // Closing quotes and brackets come after the punctuation they enclose.
  const trimmed = text.replace(FORMAT, "").replace(/[\s\p{Pf}\p{Pe}"'»]+$/u, "");
  if (trimmed.endsWith("...")) return "ellipsis";
  return ENDINGS[trimmed.at(-1) ?? ""] ?? "none";
}

const endings = (structure: MessageStructure): string[] =>
  [
    ...new Set(
      structure.variants.map((variant) =>
        ending(renderVariant(variant, { argument: () => PLACEHOLDER, pound: () => "1" })),
      ),
    ),
  ].sort((left, right) => left.localeCompare(right));

/** Text for term matching: no marks, no format characters, Arabic letter variants folded. */
function fold(text: string, tag: string): string {
  return (
    text
      .normalize("NFKD")
      .replaceAll(/[\p{M}\p{Cf}ـ]/gu, "")
      .normalize("NFC")
      .toLocaleLowerCase(tag)
      .replaceAll("ة", "ت")
      .replaceAll("ى", "ي")
      // The Arabic article, alone or after a one-letter prefix (و ف ب ك), and «لل» (ل + ال).
      .replaceAll(/(^|[^\p{L}])([وفبك]?)ال(?=\p{L}{2})/gu, "$1$2")
      .replaceAll(/(^|[^\p{L}])(و?)لل(?=\p{L}{2})/gu, "$1$2ل")
      .replaceAll(/\s+/g, " ")
  );
}

const escapeRegExp = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** An English term as a whole word or phrase, with its plural (`device`, `devices`, `stories`). */
function englishTerm(term: string): RegExp {
  const pattern = escapeRegExp(term.toLowerCase());
  const plural = pattern.endsWith("y")
    ? `(?:${pattern}|${pattern.slice(0, -1)}ies)`
    : `${pattern}(?:s|es)?`;
  return new RegExp(`(?<![\\p{L}\\p{N}])${plural}(?![\\p{L}\\p{N}])`, "iu");
}

const glossaryKeys = (Object.keys(catalogs.en) as MessageKey[]).filter((key) =>
  key.startsWith("glossary."),
);
const glossaryPatterns = new Map(glossaryKeys.map((key) => [key, englishTerm(catalogs.en[key])]));

const literalText = (structure: MessageStructure): string =>
  structure.variants
    .map((variant) => renderVariant(variant, { argument: () => " ", pound: () => " " }))
    .join("\n");

/**
 * Checks a language's messages (a whole catalog, a pack, an import file or one custom text)
 * against docs/21 §5. The same function runs in the package tests, the editor, the server, the
 * CLI and the translation loop (L2). Built-in catalogs pass with no errors and no warnings.
 *
 * The tag is read case-insensitively and canonicalised (`AR` → `ar`); only `en` and `ar`
 * themselves are the built-in languages, so `ar-EG` is a pack. Throws `RangeError` if `tag`
 * (or `base.tag`) is not a valid BCP 47 tag.
 */
export function validateCatalog(
  languageTag: string,
  messages: Messages,
  options: ValidateCatalogOptions,
): CatalogReport {
  // BCP 47 tags ignore case (RFC 5646 §2.1.1): `AR` is `ar`, `AR-eg` is `ar-EG`. Everything
  // below (built-in lookup, plural rules, glossary forms) uses the canonical form.
  const tag = canonicalTag(languageTag);
  const pluralRules = new Intl.PluralRules(tag);
  const required = new Set([...pluralRules.resolvedOptions().pluralCategories, "other"]);
  const context = options.context ?? catalogContext;
  const { base } = options;
  const sameLanguage = canonicalTag(base.tag) === tag;
  const rtl = textDirection(tag) === "rtl";
  const numbers = new Intl.NumberFormat(numberLocale(tag));
  const merged: Messages = { ...options.resolved, ...messages };
  // What a screen in this language shows (docs/21 §2): the base language under everything (a
  // pack falls back to it), the built-in catalog of a built-in language, the resolved text,
  // then this submission. Protected labels are checked on this, so leaving `resolved` out
  // can't hide a clash with a label that isn't in the submission.
  const shownBundle: Messages = {
    ...base.messages,
    ...(isBuiltIn(tag) ? catalogs[tag] : {}),
    ...options.resolved,
    ...messages,
  };
  const checkGlossary = new Intl.Locale(tag).language !== "en";

  const errors: CatalogIssue<CatalogErrorCode>[] = [];
  const warnings: CatalogIssue<CatalogWarningCode>[] = [];
  const error = (
    key: string | null,
    code: CatalogErrorCode,
    params?: Record<string, string | number>,
  ): void => {
    errors.push({ key, code, reason: `textCheck.${code}`, ...(params && { params }) });
  };
  const warn = (
    key: string,
    code: CatalogWarningCode,
    params?: Record<string, string | number>,
  ): void => {
    warnings.push({ key, code, reason: `textCheck.${code}`, ...(params && { params }) });
  };

  const parseOrNull = (text: string): MessageStructure | null => {
    try {
      return parseMessage(text);
    } catch {
      return null;
    }
  };
  const baseStructures = new Map<string, MessageStructure | null>();
  const baseStructure = (key: string): MessageStructure | null => {
    if (!baseStructures.has(key)) baseStructures.set(key, parseOrNull(base.messages[key] ?? ""));
    return baseStructures.get(key) ?? null;
  };

  const bytes = utf8Length(JSON.stringify(messages));
  if (bytes > MAX_PACK_BYTES) error(null, "packTooLarge", { bytes });

  for (const [key, text] of Object.entries(messages)) {
    if (!Object.hasOwn(base.messages, key)) {
      error(key, "unknownKey");
      continue;
    }
    const meta = context[key] ?? {};
    if (typeof text !== "string") {
      error(key, "invalidIcu");
      continue;
    }
    if (codePoints(text) > MAX_MESSAGE_LENGTH) {
      error(key, "tooLong", { max: MAX_MESSAGE_LENGTH });
      continue;
    }
    if (MARKUP.test(text)) error(key, "markup");
    if (OVERRIDES.test(text)) error(key, "bidiOverride");

    let structure: MessageStructure;
    try {
      structure = parseMessage(text);
    } catch (caught) {
      if (!(caught instanceof IcuSyntaxError)) throw caught;
      error(key, "invalidIcu", caught.offset === null ? {} : { position: caught.offset + 1 });
      continue;
    }
    if (structure.unsupported.length > 0) {
      error(key, "unsupportedIcu", { features: structure.unsupported.join(", ") });
      continue;
    }

    const shown = (variant: Variant): string =>
      renderVariant(variant, { argument: () => PLACEHOLDER, pound: () => "1" });
    // Empty means nothing visible: spaces, isolates and invisible fillers don't count.
    const isEmpty =
      !hasVisibleText(text) ||
      structure.variants.some((variant) => !hasVisibleText(shown(variant)));
    if (isEmpty) error(key, meta.protected === true ? "protectedEmpty" : "empty");
    if (!structure.variants.every((variant) => balancedIsolates(shown(variant)))) {
      error(key, "isolateUnbalanced");
    }

    const source = baseStructure(key);
    if (source !== null) {
      for (const name of source.arguments) {
        if (!structure.arguments.includes(name))
          error(key, "argumentMissing", { argument: `{${name}}` });
      }
      for (const name of structure.arguments) {
        if (!source.arguments.includes(name))
          error(key, "argumentUnknown", { argument: `{${name}}` });
      }
    }
    for (const plural of structure.plurals) {
      for (const form of required) {
        if (!plural.selectors.includes(form))
          error(key, "formMissing", { form, argument: `{${plural.argument}}` });
      }
    }
    for (const select of structure.selects) {
      if (!select.selectors.includes("other"))
        error(key, "formMissing", { form: "other", argument: `{${select.argument}}` });
    }

    // Warnings.
    if (!sameLanguage && text === base.messages[key]) warn(key, "sameAsSource");

    if (meta.maxLength !== undefined) {
      const sample = (name: string): string => {
        const value = meta.args?.[name];
        return value === undefined ? "" : String(value);
      };
      const longest = Math.max(
        ...structure.variants.map((variant) =>
          visibleLength(
            renderVariant(variant, {
              argument: sample,
              pound: (argument, exact) => {
                const value = exact ?? Number(meta.args?.[argument] ?? 0);
                return numbers.format(Number.isFinite(value) ? value : 0);
              },
            }),
          ),
        ),
      );
      if (longest > meta.maxLength)
        warn(key, "overMaxLength", { max: meta.maxLength, length: longest });
    }

    if (checkGlossary) {
      const english = Object.hasOwn(catalogs.en, key)
        ? parseOrNull(catalogs.en[key as MessageKey])
        : null;
      if (english !== null) {
        const englishText = literalText(english);
        const translated = fold(literalText(structure), tag);
        for (const [termKey, pattern] of glossaryPatterns) {
          if (meta.unrelatedTerms?.includes(termKey) === true) continue;
          const term = merged[termKey] ?? (isBuiltIn(tag) ? catalogs[tag][termKey] : undefined);
          if (term === undefined || !pattern.test(englishText)) continue;
          const forms = [term, ...(context[termKey]?.forms?.[tag] ?? [])];
          if (!forms.some((form) => translated.includes(fold(form, tag)))) {
            warn(key, "glossaryTerm", { term: catalogs.en[termKey], translation: term });
          }
        }
      }
    }

    if (rtl) {
      const runs = new Set(
        structure.variants.flatMap((variant) =>
          unisolatedRuns(
            renderVariant(variant, { argument: () => "", pound: () => "1" }).replaceAll(
              /[\u2066-\u2068]\u2069/g,
              "",
            ),
          ),
        ),
      );
      for (const run of runs) warn(key, "unisolatedRun", { run });
    }

    if (source !== null && endings(source).join() !== endings(structure).join()) {
      warn(key, "endPunctuation");
    }
  }

  // Protected groups, on the resolved text with this submission applied (docs/21 §5, §9).
  const groups = new Map<string, string[]>();
  for (const [key, meta] of Object.entries(context)) {
    if (meta.protected !== true || meta.group === undefined) continue;
    groups.set(meta.group, [...(groups.get(meta.group) ?? []), key]);
  }
  // Each label is compared by what it shows: every plural and select form, rendered with a
  // fixed marker for placeholders and a digit for `#`, folded to its confusable skeleton. Two
  // labels clash when any form of one looks like any form of the other.
  const reported = new Set(errors.map((issue) => `${issue.key ?? ""}\u0000${issue.code}`));
  const once = (key: string, code: CatalogErrorCode, params?: Record<string, string>): void => {
    if (!reported.has(`${key}\u0000${code}`)) error(key, code, params);
  };
  for (const keys of groups.values()) {
    const labels: { key: string; skeletons: Set<string> }[] = [];
    for (const key of keys) {
      const text = shownBundle[key];
      if (text === undefined) {
        // A safety label with no text at all would show its key: never skip it.
        once(key, "protectedEmpty");
        continue;
      }
      const structure = parseOrNull(text);
      if (structure === null || structure.unsupported.length > 0) {
        // Never compare raw source: a label that can't be rendered can't be checked.
        once(key, structure === null ? "invalidIcu" : "unsupportedIcu");
        continue;
      }
      const rendered = structure.variants.map((variant) =>
        renderVariant(variant, { argument: () => PLACEHOLDER, pound: () => "1" }),
      );
      if (rendered.some((form) => !hasVisibleText(form))) {
        once(key, "protectedEmpty");
        continue;
      }
      labels.push({ key, skeletons: new Set(rendered.map((form) => labelSkeleton(form, tag))) });
    }
    for (const { key, skeletons } of labels) {
      const twin = labels.find(
        (other) =>
          other.key !== key && [...other.skeletons].some((skeleton) => skeletons.has(skeleton)),
      );
      if (twin !== undefined) error(key, "protectedDuplicate", { other: twin.key });
    }
  }

  return { errors, warnings };
}
