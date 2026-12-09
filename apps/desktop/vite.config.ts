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
  },
});
