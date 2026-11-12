import { IntlMessageFormat } from "intl-messageformat";

/**
 * Element kinds of @formatjs/icu-messageformat-parser (its `TYPE` enum). That package is a
 * dependency of intl-messageformat, not of ours, so the numbers are mirrored here; a test
 * ("reads the ICU structure") fails if they ever change.
 */
export const ELEMENT = {
  literal: 0,
  argument: 1,
  number: 2,
  date: 3,
  time: 4,
  select: 5,
  plural: 6,
  pound: 7,
  tag: 8,
} as const;

interface Element {
  type: number;
  value?: string;
  options?: Record<string, { value: Element[] }>;
  pluralType?: "cardinal" | "ordinal";
  offset?: number;
  children?: Element[];
  location?: { start: { offset: number }; end: { offset: number } };
}

/** CLDR plural categories, the only words a `plural` may use besides exact values (`=0`). */
export const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"] as const;
/** `=N` with N a whole number written canonically: formatjs looks exact values up by spelling. */
const EXACT_SELECTOR = /^=(?:0|[1-9]\d*)$/;

/**
 * Most combinations of plural and select forms one message may have. Arabic needs six forms,
 * so two nested plurals give 36; the limit keeps checks and formatting cheap for any input.
 */
export const MAX_VARIANTS = 1024;

/** A part of one rendering of a message: text, a `{placeholder}` or the `#` of a plural. */
export type VariantPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "argument"; readonly name: string }
  | { readonly kind: "pound"; readonly argument: string; readonly exact: number | null };

/** One path through a message's plural and select forms. */
export type Variant = readonly VariantPart[];

/** A feature of ICU MessageFormat outside the subset every Diwan client formats (docs/21 §3). */
export type UnsupportedFeature =
  | "number"
  | "date"
  | "time"
  | "tag"
  | "selectordinal"
  | "offset"
  | "pluralSelector"
  | "tooManyVariants";

export interface MessageStructure {
  /** Names of every argument, sorted. */
  readonly arguments: readonly string[];
  /** Every `plural`, in order: its argument and its selectors as written (`one`, `=0`…). */
  readonly plurals: readonly { readonly argument: string; readonly selectors: readonly string[] }[];
  /** Every `select`, in order: its argument and its selectors. */
  readonly selects: readonly { readonly argument: string; readonly selectors: readonly string[] }[];
  /** Features outside the ICU subset, if any. Variants are empty when there are some. */
  readonly unsupported: readonly UnsupportedFeature[];
  /** Every rendering of the message, one per combination of forms. */
  readonly variants: readonly Variant[];
}

/** A message that is not valid ICU MessageFormat. */
export class IcuSyntaxError extends Error {
  /** The parser's error kind, such as `EXPECT_ARGUMENT_CLOSING_BRACE`. */
  readonly kind: string;
  /** Character offset of the problem in the message, when the parser gives one. */
  readonly offset: number | null;

  constructor(kind: string, offset: number | null) {
    super(`Not valid ICU MessageFormat: ${kind}`);
    this.name = "IcuSyntaxError";
    this.kind = kind;
    this.offset = offset;
  }
}

function parseAst(message: string): Element[] {
  try {
    // Tags are not part of the subset: `<b>` stays literal text and the markup check refuses it.
    // `other` is not forced by the parser, so a missing one is reported as a missing form.
    return new IntlMessageFormat(message, "en", undefined, {
      ignoreTag: true,
      requiresOtherClause: false,
      captureLocation: true,
    }).getAst() as Element[];
  } catch (error) {
    const located = error as { message?: string; location?: { start?: { offset?: number } } };
    throw new IcuSyntaxError(
      typeof located.message === "string" ? located.message : "INVALID",
      located.location?.start?.offset ?? null,
    );
  }
}

/** How many variants a list of elements has (product over the list, sum over each form). */
function countVariants(elements: readonly Element[]): number {
  let total = 1;
  for (const element of elements) {
    if (element.options === undefined) continue;
    let forms = 0;
    for (const option of Object.values(element.options)) {
      forms += countVariants(option.value);
      if (forms > MAX_VARIANTS) return MAX_VARIANTS + 1;
    }
    total *= Math.max(forms, 1);
    if (total > MAX_VARIANTS) return MAX_VARIANTS + 1;
  }
  return total;
}

interface PluralScope {
  argument: string;
  exact: number | null;
}

function expand(elements: readonly Element[], plural: PluralScope | null): VariantPart[][] {
  let paths: VariantPart[][] = [[]];
  for (const element of elements) {
    let next: VariantPart[][];
    if (element.type === ELEMENT.literal) {
      const part: VariantPart = { kind: "text", text: element.value ?? "" };
      next = paths.map((path) => [...path, part]);
    } else if (element.type === ELEMENT.pound) {
      // `#` outside a plural is plain text in ICU.
      const part: VariantPart =
        plural === null
          ? { kind: "text", text: "#" }
          : { kind: "pound", argument: plural.argument, exact: plural.exact };
      next = paths.map((path) => [...path, part]);
    } else if (element.type === ELEMENT.argument) {
      const part: VariantPart = { kind: "argument", name: element.value ?? "" };
      next = paths.map((path) => [...path, part]);
    } else {
      const forms: VariantPart[][] = [];
      for (const [selector, option] of Object.entries(element.options ?? {})) {
        const scope =
          element.type === ELEMENT.plural
            ? {
                argument: element.value ?? "",
                exact: EXACT_SELECTOR.test(selector) ? Number(selector.slice(1)) : null,
              }
            : plural;
        forms.push(...expand(option.value, scope));
      }
      next = paths.flatMap((path) => forms.map((form) => [...path, ...form]));
    }
    paths = next;
  }
  return paths;
}

/** The source of a plural up to its first form: `{count, plural, offset:1 `. */
function pluralHeader(message: string, element: Element): string {
  const start = element.location?.start.offset ?? 0;
  const end = element.location?.end.offset ?? message.length;
  const source = message.slice(start, end);
  const firstForm = source.indexOf("{", 1);
  return firstForm < 0 ? source : source.slice(0, firstForm);
}

/**
 * Reads a message's ICU structure: arguments, plural and select forms, features outside the
 * Diwan subset (docs/21 §3) and every variant. Throws `IcuSyntaxError` if it is not valid ICU.
 */
export function parseMessage(message: string): MessageStructure {
  const ast = parseAst(message);
  const args = new Set<string>();
  const plurals: { argument: string; selectors: string[] }[] = [];
  const selects: { argument: string; selectors: string[] }[] = [];
  const unsupported = new Set<UnsupportedFeature>();

  const walk = (elements: readonly Element[]): void => {
    for (const element of elements) {
      switch (element.type) {
        case ELEMENT.number:
          unsupported.add("number");
          break;
        case ELEMENT.date:
          unsupported.add("date");
          break;
        case ELEMENT.time:
          unsupported.add("time");
          break;
        case ELEMENT.tag:
          unsupported.add("tag");
          break;
        case ELEMENT.plural: {
          const selectors = Object.keys(element.options ?? {});
          if (element.pluralType === "ordinal") unsupported.add("selectordinal");
          // The parser gives `offset: 0` for both no offset and `offset:0`, so read the header.
          if ((element.offset ?? 0) !== 0 || /\boffset\s*:/.test(pluralHeader(message, element))) {
            unsupported.add("offset");
          }
          const known = new Set<string>(PLURAL_CATEGORIES);
          if (selectors.some((s) => !known.has(s) && !EXACT_SELECTOR.test(s))) {
            unsupported.add("pluralSelector");
          }
          plurals.push({ argument: element.value ?? "", selectors });
          break;
        }
        case ELEMENT.select:
          selects.push({
            argument: element.value ?? "",
            selectors: Object.keys(element.options ?? {}),
          });
          break;
        default:
          break;
      }
      if (element.type !== ELEMENT.literal && element.type !== ELEMENT.pound) {
        if (element.value !== undefined) args.add(element.value);
      }
      for (const option of Object.values(element.options ?? {})) walk(option.value);
      if (element.children !== undefined) walk(element.children);
    }
  };
  walk(ast);

  if (unsupported.size === 0 && countVariants(ast) > MAX_VARIANTS) {
    unsupported.add("tooManyVariants");
  }
  return {
    arguments: [...args].sort((left, right) => left.localeCompare(right)),
    plurals,
    selects,
    unsupported: [...unsupported],
    variants: unsupported.size === 0 ? expand(ast, null) : [],
  };
}

/** How to render the non-text parts of a variant. */
export interface RenderOptions {
  argument: (name: string) => string;
  pound: (argument: string, exact: number | null) => string;
}

/** Joins a variant into text. */
export function renderVariant(variant: Variant, options: RenderOptions): string {
  return variant
    .map((part) => {
      switch (part.kind) {
        case "text":
          return part.text;
        case "argument":
          return options.argument(part.name);
        case "pound":
          return options.pound(part.argument, part.exact);
      }
    })
    .join("");
}
