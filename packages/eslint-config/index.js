import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import { fileURLToPath } from "node:url";
import tseslint from "typescript-eslint";

// The repository root (this file is packages/eslint-config/index.js). A fixed root, unlike
// process.cwd(), gives the same result from a package, the repo root or an editor.
const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

// Keep necessary exceptions local, named and reviewable.
const disableReason = {
  meta: {
    type: "problem",
    schema: [],
    messages: { reason: "Name the rule and explain a single-line exception with -- reason." },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const text = comment.value.trim();
          if (
            /^eslint-disable\b/.test(text) &&
            !/^eslint-disable-(?:next-)?line\s+[\w@/-]+(?:\s*,\s*[\w@/-]+)*\s+--\s+\S/.test(text)
          ) {
            context.report({ node: comment, messageId: "reason" });
          }
        }
      },
    };
  },
};

/**
 * Shared ESLint config for Diwan.
 *
 * TypeScript files get the strict, type-aware rule set. JavaScript config files get the
 * same rules without type information. Prettier owns formatting, so its config goes last.
 */
export default defineConfig(
  globalIgnores([
    "**/dist/",
    "**/coverage/",
    "**/.turbo/",
    // SwiftPM build folders (dependency checkouts with their own JavaScript).
    "**/.build/",
    // Runs inside Figma's plugin sandbox (top-level await and return), not in Node.
    "packages/tokens/figma/",
    // Generated from proto/ by protoc-gen-es (pnpm proto); `pnpm check:proto` keeps it exactly
    // what the schema generates, so it is not linted as hand-written code.
    "packages/api-client/src/gen/",
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: repoRoot,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
      reportUnusedInlineConfigs: "error",
    },
    plugins: { diwan: { rules: { "disable-reason": disableReason } } },
    rules: {
      "diwan/disable-reason": "error",
      eqeqeq: ["error", "always"],
      // strictTypeChecked 8.73 added this rule. It cannot see construction through a
      // library factory, so it rejects every drizzle `drizzle(pool, { schema })` database
      // and transaction — the only way drizzle-orm builds them — and the `WebSocket`
      // parameter @fastify/websocket hands websocket handlers. The rule has no options;
      // all 16 findings were false positives against those official patterns.
      // Re-enable when it learns to accept values whose declared type is the class.
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
    },
  },
  {
    // This syntax rule survives disableTypeChecked. Only TS can express the annotations.
    files: ["**/*.{ts,tsx,cts,mts}"],
    rules: { "@typescript-eslint/explicit-module-boundary-types": "error" },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
