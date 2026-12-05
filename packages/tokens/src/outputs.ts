import { emitCss } from "./emit-css.js";
import { emitSwift } from "./emit-swift.js";
import { emitTs } from "./emit-ts.js";
import { parseTokenSource } from "./source.js";

/** The source, relative to the package root. */
export const SOURCE_PATH = "figma/variables.json";

/** Generated files, relative to the package root. All are committed; a test keeps them current. */
export const OUTPUT_PATHS = {
  css: "css/tokens.css",
  ts: "src/generated/tokens.ts",
  swift: "swift/Sources/DesignTokens/Tokens.swift",
} as const;

/** Every generated file's content, by path relative to the package root. */
export function buildOutputs(sourceJson: unknown): Record<string, string> {
  const tokens = parseTokenSource(sourceJson);
  return {
    [OUTPUT_PATHS.css]: emitCss(tokens),
    [OUTPUT_PATHS.ts]: emitTs(tokens),
    [OUTPUT_PATHS.swift]: emitSwift(tokens),
  };
}
