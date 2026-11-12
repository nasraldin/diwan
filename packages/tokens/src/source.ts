/**
 * Reads and validates figma/variables.json, the export of the Figma variables
 * (figma/export-variables.js), and turns it into the token set the emitters use.
 *
 * Names are never invented here: every CSS custom property and Swift member comes from the
 * variable's Figma code syntax. A variable without valid code syntax fails the build.
 */

/** A value as exported: a hex colour, a number, a string, or an alias to another variable. */
export type FigmaValue = string | number | { readonly alias: string };

export interface FigmaVariable {
  readonly name: string;
  readonly type: "COLOR" | "FLOAT" | "STRING";
  readonly codeSyntax: { readonly WEB?: string; readonly iOS?: string };
  readonly values: Readonly<Record<string, FigmaValue>>;
}

export interface FigmaCollection {
  readonly name: string;
  readonly modes: readonly string[];
  readonly variables: readonly FigmaVariable[];
}

export interface FigmaExport {
  readonly fileKey: string;
  readonly collections: readonly FigmaCollection[];
}

/** Fields every token carries: the Figma name and its WEB code syntax. */
interface TokenBase {
  /** Figma variable name, e.g. `bg/canvas`. */
  readonly name: string;
  /** WEB code syntax, e.g. `var(--dw-bg-canvas)`. */
  readonly css: string;
  /** The custom property inside `css`, e.g. `--dw-bg-canvas`. */
  readonly property: string;
}

/** Fields of tokens that Swift exposes. */
interface SwiftToken extends TokenBase {
  /** iOS code syntax, e.g. `Color.dw.bgCanvas`. */
  readonly ios: string;
  /** The member name inside `ios`, e.g. `bgCanvas`. */
  readonly member: string;
}

export interface PrimitiveToken extends TokenBase {
  /** `#RRGGBB` or `#RRGGBBAA`. */
  readonly value: string;
}

/** One theme's value of a semantic colour. */
export interface ColorValue {
  /** The primitive it aliases (e.g. `ink/50`), or undefined for a literal colour. */
  readonly alias: string | undefined;
  /** The resolved colour, `#RRGGBB` or `#RRGGBBAA`. */
  readonly hex: string;
}

export interface ColorToken extends SwiftToken {
  readonly light: ColorValue;
  readonly dark: ColorValue;
}

export interface DimensionToken extends SwiftToken {
  /** Points (Swift) and pixels (CSS). */
  readonly value: number;
}

export type LanguageToken = SwiftToken &
  (
    | { readonly kind: "string"; readonly en: string; readonly ar: string }
    | { readonly kind: "number"; readonly en: number; readonly ar: number }
  );

export interface TokenSet {
  readonly fileKey: string;
  readonly primitives: readonly PrimitiveToken[];
  readonly colors: readonly ColorToken[];
  readonly dimensions: readonly DimensionToken[];
  readonly language: readonly LanguageToken[];
}

/** The export does not match what the generator expects. Lists every problem found. */
export class TokenSourceError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`figma/variables.json is not a valid token source:\n- ${problems.join("\n- ")}`);
    this.name = "TokenSourceError";
    this.problems = problems;
  }
}

/** The collections and modes the generator knows how to emit, in Figma's names. */
export const COLLECTIONS = {
  Primitives: { modes: ["Value"], types: ["COLOR"], swiftPrefix: undefined },
  Color: { modes: ["Light", "Dark"], types: ["COLOR"], swiftPrefix: "Color.dw." },
  Dimension: { modes: ["Default"], types: ["FLOAT"], swiftPrefix: "CGFloat.dw." },
  Language: {
    modes: ["English", "العربية"],
    types: ["FLOAT", "STRING"],
    swiftPrefix: "dwLanguage.",
  },
} as const;

type CollectionName = keyof typeof COLLECTIONS;

const CSS_SYNTAX = /^var\((--dw-[a-z0-9]+(?:-[a-z0-9]+)*)\)$/;
const SWIFT_MEMBER = /^[a-z][A-Za-z0-9]*$/;
/** Swift keywords that a lowerCamelCase member could collide with. */
const SWIFT_KEYWORDS = new Set([
  "associatedtype",
  "break",
  "case",
  "catch",
  "class",
  "continue",
  "default",
  "defer",
  "deinit",
  "do",
  "else",
  "enum",
  "extension",
  "fallthrough",
  "false",
  "fileprivate",
  "for",
  "func",
  "guard",
  "if",
  "import",
  "in",
  "init",
  "inout",
  "internal",
  "is",
  "let",
  "nil",
  "open",
  "operator",
  "private",
  "protocol",
  "public",
  "repeat",
  "rethrows",
  "return",
  "self",
  "static",
  "struct",
  "subscript",
  "super",
  "switch",
  "throw",
  "throws",
  "true",
  "try",
  "typealias",
  "var",
  "where",
  "while",
  "any",
  "some",
  "Self",
  "Type",
]);
const HEX = /^#[0-9A-F]{6}(?:[0-9A-F]{2})?$/;
/** A Figma variable path such as `type/title-l/line-height`. */
const VARIABLE_NAME = /^[a-z0-9]+(?:[/-][a-z0-9]+)*$/;
/** A font family name such as `Readex Pro`: safe inside CSS and Swift string literals. */
const FONT_FAMILY = /^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCollectionName(name: string): name is CollectionName {
  return Object.hasOwn(COLLECTIONS, name);
}

function readValues(
  rawValues: Record<string, unknown>,
  where: string,
  problems: string[],
): Record<string, FigmaValue> {
  const values: Record<string, FigmaValue> = {};
  for (const [mode, value] of Object.entries(rawValues)) {
    const alias = isRecord(value) ? value["alias"] : undefined;
    if (typeof value === "string" || typeof value === "number") values[mode] = value;
    else if (typeof alias === "string") values[mode] = { alias };
    else problems.push(`${where}: mode ${mode} has an unsupported value`);
  }
  return values;
}

function readVariable(
  v: unknown,
  collectionName: string,
  problems: string[],
): FigmaVariable | null {
  const field = (key: string): unknown => (isRecord(v) ? v[key] : undefined);
  const variableName = field("name");
  const type = field("type");
  const codeSyntax = field("codeSyntax");
  const rawValues = field("values");
  const where = `${collectionName} › ${typeof variableName === "string" ? variableName : "?"}`;
  if (
    typeof variableName !== "string" ||
    (type !== "COLOR" && type !== "FLOAT" && type !== "STRING") ||
    !isRecord(codeSyntax) ||
    !isRecord(rawValues)
  ) {
    problems.push(`${where}: expected { name, type, codeSyntax: {}, values: {} }`);
    return null;
  }
  const WEB = codeSyntax["WEB"];
  const iOS = codeSyntax["iOS"];
  if (
    (WEB !== undefined && typeof WEB !== "string") ||
    (iOS !== undefined && typeof iOS !== "string")
  ) {
    problems.push(`${where}: code syntax must be strings`);
    return null;
  }
  return {
    name: variableName,
    type,
    codeSyntax: {
      ...(WEB === undefined ? {} : { WEB }),
      ...(iOS === undefined ? {} : { iOS }),
    },
    values: readValues(rawValues, where, problems),
  };
}

function readCollection(raw: unknown, index: number, problems: string[]): FigmaCollection | null {
  const name = isRecord(raw) ? raw["name"] : undefined;
  const modes = isRecord(raw) ? raw["modes"] : undefined;
  const rawVariables = isRecord(raw) ? raw["variables"] : undefined;
  if (
    typeof name !== "string" ||
    !Array.isArray(modes) ||
    !modes.every((m) => typeof m === "string") ||
    !Array.isArray(rawVariables)
  ) {
    problems.push(
      `collections[${String(index)}]: expected { name, modes: string[], variables: [] }`,
    );
    return null;
  }
  const variables: FigmaVariable[] = [];
  for (const v of rawVariables as unknown[]) {
    const variable = readVariable(v, name, problems);
    if (variable !== null) variables.push(variable);
  }
  return { name, modes, variables };
}

/** Checks the raw JSON shape. Returns the typed export, or the problems found. */
function readShape(json: unknown, problems: string[]): FigmaExport | undefined {
  const fileKey = isRecord(json) ? json["fileKey"] : undefined;
  const rawCollections = isRecord(json) ? json["collections"] : undefined;
  if (typeof fileKey !== "string" || !Array.isArray(rawCollections)) {
    problems.push("expected { fileKey: string, collections: [] }");
    return undefined;
  }
  const collections: FigmaCollection[] = [];
  for (const [index, raw] of (rawCollections as unknown[]).entries()) {
    const collection = readCollection(raw, index, problems);
    if (collection !== null) collections.push(collection);
  }
  return { fileKey, collections };
}

interface NameSeen {
  readonly nameSeen: Map<string, string>;
  readonly cssSeen: Map<string, string>;
  readonly swiftSeen: Map<string, string>;
}

interface TokenNames {
  css: string;
  property: string;
  ios: string;
  member: string;
}

function recordCssSyntax(
  where: string,
  css: string | undefined,
  cssSeen: Map<string, string>,
  problems: string[],
): string | undefined {
  const property = css === undefined ? undefined : CSS_SYNTAX.exec(css)?.[1];
  if (css === undefined) problems.push(`${where}: no WEB code syntax`);
  else if (property === undefined)
    problems.push(`${where}: WEB code syntax "${css}" is not var(--dw-…)`);
  else if (cssSeen.has(property))
    problems.push(`${where}: ${property} is also used by ${cssSeen.get(property) ?? ""}`);
  else cssSeen.set(property, where);
  return property;
}

function recordSwiftMember(
  where: string,
  prefix: string | undefined,
  ios: string | undefined,
  swiftSeen: Map<string, string>,
  problems: string[],
): string | undefined {
  if (prefix === undefined) {
    if (ios !== undefined)
      problems.push(`${where}: primitives have no iOS code syntax (Swift exposes semantic tokens)`);
    return undefined;
  }
  if (ios === undefined) {
    problems.push(`${where}: no iOS code syntax`);
    return undefined;
  }
  const member = ios.startsWith(prefix) ? ios.slice(prefix.length) : undefined;
  if (member === undefined || !SWIFT_MEMBER.test(member) || SWIFT_KEYWORDS.has(member)) {
    problems.push(`${where}: iOS code syntax "${ios}" is not ${prefix}<lowerCamelCase>`);
    return undefined;
  }
  if (swiftSeen.has(ios)) {
    problems.push(`${where}: ${ios} is also used by ${swiftSeen.get(ios) ?? ""}`);
    return undefined;
  }
  swiftSeen.set(ios, where);
  return member;
}

/** Validates the code syntax and returns the CSS property and Swift member. */
function validateTokenNames(
  collection: CollectionName,
  v: FigmaVariable,
  seen: NameSeen,
  problems: string[],
): TokenNames {
  const where = `${collection} › ${v.name}`;
  // Names go into comments of the generated files, so only plain token paths are allowed.
  if (!VARIABLE_NAME.test(v.name)) {
    problems.push(`${where}: name must be lower-case words, digits, "/" and "-"`);
  }
  // Variable names key the TypeScript constants and cssVar(), so they are unique across collections.
  if (seen.nameSeen.has(v.name))
    problems.push(`${where}: name is also used by ${seen.nameSeen.get(v.name) ?? ""}`);
  else seen.nameSeen.set(v.name, where);
  const allowed: readonly string[] = COLLECTIONS[collection].types;
  if (!allowed.includes(v.type)) problems.push(`${where}: type ${v.type} is not allowed here`);
  for (const mode of COLLECTIONS[collection].modes) {
    if (!(mode in v.values)) problems.push(`${where}: no value for mode ${mode}`);
  }

  const css = v.codeSyntax.WEB;
  const property = recordCssSyntax(where, css, seen.cssSeen, problems);
  const ios = v.codeSyntax.iOS;
  const member = recordSwiftMember(
    where,
    COLLECTIONS[collection].swiftPrefix,
    ios,
    seen.swiftSeen,
    problems,
  );
  return { css: css ?? "", property: property ?? "", ios: ios ?? "", member: member ?? "" };
}

function resolveColorValue(
  v: FigmaVariable,
  mode: string,
  primitiveHex: ReadonlyMap<string, string>,
  problems: string[],
): ColorValue | undefined {
  const value = v.values[mode];
  if (typeof value === "string" && HEX.test(value)) return { alias: undefined, hex: value };
  if (typeof value === "object") {
    const hex = primitiveHex.get(value.alias);
    if (hex !== undefined) return { alias: value.alias, hex };
    problems.push(`Color › ${v.name}: ${mode} aliases "${value.alias}", which is not a primitive`);
    return undefined;
  }
  if (value !== undefined)
    problems.push(`Color › ${v.name}: ${mode} must be a hex colour or an alias`);
  return undefined;
}

function readPrimitives(
  byName: ReadonlyMap<CollectionName, FigmaCollection>,
  names: (collection: CollectionName, v: FigmaVariable) => TokenNames,
  primitiveHex: Map<string, string>,
  problems: string[],
): PrimitiveToken[] {
  const primitives: PrimitiveToken[] = [];
  for (const v of byName.get("Primitives")?.variables ?? []) {
    const { css, property } = names("Primitives", v);
    const value = v.values["Value"];
    if (typeof value !== "string" || !HEX.test(value)) {
      problems.push(`Primitives › ${v.name}: value must be a #RRGGBB or #RRGGBBAA colour`);
      continue;
    }
    primitiveHex.set(v.name, value);
    primitives.push({ name: v.name, css, property, value });
  }
  return primitives;
}

function readColors(
  byName: ReadonlyMap<CollectionName, FigmaCollection>,
  names: (collection: CollectionName, v: FigmaVariable) => TokenNames,
  primitiveHex: ReadonlyMap<string, string>,
  problems: string[],
): ColorToken[] {
  const colors: ColorToken[] = [];
  for (const v of byName.get("Color")?.variables ?? []) {
    const n = names("Color", v);
    const light = resolveColorValue(v, "Light", primitiveHex, problems);
    const dark = resolveColorValue(v, "Dark", primitiveHex, problems);
    if (light && dark) colors.push({ name: v.name, ...n, light, dark });
  }
  return colors;
}

function readDimensions(
  byName: ReadonlyMap<CollectionName, FigmaCollection>,
  names: (collection: CollectionName, v: FigmaVariable) => TokenNames,
  problems: string[],
): DimensionToken[] {
  const dimensions: DimensionToken[] = [];
  for (const v of byName.get("Dimension")?.variables ?? []) {
    const n = names("Dimension", v);
    const value = v.values["Default"];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      problems.push(`Dimension › ${v.name}: value must be a number`);
      continue;
    }
    dimensions.push({ name: v.name, ...n, value });
  }
  return dimensions;
}

function readLanguageToken(
  v: FigmaVariable,
  n: TokenNames,
  problems: string[],
): LanguageToken | null {
  const en = v.values["English"];
  const ar = v.values["العربية"];
  if (v.type === "STRING" && !v.name.startsWith("font/")) {
    // The emitters treat every string as a font family (CSS adds a generic fallback).
    problems.push(`Language › ${v.name}: string variables must be fonts (font/…)`);
    return null;
  }
  if (
    v.type === "STRING" &&
    typeof en === "string" &&
    typeof ar === "string" &&
    FONT_FAMILY.test(en) &&
    FONT_FAMILY.test(ar)
  ) {
    return { name: v.name, ...n, kind: "string", en, ar };
  }
  if (
    v.type === "FLOAT" &&
    typeof en === "number" &&
    typeof ar === "number" &&
    Number.isFinite(en) &&
    Number.isFinite(ar)
  ) {
    return { name: v.name, ...n, kind: "number", en, ar };
  }
  problems.push(
    `Language › ${v.name}: both modes need a ${v.type === "STRING" ? "font family name (letters, digits, spaces)" : "number"}`,
  );
  return null;
}

function readLanguage(
  byName: ReadonlyMap<CollectionName, FigmaCollection>,
  names: (collection: CollectionName, v: FigmaVariable) => TokenNames,
  problems: string[],
): LanguageToken[] {
  const language: LanguageToken[] = [];
  for (const v of byName.get("Language")?.variables ?? []) {
    const token = readLanguageToken(v, names("Language", v), problems);
    if (token !== null) language.push(token);
  }
  return language;
}

/**
 * Parses figma/variables.json into a token set.
 *
 * @throws {TokenSourceError} with every problem found: unknown or missing collections and
 *   modes, missing or malformed code syntax, duplicate names, broken aliases, bad values.
 */
export function parseTokenSource(json: unknown): TokenSet {
  const problems: string[] = [];
  const source = readShape(json, problems);
  if (source === undefined) throw new TokenSourceError(problems);

  const byName = new Map<CollectionName, FigmaCollection>();
  for (const collection of source.collections) {
    if (!isCollectionName(collection.name)) {
      problems.push(`unknown collection "${collection.name}": teach the generator how to emit it`);
      continue;
    }
    const expected: readonly string[] = COLLECTIONS[collection.name].modes;
    if (collection.modes.join("|") !== expected.join("|")) {
      problems.push(
        `${collection.name}: modes are [${collection.modes.join(", ")}], expected [${expected.join(", ")}]`,
      );
    }
    if (byName.has(collection.name)) {
      problems.push(`duplicate collection "${collection.name}"`);
      continue;
    }
    byName.set(collection.name, collection);
  }
  for (const name of Object.keys(COLLECTIONS)) {
    if (isCollectionName(name) && !byName.has(name)) problems.push(`missing collection "${name}"`);
  }

  const nameSeen = new Map<string, string>();
  const cssSeen = new Map<string, string>();
  const swiftSeen = new Map<string, string>();
  const seen: NameSeen = { nameSeen, cssSeen, swiftSeen };
  const names = (collection: CollectionName, v: FigmaVariable) =>
    validateTokenNames(collection, v, seen, problems);

  const primitiveHex = new Map<string, string>();
  const primitives = readPrimitives(byName, names, primitiveHex, problems);
  const colors = readColors(byName, names, primitiveHex, problems);
  const dimensions = readDimensions(byName, names, problems);
  const language = readLanguage(byName, names, problems);

  if (problems.length > 0) throw new TokenSourceError(problems);
  return { fileKey: source.fileKey, primitives, colors, dimensions, language };
}
