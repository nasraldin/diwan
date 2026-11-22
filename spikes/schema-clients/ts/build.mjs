// Bundles the browser page and the Electron app into dist/ with esbuild.
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";

const common = { bundle: true, sourcemap: false, logLevel: "warning", target: "es2023" };
mkdirSync("dist/web", { recursive: true });
mkdirSync("dist/electron", { recursive: true });
await build({
  ...common,
  entryPoints: ["web/main.ts"],
  outfile: "dist/web/app.js",
  format: "esm",
  platform: "browser",
});
await build({
  ...common,
  entryPoints: ["electron/page.ts"],
  outfile: "dist/electron/page.js",
  format: "iife",
  platform: "browser",
});
await build({
  ...common,
  entryPoints: ["electron/main.ts"],
  outfile: "dist/electron/main.mjs",
  format: "esm",
  platform: "node",
  external: ["electron"],
});
await build({
  ...common,
  entryPoints: ["electron/preload.cts"],
  outfile: "dist/electron/preload.cjs",
  format: "cjs",
  platform: "node",
  external: ["electron"],
});
copyFileSync("web/index.html", "dist/web/index.html");
copyFileSync("electron/page.html", "dist/electron/page.html");
