import type { ColorToken, ColorValue, LanguageToken, TokenSet } from "./source.js";

export function generatedHeader(fileKey: string): string[] {
  return [
    "/* GENERATED — DO NOT EDIT.",
    ` * Source: packages/tokens/figma/variables.json (Figma file ${fileKey}).`,
    " * Run `pnpm --filter @diwan/tokens generate` to update.",
    " */",
  ];
}

const TERMINAL_FALLBACKS: Readonly<Record<string, string>> = {
  "terminal/blexmono": '"BlexMono Nerd Font Mono", "BlexMono Nerd Font", "IBM Plex Mono"',
  "terminal/annotation-mono":
    '"AnnotationM Nerd Font Mono", "Annotation Mono Nerd Font", "IBM Plex Mono"',
  "terminal/adwaita-mono":
    '"AdwaitaMono Nerd Font Mono", "Adwaita Mono Nerd Font", "IBM Plex Mono"',
  "terminal/caskaydia-cove":
    '"CaskaydiaCove Nerd Font Mono", "CaskaydiaCove Nerd Font", "Cascadia Mono"',
  "terminal/caskaydia-mono":
    '"CaskaydiaMono Nerd Font Mono", "CaskaydiaMono Nerd Font", "Cascadia Mono"',
  "terminal/code-new-roman":
    '"CodeNewRoman Nerd Font Mono", "CodeNewRoman Nerd Font", "IBM Plex Mono"',
  "terminal/comic-shanns-mono":
    '"ComicShannsMono Nerd Font Mono", "ComicShannsMono Nerd Font", "IBM Plex Mono"',
  "terminal/daddy-time-mono":
    '"DaddyTimeMono Nerd Font Mono", "DaddyTimeMono Nerd Font", "IBM Plex Mono"',
  "terminal/fira-code": '"FiraCode Nerd Font Mono", "FiraCode Nerd Font", "Fira Code"',
  "terminal/meslo-lgs": '"MesloLGS Nerd Font Mono", "MesloLGS Nerd Font", "IBM Plex Mono"',
  "terminal/sauce-code-pro":
    '"SauceCodePro Nerd Font Mono", "SauceCodePro Nerd Font", "Source Code Pro"',
};

function cssFontOptionValue(name: string, fallbackCssValue: string): string {
  return TERMINAL_FALLBACKS[name] ?? fallbackCssValue;
}

function cssLanguageValue(token: LanguageToken, lang: "en" | "ar"): string {
  if (token.type === "STRING") {
    if (token.name === "font/sans") {
      const roleVar = lang === "ar" ? "--ds-font-default-ui-ar" : "--ds-font-default-ui-en";
      return `var(${roleVar}), ${JSON.stringify(token.values[lang])}, ui-sans-serif, system-ui, -apple-system, sans-serif`;
    }
    if (token.name === "font/mono") {
      return `var(--ds-font-default-code), ${JSON.stringify(token.values[lang])}, ui-monospace, SFMono-Regular, Menlo, monospace`;
    }
    return JSON.stringify(token.values[lang]);
  }
  return `${String(token.values[lang])}px`;
}

type CssColorModeKey = keyof ColorValue["cssValues"];

function emitColorBlock(
  selector: string,
  colors: readonly ColorToken[],
  modeKey: CssColorModeKey,
  indent = "",
  extraLines: readonly string[] = [],
): string[] {
  const lines: string[] = [`${indent}${selector} {`];
  for (const extra of extraLines) {
    lines.push(`${indent}  ${extra}`);
  }
  for (const c of colors) {
    lines.push(`${indent}  ${c.cssVar}: ${c.values.cssValues[modeKey]};`);
  }
  lines.push(`${indent}}`);
  return lines;
}

function emitAccentOverride(
  selector: string,
  tokens: TokenSet,
  accentKey: "iris" | "teal" | "leaf" | "sunflower" | "rose" | "plum",
): string[] {
  const primCssByName = new Map(tokens.primitives.map((p) => [p.name, p.cssVar]));
  const lines = [`${selector} {`];
  for (const a of tokens.accents) {
    const primName = a.values.primitiveNames[accentKey];
    const primCss = primCssByName.get(primName);
    const val = primCss ? `var(${primCss})` : a.values[accentKey];
    lines.push(`  ${a.cssVar}: ${val};`);
  }
  lines.push("}");
  return lines;
}

export function emitCss(tokens: TokenSet): string {
  const primCssByName = new Map(tokens.primitives.map((p) => [p.name, p.cssVar]));
  const lines: string[] = [...generatedHeader(tokens.fileKey), ""];

  // :root base definitions (Primitives, default Iris Accent, Dimensions, Font options, EN typography, Light theme)
  lines.push(":root {");
  lines.push("  color-scheme: light;");
  lines.push("  /* Primitives */");
  for (const p of tokens.primitives) {
    lines.push(`  ${p.cssVar}: ${p.value};`);
  }
  lines.push("  /* Accent (default: Iris) */");
  for (const a of tokens.accents) {
    const primCss = primCssByName.get(a.values.primitiveNames.iris);
    lines.push(`  ${a.cssVar}: ${primCss ? `var(${primCss})` : a.values.iris};`);
  }
  lines.push("  /* Dimensions */");
  for (const d of tokens.dimensions) {
    lines.push(`  ${d.cssVar}: ${String(d.value)}px;`);
  }
  lines.push("  /* Font options */");
  for (const f of tokens.fontOptions) {
    lines.push(`  ${f.cssVar}: ${cssFontOptionValue(f.name, f.cssValue)};`);
  }
  lines.push("  /* Language (English default) */");
  for (const l of tokens.language) {
    lines.push(`  ${l.cssVar}: ${cssLanguageValue(l, "en")};`);
  }
  lines.push("  /* Color (Light) */");
  for (const c of tokens.colors) {
    lines.push(`  ${c.cssVar}: ${c.values.cssValues.light};`);
  }
  lines.push("}", "");

  // Accent palette overrides (unscoped so preview swatches and cards can set data-accent locally)
  const accentModes: readonly (readonly [
    "iris" | "teal" | "leaf" | "sunflower" | "rose" | "plum",
    string,
  ])[] = [
    ["iris", '[data-accent="iris"]'],
    ["teal", '[data-accent="teal"]'],
    ["leaf", '[data-accent="leaf"]'],
    ["sunflower", '[data-accent="sunflower"]'],
    ["rose", '[data-accent="rose"]'],
    ["plum", '[data-accent="plum"]'],
  ];
  for (const [key, sel] of accentModes) {
    lines.push(...emitAccentOverride(sel, tokens, key), "");
  }

  // OS prefers-color-scheme: dark fallback when data-theme is unset / system
  lines.push("@media (prefers-color-scheme: dark) {");
  lines.push(
    ...emitColorBlock(
      ':root:not([data-theme="light"]):not([data-theme="dark"])',
      tokens.colors,
      "dark",
      "  ",
      ["color-scheme: dark;"],
    ),
  );
  lines.push(
    ...emitColorBlock(
      ':root:not([data-theme="light"]):not([data-theme="dark"])[data-color-vision="red-green"]',
      tokens.colors,
      "redGreenDark",
      "  ",
    ),
  );
  lines.push(
    ...emitColorBlock(
      ':root:not([data-theme="light"]):not([data-theme="dark"])[data-color-vision="blue-yellow"]',
      tokens.colors,
      "blueYellowDark",
      "  ",
    ),
  );
  lines.push(
    ...emitColorBlock(
      ':root:not([data-theme="light"]):not([data-theme="dark"])[data-contrast="high"]',
      tokens.colors,
      "highContrastDark",
      "  ",
    ),
  );
  lines.push("}", "");

  // OS prefers-contrast: more fallback when data-contrast is unset
  lines.push("@media (prefers-contrast: more) {");
  lines.push(
    ...emitColorBlock(
      ':root:not([data-contrast="normal"]):not([data-contrast="high"])',
      tokens.colors,
      "highContrastLight",
      "  ",
    ),
  );
  lines.push(
    ...emitColorBlock(
      ':root:not([data-contrast="normal"]):not([data-contrast="high"])[data-theme="dark"]',
      tokens.colors,
      "highContrastDark",
      "  ",
    ),
  );
  lines.push("  @media (prefers-color-scheme: dark) {");
  lines.push(
    ...emitColorBlock(
      ':root:not([data-contrast="normal"]):not([data-contrast="high"]):not([data-theme="light"]):not([data-theme="dark"])',
      tokens.colors,
      "highContrastDark",
      "    ",
    ),
  );
  lines.push("  }");
  lines.push("}", "");

  // Explicit Color mode overrides (unscoped so ThemeCard previews can render any mode locally;
  // cascade order: Light -> CVD Light -> Dark -> CVD Dark -> High contrast)
  lines.push(
    ...emitColorBlock('[data-theme="light"]', tokens.colors, "light", "", ["color-scheme: light;"]),
    "",
    ...emitColorBlock('[data-color-vision="red-green"]', tokens.colors, "redGreenLight"),
    "",
    ...emitColorBlock('[data-color-vision="blue-yellow"]', tokens.colors, "blueYellowLight"),
    "",
    ...emitColorBlock('[data-theme="dark"]', tokens.colors, "dark", "", ["color-scheme: dark;"]),
    "",
    ...emitColorBlock(
      '[data-theme="dark"][data-color-vision="red-green"]',
      tokens.colors,
      "redGreenDark",
    ),
    "",
    ...emitColorBlock(
      '[data-theme="dark"][data-color-vision="blue-yellow"]',
      tokens.colors,
      "blueYellowDark",
    ),
    "",
    ...emitColorBlock('[data-contrast="high"]', tokens.colors, "highContrastLight"),
    "",
    ...emitColorBlock(
      '[data-theme="dark"][data-contrast="high"]',
      tokens.colors,
      "highContrastDark",
    ),
    "",
  );

  // Arabic language typography overrides
  lines.push(":lang(ar) {");
  for (const l of tokens.language) {
    lines.push(`  ${l.cssVar}: ${cssLanguageValue(l, "ar")};`);
  }
  lines.push("}", "");

  // Runtime font-option role selectors (data-font-ui-en, data-font-ui-ar, data-font-code, data-font-terminal)
  const fontRoles: readonly (readonly [string, string, string])[] = [
    ["ui-en/", "data-font-ui-en", "--ds-font-default-ui-en"],
    ["ui-ar/", "data-font-ui-ar", "--ds-font-default-ui-ar"],
    ["code/", "data-font-code", "--ds-font-default-code"],
    ["terminal/", "data-font-terminal", "--ds-font-default-terminal"],
  ];
  for (const [prefix, attr, targetVar] of fontRoles) {
    for (const f of tokens.fontOptions) {
      if (!f.name.startsWith(prefix)) continue;
      const slug = f.name.slice(prefix.length);
      lines.push(`:root[${attr}="${slug}"] { ${targetVar}: var(${f.cssVar}); }`);
    }
  }
  lines.push("");

  return lines.join("\n");
}
