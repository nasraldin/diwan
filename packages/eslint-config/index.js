import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import { fileURLToPath } from "node:url";
import tseslint from "typescript-eslint";

// The repository root (this file is packages/eslint-config/index.js). A fixed root, unlike
// process.cwd(), gives the same result from a package, the repo root or an editor.
const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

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
    },
    rules: {
      eqeqeq: ["error", "always"],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/explicit-module-boundary-types": "error",
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
