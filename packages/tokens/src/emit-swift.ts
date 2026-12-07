import type { TokenSet } from "./source.js";

/** Generates 0xRRGGBBAA UInt32 literals matching DynamicColor.swift expectations. */
function swiftHex(hex: string): string {
  const clean = hex.slice(1).toUpperCase();
  return `0x${clean.length === 6 ? `${clean}FF` : clean}`;
}

export function emitSwift(tokens: TokenSet): string {
  const lines: string[] = [
    "// GENERATED — DO NOT EDIT.",
    `// Source: packages/tokens/figma/variables.json (Figma file ${tokens.fileKey}).`,
    "// Run `pnpm --filter @diwan/tokens generate` to update.",
    "",
    "#if canImport(SwiftUI)",
    "import SwiftUI",
    "",
    "public extension Color {",
    "  enum dw {",
  ];

  for (const c of tokens.colors) {
    lines.push(
      `    public static let ${c.swiftMember} = Color(dwLight: ${swiftHex(c.values.light)}, dark: ${swiftHex(c.values.dark)})`,
    );
  }

  lines.push("  }", "}", "");
  lines.push("public extension CGFloat {", "  enum dw {");
  for (const d of tokens.dimensions) {
    lines.push(`    public static let ${d.swiftMember}: CGFloat = ${String(d.value)}`);
  }
  lines.push("  }", "}", "");

  lines.push("public struct DesignLanguage: Sendable, Equatable {");
  for (const l of tokens.language) {
    const swiftType = l.type === "STRING" ? "String" : "CGFloat";
    lines.push(`  public let ${l.swiftMember}: ${swiftType}`);
  }
  lines.push("");

  const formatLang = (lang: "en" | "ar", swiftName: string) => {
    lines.push(`  public static let ${swiftName} = DesignLanguage(`);
    tokens.language.forEach((l, index) => {
      const val = l.type === "STRING" ? JSON.stringify(l.values[lang]) : String(l.values[lang]);
      const comma = index === tokens.language.length - 1 ? "" : ",";
      lines.push(`    ${l.swiftMember}: ${val}${comma}`);
    });
    lines.push("  )");
  };

  formatLang("en", "english");
  lines.push("");
  formatLang("ar", "arabic");
  lines.push("}", "#endif", "");

  return lines.join("\n");
}
