import { generatedHeader } from "./emit-css.js";
import type { ColorValue, TokenSet } from "./source.js";

/** `#RRGGBB[AA]` as a Swift `0xRRGGBBAA` literal. */
function rgba(hex: string): string {
  return `0x${hex.slice(1)}${hex.length === 7 ? "FF" : ""}`;
}

function describe(value: ColorValue): string {
  return value.alias === undefined ? value.hex : `${value.alias} ${value.hex}`;
}

/**
 * Tokens.swift for the DesignTokens package. Members are the iOS code syntax from Figma:
 * `Color.dw.<member>`, `CGFloat.dw.<member>` and `dwLanguage.<member>` (a DesignLanguage, read
 * from the SwiftUI environment). Colours are resolved from the primitives; Swift exposes
 * semantic tokens only. Support code lives in DynamicColor.swift and DesignLanguage+Environment.swift.
 */
export function emitSwift(tokens: TokenSet): string {
  const lines: string[] = [
    ...generatedHeader(tokens.fileKey).map((l) => `// ${l}`),
    "",
    "import SwiftUI",
    "",
    "extension Color {",
    "  /// Semantic colours from the Figma Color collection. Each one follows the light or dark",
    "  /// appearance of the view that draws it.",
    "  public enum dw {",
    ...tokens.colors.flatMap((c) => [
      `    /// \`${c.name}\` · light ${describe(c.light)} · dark ${describe(c.dark)}`,
      `    public static let ${c.member} = Color(dwLight: ${rgba(c.light.hex)}, dark: ${rgba(c.dark.hex)})`,
    ]),
    "  }",
    "}",
    "",
    "extension CGFloat {",
    "  /// Spacing, radius and layout in points, from the Figma Dimension collection.",
    "  public enum dw {",
    ...tokens.dimensions.flatMap((d) => [
      `    /// \`${d.name}\``,
      `    public static let ${d.member}: CGFloat = ${String(d.value)}`,
    ]),
    "  }",
    "}",
    "",
    "/// Values that change with the interface language, from the Figma Language collection:",
    "/// the font family, and line height and letter-spacing (points) per text style.",
    "/// Read it from the environment: `@Environment(\\.dwLanguage) private var dwLanguage`.",
    "public struct DesignLanguage: Equatable, Sendable {",
    ...tokens.language.flatMap((t) => [
      `  /// \`${t.name}\``,
      `  public let ${t.member}: ${t.kind === "string" ? "String" : "CGFloat"}`,
    ]),
    "",
    "  /// English (Geist).",
    "  public static let english = DesignLanguage(",
    ...tokens.language.map(
      (t, i, all) =>
        `    ${t.member}: ${t.kind === "string" ? JSON.stringify(t.en) : String(t.en)}${i === all.length - 1 ? "" : ","}`,
    ),
    "  )",
    "",
    "  /// العربية (Readex Pro, right to left).",
    "  public static let arabic = DesignLanguage(",
    ...tokens.language.map(
      (t, i, all) =>
        `    ${t.member}: ${t.kind === "string" ? JSON.stringify(t.ar) : String(t.ar)}${i === all.length - 1 ? "" : ","}`,
    ),
    "  )",
    "}",
  ];
  return `${lines.join("\n")}\n`;
}
