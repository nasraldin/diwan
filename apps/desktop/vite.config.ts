import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const clientDirective = /^"use client";/;

/**
 * The window's page (src/renderer) → dist/renderer, which the main process serves from
 * https://app.diwan.localhost/ (src/main/protocol.ts). Everything is bundled: fonts and images included, so the
 * page loads nothing from the network.
 */
export default defineConfig({
  root: fileURLToPath(new URL("src/renderer/", import.meta.url)),
  base: "/",
  plugins: [
    {
      name: "desktop-workspace-source-maps",
      apply: "build",
      enforce: "pre",
      load: {
        filter: { id: /\/packages\/ui\/dist\/.+\.js$/ },
        async handler(id) {
          const [code, map] = await Promise.all([
            readFile(id, "utf8"),
            readFile(`${id}.map`, "utf8"),
          ]);
          return { code, map };
        },
      },
    },
    {
      name: "desktop-client-directives",
      apply: "build",
      enforce: "pre",
      transform: {
        filter: {
          id: /\/node_modules\/(?:framer-motion|@radix-ui\/react-[^/]+)\/dist\/.*\.mjs$/,
          code: clientDirective,
        },
        handler(code) {
          // The Electron renderer runs entirely on the client. Keep source map offsets intact.
          return {
            code: code.replace(clientDirective, (directive) => " ".repeat(directive.length)),
            map: null,
          };
        },
      },
    },
  ],
  build: {
    outDir: fileURLToPath(new URL("dist/renderer/", import.meta.url)),
    emptyOutDir: true,
    target: "chrome140",
    // Fonts and icons stay files (CSP allows data: images only).
    assetsInlineLimit: 0,
    sourcemap: true,
    rolldownOptions: {
      output: {
        // Preserve execution order across chunks that import one another.
        strictExecutionOrder: true,
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: "terminal", test: /\/node_modules\/@xterm\/xterm\// },
            { name: "vendor", test: /\/node_modules\//, maxSize: 500_000, entriesAware: true },
            { name: "design-system", test: /\/packages\/(?:ui|tokens)\/dist\// },
            { name: "design-preview", test: /\/renderer\/screens\/design-preview\// },
            { name: "locale-en", test: /\/packages\/i18n\/dist\/locales\/en\.json$/ },
            { name: "locale-ar", test: /\/packages\/i18n\/dist\/locales\/ar\.json$/ },
          ],
        },
      },
    },
  },
});
