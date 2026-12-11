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

interface SourceLocation {
  start: { offset: number };
  end: { offset: number };
}

interface Element {
  type: number;
  value?: string;
  options?: Record<string, { value: Element[]; location?: SourceLocation }>;
  pluralType?: "cardinal" | "ordinal";
  offset?: number;
  children?: Element[];
  location?: SourceLocation;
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

/** Code-unit order: the same on every machine, whatever its locale. */
const byCodeUnit = (left: string, right: string): number => {
  if (left < right) return -1;
  return left > right ? 1 : 0;
};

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

/** Editable ICU source for the options of a top-level plural. */
export function pluralOptionSources(
  message: string,
  argument: string,
): Record<string, string> | null {
  try {
    const plural = parseAst(message).find(
      (element) => element.type === ELEMENT.plural && element.value === argument,
    );
    if (plural?.options === undefined) return null;
    const entries = Object.entries(plural.options).map(([selector, option]) => {
      const location = option.location;
      if (location === undefined) throw new Error("Missing ICU option source location");
      return [selector, message.slice(location.start.offset + 1, location.end.offset - 1)] as const;
    });
    return Object.fromEntries(entries);
  } catch (error) {
    if (error instanceof IcuSyntaxError) return null;
    throw error;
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

function expandElement(
  element: Element,
  paths: VariantPart[][],
  plural: PluralScope | null,
): VariantPart[][] {
  if (element.type === ELEMENT.literal) {
    const part: VariantPart = { kind: "text", text: element.value ?? "" };
    return paths.map((path) => [...path, part]);
  }
  if (element.type === ELEMENT.pound) {
    // `#` outside a plural is plain text in ICU.
    const part: VariantPart =
      plural === null
        ? { kind: "text", text: "#" }
        : { kind: "pound", argument: plural.argument, exact: plural.exact };
    return paths.map((path) => [...path, part]);
  }
  if (element.type === ELEMENT.argument) {
    const part: VariantPart = { kind: "argument", name: element.value ?? "" };
    return paths.map((path) => [...path, part]);
  }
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
  return paths.flatMap((path) => forms.map((form) => [...path, ...form]));
}

function expand(elements: readonly Element[], plural: PluralScope | null): VariantPart[][] {
  let paths: VariantPart[][] = [[]];
  for (const element of elements) {
    paths = expandElement(element, paths, plural);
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

const FORMAT_FEATURES: Readonly<Partial<Record<Element["type"], UnsupportedFeature>>> = {
  [ELEMENT.number]: "number",
  [ELEMENT.date]: "date",
  [ELEMENT.time]: "time",
  [ELEMENT.tag]: "tag",
};

function notePlural(
  message: string,
  element: Element,
  unsupported: Set<UnsupportedFeature>,
  plurals: { argument: string; selectors: string[] }[],
): void {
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
}

function walkMessage(
  message: string,
  elements: readonly Element[],
  args: Set<string>,
  plurals: { argument: string; selectors: string[] }[],
  selects: { argument: string; selectors: string[] }[],
  unsupported: Set<UnsupportedFeature>,
): void {
  for (const element of elements) {
    const feature = FORMAT_FEATURES[element.type];
    if (feature !== undefined) unsupported.add(feature);
    else if (element.type === ELEMENT.plural) notePlural(message, element, unsupported, plurals);
    else if (element.type === ELEMENT.select) {
      selects.push({
        argument: element.value ?? "",
        selectors: Object.keys(element.options ?? {}),
      });
    }
    if (element.type !== ELEMENT.literal && element.type !== ELEMENT.pound) {
      if (element.value !== undefined) args.add(element.value);
    }
    for (const option of Object.values(element.options ?? {})) {
      walkMessage(message, option.value, args, plurals, selects, unsupported);
    }
    if (element.children !== undefined) {
      walkMessage(message, element.children, args, plurals, selects, unsupported);
    }
  }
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

  walkMessage(message, ast, args, plurals, selects, unsupported);

  if (unsupported.size === 0 && countVariants(ast) > MAX_VARIANTS) {
    unsupported.add("tooManyVariants");
  }
  return {
    arguments: [...args].sort(byCodeUnit),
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
