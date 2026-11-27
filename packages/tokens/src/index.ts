/**
 * @repo/tokens: design tokens generated from the Figma variables of "Moca Studio — Design System".
 *
 * - CSS: import `@repo/tokens/tokens.css` and use `var(--ds-…)` (docs/13 §3).
 * - TypeScript: the constants below, for code that needs resolved values (charts).
 * - Swift: the DesignTokens package in `swift/`.
 */
import { colors, dimensions, language, primitives } from "./generated/tokens.js";

export { colors, dimensions, language, primitives };

export type PrimitiveName = keyof typeof primitives;
export type ColorName = keyof typeof colors;
export type DimensionName = keyof typeof dimensions;
export type LanguageTokenName = keyof typeof language;
export type TokenName = PrimitiveName | ColorName | DimensionName | LanguageTokenName;

export type Theme = "light" | "dark";
export type InterfaceLanguage = "en" | "ar";

/** The CSS reference for a token, exactly its Figma code syntax, e.g. `var(--ds-bg-canvas)`. */
export function cssVar(name: TokenName): string {
  if (Object.hasOwn(colors, name)) return colors[name as ColorName].css;
  if (Object.hasOwn(dimensions, name)) return dimensions[name as DimensionName].css;
  if (Object.hasOwn(language, name)) return language[name as LanguageTokenName].css;
  return primitives[name as PrimitiveName].css;
}

/** A semantic colour resolved for a theme: `#RRGGBB` or `#RRGGBBAA`. */
export function resolveColor(name: ColorName, theme: Theme): string {
  return colors[name][theme];
}
