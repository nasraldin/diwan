import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

/**
 * The window's page (src/renderer) → dist/renderer, which the main process serves from
 * https://app.diwan.localhost/ (src/main/protocol.ts). Everything is bundled: fonts and images included, so the
 * page loads nothing from the network.
 */
export default defineConfig({
  root: fileURLToPath(new URL("src/renderer/", import.meta.url)),
  base: "/",
  build: {
    outDir: fileURLToPath(new URL("dist/renderer/", import.meta.url)),
    emptyOutDir: true,
    target: "chrome140",
    // Fonts and icons stay files (CSP allows data: images only).
    assetsInlineLimit: 0,
    sourcemap: true,
  },
});
