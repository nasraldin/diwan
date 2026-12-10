/**
 * Validates and resolves the Figma variable export (packages/tokens/figma/variables.json).
 * Produces the normalised token set consumed by the CSS, TypeScript and Swift generators.
 */

export type FigmaValue = string | number | { readonly alias: string };

export interface FigmaVariable {
  readonly name: string;
  readonly type: "COLOR" | "FLOAT" | "STRING";
  readonly codeSyntax: { readonly WEB?: string | undefined; readonly iOS?: string | undefined };
  readonly values: Record<string, FigmaValue>;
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

interface TokenBase {
  readonly name: string;
  readonly cssVar: string;
}

interface SwiftToken extends TokenBase {
  readonly swiftMember: string;
}

export interface PrimitiveToken extends TokenBase {
  readonly value: string;
}

export interface AccentValue {
  readonly iris: string;
  readonly teal: string;
  readonly leaf: string;
  readonly sunflower: string;
  readonly rose: string;
  readonly plum: string;
  readonly primitiveNames: {
    readonly iris: string;
    readonly teal: string;
    readonly leaf: string;
    readonly sunflower: string;
    readonly rose: string;
    readonly plum: string;
  };
}

export interface AccentToken extends TokenBase {
  readonly values: AccentValue;
}

export interface ColorValue {
  readonly light: string;
  readonly dark: string;
  readonly redGreenLight: string;
  readonly redGreenDark: string;
  readonly blueYellowLight: string;
  readonly blueYellowDark: string;
  readonly highContrastLight: string;
  readonly highContrastDark: string;
  readonly cssValues: {
    readonly light: string;
    readonly dark: string;
    readonly redGreenLight: string;
    readonly redGreenDark: string;
    readonly blueYellowLight: string;
    readonly blueYellowDark: string;
    readonly highContrastLight: string;
    readonly highContrastDark: string;
  };
  readonly accentRefs: {
    readonly light: string | null;
    readonly dark: string | null;
    readonly redGreenLight: string | null;
    readonly redGreenDark: string | null;
    readonly blueYellowLight: string | null;
    readonly blueYellowDark: string | null;
    readonly highContrastLight: string | null;
    readonly highContrastDark: string | null;
  };
}

export interface ColorToken extends SwiftToken {
  readonly values: ColorValue;
}

export interface DimensionToken extends SwiftToken {
  readonly unit: "px";
  readonly value: number;
}

export type LanguageToken = SwiftToken &
  (
    | {
        readonly type: "STRING";
        readonly values: { readonly en: string; readonly ar: string };
      }
    | {
        readonly type: "FLOAT";
        readonly values: { readonly en: number; readonly ar: number };
      }
  );

export interface FontOptionToken extends TokenBase {
  readonly value: string;
  readonly cssValue: string;
}

export interface BrandToken {
  readonly name: string;
  readonly value: string;
}

export interface TokenSet {
  readonly fileKey: string;
  readonly primitives: readonly PrimitiveToken[];
  readonly accents: readonly AccentToken[];
  readonly colors: readonly ColorToken[];
  readonly dimensions: readonly DimensionToken[];
  readonly language: readonly LanguageToken[];
  readonly fontOptions: readonly FontOptionToken[];
  readonly brand: readonly BrandToken[];
}

export class TokenSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TokenSourceError";
  }
}

export const COLOR_MODES = [
  "Light",
  "Dark",
  "Red–green · Light",
  "Red–green · Dark",
  "Blue–yellow · Light",
  "Blue–yellow · Dark",
  "High contrast · Light",
  "High contrast · Dark",
] as const;

export const ACCENT_MODES = ["Iris", "Teal", "Leaf", "Sunflower", "Rose", "Plum"] as const;

export const COLLECTIONS = {
  Primitives: { modes: ["Value"], types: ["COLOR"], swiftPrefix: undefined },
  Accent: { modes: ACCENT_MODES, types: ["COLOR"], swiftPrefix: undefined },
  Color: {
    modes: COLOR_MODES,
    types: ["COLOR", "STRING"],
    swiftPrefix: "Color.dw.",
  },
  Dimension: { modes: ["Default"], types: ["FLOAT"], swiftPrefix: "CGFloat.dw." },
  Language: {
    modes: ["English", "العربية"],
    types: ["FLOAT", "STRING"],
    swiftPrefix: "dwLanguage.",
  },
  "Font options": { modes: ["Value"], types: ["STRING"], swiftPrefix: undefined },
  Brand: { modes: ["Value"], types: ["STRING"], swiftPrefix: undefined },
} as const;

const HEX_COLOR = /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;
const CSS_SYNTAX = /^var\((--ds-[a-z0-9]+(?:-[a-z0-9]+)*)\)$/;
const SWIFT_PREFIX = /^(Color\.dw|CGFloat\.dw|dwLanguage)\.([A-Za-z0-9_]+)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAlias(value: unknown): value is { readonly alias: string } {
  return isRecord(value) && typeof value["alias"] === "string" && Object.keys(value).length === 1;
}

function fail(message: string): never {
  throw new TokenSourceError(message);
}

function asString(value: unknown, what: string): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(`Expected non-empty string for ${what}`);
  }
  return value;
}

function modeValue(v: FigmaVariable, collection: string, mode: string): FigmaValue {
  const val = v.values[mode];
  if (val === undefined) fail(`${collection}/${v.name}: missing value for mode "${mode}"`);
  return val;
}

function getCollection(
  byName: ReadonlyMap<string, FigmaCollection>,
  name: string,
): FigmaCollection {
  const found = byName.get(name);
  if (!found) fail(`Missing collection "${name}"`);
  return found;
}

function deriveSwiftMember(name: string, stripPrefix?: string): string {
  const normalized =
    stripPrefix && name.startsWith(stripPrefix) ? name.slice(stripPrefix.length) : name;
  const parts = normalized.split(/[/_-]+/).filter((p) => p.length > 0);
  if (parts.length === 0) {
    fail(`Cannot derive Swift identifier for "${name}"`);
  }
  return parts
    .map((part, index) => {
      if (index === 0) return part.toLowerCase();
      return part.slice(0, 1).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join("");
}

function validateWebSyntax(variable: FigmaVariable, collectionName: string): string {
  const web = variable.codeSyntax.WEB;
  const match = web ? CSS_SYNTAX.exec(web) : null;
  if (!match?.[1]) {
    fail(
      `${collectionName}/${variable.name}: expected codeSyntax.WEB as var(--ds-...), got ${String(web)}`,
    );
  }
  return match[1];
}

function validateSwiftSyntax(
  variable: FigmaVariable,
  collectionName: string,
  expectedPrefix: string,
): string {
  const ios = variable.codeSyntax.iOS;
  if (ios === undefined || ios === "") {
    return deriveSwiftMember(variable.name, collectionName === "Language" ? "type/" : undefined);
  }
  const match = SWIFT_PREFIX.exec(ios);
  const member = match?.[2];
  if (!match || `${match[1] ?? ""}.` !== expectedPrefix || !member) {
    fail(
      `${collectionName}/${variable.name}: expected codeSyntax.iOS "${expectedPrefix}<member>", got ${ios}`,
    );
  }
  return member;
}

function parseVariable(raw: unknown, collectionName: string): FigmaVariable {
  if (!isRecord(raw)) fail(`${collectionName}: variable entry must be an object`);
  const name = asString(raw["name"], `${collectionName} variable name`);
  const type = raw["type"];
  if (type !== "COLOR" && type !== "FLOAT" && type !== "STRING") {
    fail(`${collectionName}/${name}: unknown variable type "${String(type)}"`);
  }
  const syntax = raw["codeSyntax"];
  if (!isRecord(syntax)) {
    fail(`${collectionName}/${name}: codeSyntax must be an object`);
  }
  const values = raw["values"];
  if (!isRecord(values)) {
    fail(`${collectionName}/${name}: values must be an object`);
  }
  const cleanValues: Record<string, FigmaValue> = {};
  for (const [mode, val] of Object.entries(values)) {
    if (typeof val === "string" || typeof val === "number" || isAlias(val)) {
      cleanValues[mode] = val;
    } else {
      fail(`${collectionName}/${name} (${mode}): unsupported value`);
    }
  }
  return {
    name,
    type,
    codeSyntax: {
      WEB: typeof syntax["WEB"] === "string" ? syntax["WEB"] : undefined,
      iOS: typeof syntax["iOS"] === "string" ? syntax["iOS"] : undefined,
    },
    values: cleanValues,
  };
}

function parseCollection(raw: unknown): FigmaCollection {
  if (!isRecord(raw)) fail("collection entry must be an object");
  const name = asString(raw["name"], "collection name");
  const modes = raw["modes"];
  if (!Array.isArray(modes) || !modes.every((m) => typeof m === "string")) {
    fail(`${name}: modes must be a string array`);
  }
  const variables = raw["variables"];
  if (!Array.isArray(variables)) {
    fail(`${name}: variables must be an array`);
  }
  return {
    name,
    modes,
    variables: variables.map((v) => parseVariable(v, name)),
  };
}

function parseExport(raw: unknown): FigmaExport {
  if (!isRecord(raw)) fail("Figma variable export must be an object");
  const fileKey = asString(raw["fileKey"], "fileKey");
  const collections = raw["collections"];
  if (!Array.isArray(collections)) {
    fail("collections must be an array");
  }
  return {
    fileKey,
    collections: collections.map(parseCollection),
  };
}

function validateShape(
  collection: FigmaCollection,
  spec: { readonly modes: readonly string[]; readonly types: readonly string[] },
): void {
  if (
    collection.modes.length !== spec.modes.length ||
    !collection.modes.every((m, i) => m === spec.modes[i])
  ) {
    fail(
      `${collection.name}: expected modes [${spec.modes.join(", ")}], got [${collection.modes.join(", ")}]`,
    );
  }
  const seen = new Set<string>();
  for (const v of collection.variables) {
    if (seen.has(v.name)) fail(`${collection.name}: duplicate variable "${v.name}"`);
    seen.add(v.name);
    if (!spec.types.includes(v.type)) {
      fail(`${collection.name}/${v.name}: unexpected type "${v.type}"`);
    }
    for (const mode of collection.modes) {
      if (!(mode in v.values)) {
        fail(`${collection.name}/${v.name}: missing value for mode "${mode}"`);
      }
    }
  }
}

function requireHex(value: FigmaValue, what: string): string {
  if (typeof value !== "string" || !HEX_COLOR.test(value)) {
    fail(`${what}: expected hex colour #RRGGBB or #RRGGBBAA, got ${JSON.stringify(value)}`);
  }
  return value.toUpperCase();
}

function parsePrimitives(collection: FigmaCollection): PrimitiveToken[] {
  const out: PrimitiveToken[] = [];
  for (const v of collection.variables) {
    const cssVar = validateWebSyntax(v, collection.name);
    const hex = requireHex(modeValue(v, collection.name, "Value"), `Primitives/${v.name}`);
    out.push({ name: v.name, cssVar, value: hex });
  }
  return out;
}

function parseAccents(
  collection: FigmaCollection,
  primitiveMap: ReadonlyMap<string, PrimitiveToken>,
): AccentToken[] {
  const out: AccentToken[] = [];
  const resolvePrim = (val: FigmaValue, what: string): { hex: string; primitiveName: string } => {
    if (isAlias(val)) {
      const target = primitiveMap.get(val.alias);
      if (!target) fail(`${what}: alias "${val.alias}" not found in Primitives`);
      return { hex: target.value, primitiveName: val.alias };
    }
    const hex = requireHex(val, what);
    return { hex, primitiveName: hex };
  };

  for (const v of collection.variables) {
    const cssVar = validateWebSyntax(v, collection.name);
    const iris = resolvePrim(modeValue(v, collection.name, "Iris"), `Accent/${v.name} (Iris)`);
    const teal = resolvePrim(modeValue(v, collection.name, "Teal"), `Accent/${v.name} (Teal)`);
    const leaf = resolvePrim(modeValue(v, collection.name, "Leaf"), `Accent/${v.name} (Leaf)`);
    const sunflower = resolvePrim(
      modeValue(v, collection.name, "Sunflower"),
      `Accent/${v.name} (Sunflower)`,
    );
    const rose = resolvePrim(modeValue(v, collection.name, "Rose"), `Accent/${v.name} (Rose)`);
    const plum = resolvePrim(modeValue(v, collection.name, "Plum"), `Accent/${v.name} (Plum)`);

    out.push({
      name: v.name,
      cssVar,
      values: {
        iris: iris.hex,
        teal: teal.hex,
        leaf: leaf.hex,
        sunflower: sunflower.hex,
        rose: rose.hex,
        plum: plum.hex,
        primitiveNames: {
          iris: iris.primitiveName,
          teal: teal.primitiveName,
          leaf: leaf.primitiveName,
          sunflower: sunflower.primitiveName,
          rose: rose.primitiveName,
          plum: plum.primitiveName,
        },
      },
    });
  }
  return out;
}

function parseColors(
  collection: FigmaCollection,
  primitiveMap: ReadonlyMap<string, PrimitiveToken>,
  accentMap: ReadonlyMap<string, AccentToken>,
): ColorToken[] {
  const colorVarByName = new Map(
    collection.variables.filter((v) => v.type === "COLOR").map((v) => [v.name, v]),
  );

  const resolveColorMode = (
    varName: string,
    mode: string,
    visited: Set<string>,
  ): { hex: string; cssValue: string; accentRef: string | null } => {
    if (visited.has(varName)) {
      fail(`Color/${varName} (${mode}): circular alias`);
    }
    const v = colorVarByName.get(varName);
    if (!v) fail(`Color: referenced variable "${varName}" not found`);
    visited.add(varName);

    const raw = modeValue(v, collection.name, mode);
    if (!isAlias(raw)) {
      const hex = requireHex(raw, `Color/${varName} (${mode})`);
      return { hex, cssValue: hex, accentRef: null };
    }

    const prim = primitiveMap.get(raw.alias);
    if (prim) {
      return { hex: prim.value, cssValue: `var(${prim.cssVar})`, accentRef: null };
    }

    const acc = accentMap.get(raw.alias);
    if (acc) {
      return { hex: acc.values.iris, cssValue: `var(${acc.cssVar})`, accentRef: acc.name };
    }

    if (colorVarByName.has(raw.alias)) {
      return resolveColorMode(raw.alias, mode, visited);
    }

    fail(
      `Color/${varName} (${mode}): alias "${raw.alias}" not found in Primitives, Accent, or Color`,
    );
  };

  const out: ColorToken[] = [];
  for (const v of collection.variables) {
    if (v.type !== "COLOR") continue; // Skip internal STRING bindings (e.g. brand/appearance).
    const cssVar = validateWebSyntax(v, collection.name);
    const swiftMember = validateSwiftSyntax(v, collection.name, COLLECTIONS.Color.swiftPrefix);

    const light = resolveColorMode(v.name, "Light", new Set());
    const dark = resolveColorMode(v.name, "Dark", new Set());
    const redGreenLight = resolveColorMode(v.name, "Red–green · Light", new Set());
    const redGreenDark = resolveColorMode(v.name, "Red–green · Dark", new Set());
    const blueYellowLight = resolveColorMode(v.name, "Blue–yellow · Light", new Set());
    const blueYellowDark = resolveColorMode(v.name, "Blue–yellow · Dark", new Set());
    const highContrastLight = resolveColorMode(v.name, "High contrast · Light", new Set());
    const highContrastDark = resolveColorMode(v.name, "High contrast · Dark", new Set());

    out.push({
      name: v.name,
      cssVar,
      swiftMember,
      values: {
        light: light.hex,
        dark: dark.hex,
        redGreenLight: redGreenLight.hex,
        redGreenDark: redGreenDark.hex,
        blueYellowLight: blueYellowLight.hex,
        blueYellowDark: blueYellowDark.hex,
        highContrastLight: highContrastLight.hex,
        highContrastDark: highContrastDark.hex,
        cssValues: {
          light: light.cssValue,
          dark: dark.cssValue,
          redGreenLight: redGreenLight.cssValue,
          redGreenDark: redGreenDark.cssValue,
          blueYellowLight: blueYellowLight.cssValue,
          blueYellowDark: blueYellowDark.cssValue,
          highContrastLight: highContrastLight.cssValue,
          highContrastDark: highContrastDark.cssValue,
        },
        accentRefs: {
          light: light.accentRef,
          dark: dark.accentRef,
          redGreenLight: redGreenLight.accentRef,
          redGreenDark: redGreenDark.accentRef,
          blueYellowLight: blueYellowLight.accentRef,
          blueYellowDark: blueYellowDark.accentRef,
          highContrastLight: highContrastLight.accentRef,
          highContrastDark: highContrastDark.accentRef,
        },
      },
    });
  }
  return out;
}

function parseDimensions(collection: FigmaCollection): DimensionToken[] {
  const out: DimensionToken[] = [];
  for (const v of collection.variables) {
    const cssVar = validateWebSyntax(v, collection.name);
    const swiftMember = validateSwiftSyntax(v, collection.name, COLLECTIONS.Dimension.swiftPrefix);
    const val = v.values["Default"];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      fail(`Dimension/${v.name}: expected finite number, got ${JSON.stringify(val)}`);
    }
    out.push({ name: v.name, cssVar, swiftMember, unit: "px", value: val });
  }
  return out;
}

function parseLanguage(
  collection: FigmaCollection,
  brandMap: ReadonlyMap<string, BrandToken>,
): LanguageToken[] {
  const out: LanguageToken[] = [];
  const resolveString = (val: FigmaValue, what: string): string => {
    if (isAlias(val)) {
      const target = brandMap.get(val.alias);
      if (!target) fail(`${what}: alias "${val.alias}" not found in Brand`);
      return target.value;
    }
    if (typeof val !== "string" || val.length === 0) {
      fail(`${what}: expected non-empty string`);
    }
    return val;
  };

  for (const v of collection.variables) {
    if (!v.codeSyntax.WEB) continue; // Internal Brand alias bindings (brand/*, assistant/*) stay internal.
    const cssVar = validateWebSyntax(v, collection.name);
    const swiftMember = validateSwiftSyntax(v, collection.name, COLLECTIONS.Language.swiftPrefix);
    const enVal = modeValue(v, collection.name, "English");
    const arVal = modeValue(v, collection.name, "العربية");
    if (v.type === "STRING") {
      out.push({
        name: v.name,
        cssVar,
        swiftMember,
        type: "STRING",
        values: {
          en: resolveString(enVal, `Language/${v.name} (English)`),
          ar: resolveString(arVal, `Language/${v.name} (العربية)`),
        },
      });
    } else {
      if (typeof enVal !== "number" || typeof arVal !== "number") {
        fail(`Language/${v.name}: expected FLOAT values`);
      }
      out.push({
        name: v.name,
        cssVar,
        swiftMember,
        type: "FLOAT",
        values: { en: enVal, ar: arVal },
      });
    }
  }
  return out;
}

function parseFontOptions(collection: FigmaCollection): FontOptionToken[] {
  const byName = new Map(collection.variables.map((v) => [v.name, v]));
  const cssVarByName = new Map<string, string>();
  for (const v of collection.variables) {
    cssVarByName.set(v.name, validateWebSyntax(v, collection.name));
  }

  const resolveFont = (name: string, visited: Set<string>): { value: string; cssValue: string } => {
    if (visited.has(name)) fail(`Font options/${name}: circular alias`);
    const v = byName.get(name);
    if (!v) fail(`Font options: variable "${name}" not found`);
    visited.add(name);
    const raw = modeValue(v, collection.name, "Value");
    if (isAlias(raw)) {
      const targetCss = cssVarByName.get(raw.alias);
      if (!targetCss) fail(`Font options/${name}: alias "${raw.alias}" not found`);
      const resolved = resolveFont(raw.alias, visited);
      return { value: resolved.value, cssValue: `var(${targetCss})` };
    }
    const str = asString(raw, `Font options/${name}`);
    const quoted = JSON.stringify(str);
    return { value: str, cssValue: quoted };
  };

  return collection.variables.map((v) => {
    const cssVar = cssVarByName.get(v.name) ?? validateWebSyntax(v, collection.name);
    const resolved = resolveFont(v.name, new Set());
    return { name: v.name, cssVar, value: resolved.value, cssValue: resolved.cssValue };
  });
}

function parseBrand(collection: FigmaCollection): BrandToken[] {
  return collection.variables.map((v) => ({
    name: v.name,
    value: asString(v.values["Value"], `Brand/${v.name}`),
  }));
}

function checkUniqueCssAndSwift(tokens: TokenSet): void {
  const seenCss = new Set<string>();
  const registerCss = (cssVar: string, what: string) => {
    if (seenCss.has(cssVar)) fail(`Duplicate CSS variable ${cssVar} on ${what}`);
    seenCss.add(cssVar);
  };
  for (const p of tokens.primitives) registerCss(p.cssVar, `Primitives/${p.name}`);
  for (const a of tokens.accents) registerCss(a.cssVar, `Accent/${a.name}`);
  for (const c of tokens.colors) registerCss(c.cssVar, `Color/${c.name}`);
  for (const d of tokens.dimensions) registerCss(d.cssVar, `Dimension/${d.name}`);
  for (const l of tokens.language) registerCss(l.cssVar, `Language/${l.name}`);
  for (const f of tokens.fontOptions) registerCss(f.cssVar, `Font options/${f.name}`);

  const seenSwiftColor = new Set<string>();
  for (const c of tokens.colors) {
    if (seenSwiftColor.has(c.swiftMember)) fail(`Duplicate Swift Color member ${c.swiftMember}`);
    seenSwiftColor.add(c.swiftMember);
  }
  const seenSwiftDim = new Set<string>();
  for (const d of tokens.dimensions) {
    if (seenSwiftDim.has(d.swiftMember)) fail(`Duplicate Swift Dimension member ${d.swiftMember}`);
    seenSwiftDim.add(d.swiftMember);
  }
  const seenSwiftLang = new Set<string>();
  for (const l of tokens.language) {
    if (seenSwiftLang.has(l.swiftMember)) fail(`Duplicate Swift Language member ${l.swiftMember}`);
    seenSwiftLang.add(l.swiftMember);
  }
}

export function parseTokenSource(json: unknown): TokenSet {
  const exp = parseExport(json);
  const byName = new Map<string, FigmaCollection>();
  for (const c of exp.collections) {
    if (byName.has(c.name)) fail(`Duplicate collection "${c.name}"`);
    if (!(c.name in COLLECTIONS)) fail(`Unexpected collection "${c.name}"`);
    const spec = COLLECTIONS[c.name as keyof typeof COLLECTIONS];
    validateShape(c, spec);
    byName.set(c.name, c);
  }
  for (const req of Object.keys(COLLECTIONS)) {
    if (!byName.has(req)) fail(`Missing collection "${req}"`);
  }

  const brand = parseBrand(getCollection(byName, "Brand"));
  const brandMap = new Map(brand.map((b) => [b.name, b]));

  const primitives = parsePrimitives(getCollection(byName, "Primitives"));
  const primitiveMap = new Map(primitives.map((p) => [p.name, p]));

  const accents = parseAccents(getCollection(byName, "Accent"), primitiveMap);
  const accentMap = new Map(accents.map((a) => [a.name, a]));

  const colors = parseColors(getCollection(byName, "Color"), primitiveMap, accentMap);
  const dimensions = parseDimensions(getCollection(byName, "Dimension"));
  const language = parseLanguage(getCollection(byName, "Language"), brandMap);
  const fontOptions = parseFontOptions(getCollection(byName, "Font options"));

  const set: TokenSet = {
    fileKey: exp.fileKey,
    primitives,
    accents,
    colors,
    dimensions,
    language,
    fontOptions,
    brand,
  };
  checkUniqueCssAndSwift(set);
  return set;
}
