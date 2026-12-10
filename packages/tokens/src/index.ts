import {
  accents,
  brand,
  colors,
  dimensions,
  fontOptions,
  language,
  primitives,
} from "./generated/tokens.js";

export { accents, brand, colors, dimensions, fontOptions, language, primitives };

export type PrimitiveName = keyof typeof primitives;
export type AccentTokenName = keyof typeof accents;
export type ColorName = keyof typeof colors;
export type DimensionName = keyof typeof dimensions;
export type LanguageTokenName = keyof typeof language;
export type FontOptionName = keyof typeof fontOptions;
export type BrandTokenName = keyof typeof brand;
export type TokenName =
  PrimitiveName | AccentTokenName | ColorName | DimensionName | LanguageTokenName | FontOptionName;

export type Theme = "light" | "dark";
export type InterfaceLanguage = "en" | "ar";
export type AccentName = "iris" | "teal" | "leaf" | "sunflower" | "rose" | "plum";
export type ColorVisionMode = "none" | "red-green" | "blue-yellow";

export const UI_EN_FONTS = [
  "readex-pro",
  "google-sans",
  "google-sans-flex",
  "roboto",
  "open-sans",
  "inter",
  "arimo",
  "noto-sans",
  "raleway",
  "rubik",
] as const;
export type UiEnFont = (typeof UI_EN_FONTS)[number];

export const UI_AR_FONTS = [
  "readex-pro",
  "google-sans",
  "rubik",
  "tajawal",
  "noto-sans-arabic",
  "zain",
] as const;
export type UiArFont = (typeof UI_AR_FONTS)[number];

export const CODE_FONTS = ["ibm-plex-mono", "jetbrains-mono", "source-code-pro"] as const;
export type CodeFont = (typeof CODE_FONTS)[number];

export const TERMINAL_FONTS = [
  "blexmono",
  "annotation-mono",
  "adwaita-mono",
  "caskaydia-cove",
  "caskaydia-mono",
  "code-new-roman",
  "comic-shanns-mono",
  "daddy-time-mono",
  "fira-code",
  "meslo-lgs",
  "sauce-code-pro",
] as const;
export type TerminalFont = (typeof TERMINAL_FONTS)[number];

export interface ResolveColorOptions {
  readonly accent?: AccentName;
  readonly colorVision?: ColorVisionMode;
  readonly highContrast?: boolean;
}

/** Reference a generated CSS custom property for inline styles or theme adapters. */
export function cssVar(name: TokenName): string {
  if (name in colors) return `var(${colors[name as ColorName].cssVar})`;
  if (name in dimensions) return `var(${dimensions[name as DimensionName].cssVar})`;
  if (name in language) return `var(${language[name as LanguageTokenName].cssVar})`;
  if (name in accents) return `var(${accents[name as AccentTokenName].cssVar})`;
  if (name in fontOptions) return `var(${fontOptions[name as FontOptionName].cssVar})`;
  return `var(${primitives[name as PrimitiveName].cssVar})`;
}

/** Concrete hex colour for non-CSS targets (xterm, canvas) across theme, accent and accessibility modes. */
export function resolveColor(name: ColorName, theme: Theme, options?: ResolveColorOptions): string {
  const entry = colors[name];
  const modeKey = resolveModeKey(theme, options);
  const accentRef = entry.accentRefs[modeKey];
  if (accentRef && options?.accent && accentRef in accents) {
    return accents[accentRef][options.accent];
  }
  return entry[modeKey];
}

function resolveModeKey(
  theme: Theme,
  options?: ResolveColorOptions,
): keyof (typeof colors)[ColorName]["accentRefs"] {
  if (options?.highContrast) {
    return theme === "dark" ? "highContrastDark" : "highContrastLight";
  }
  if (options?.colorVision === "red-green") {
    return theme === "dark" ? "redGreenDark" : "redGreenLight";
  }
  if (options?.colorVision === "blue-yellow") {
    return theme === "dark" ? "blueYellowDark" : "blueYellowLight";
  }
  return theme === "dark" ? "dark" : "light";
}
