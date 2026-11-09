// electron-builder (docs/13 §1 Packaging): the macOS app with the embedded control plane.
// `pnpm --filter @diwan/desktop package` builds, vendors and runs this. docs/03 §2.7b has the layout.
import { VENDOR } from "./dist/vendor/manifest.js";

/** `vendor/<tool>/<version>/darwin-<arch>/` → `Contents/Resources/vendor/…`, where vendorRoot() looks. */
const vendored = Object.entries(VENDOR).map(([tool, spec]) => ({
  from: `vendor/${tool}/${spec.version}/darwin-\${arch}`,
  to: `vendor/${tool}/${spec.version}/darwin-\${arch}`,
}));

/** @type {import("electron-builder").Configuration} */
export default {
  appId: "io.github.nasraldin.diwan",
  productName: "Diwan",
  directories: { output: "release", buildResources: "build" },
  // Compiled main, preload, guard and renderer page; sources, tests and vendor/ stay out.
  // The workspace packages are copied whole; keep only what their `files` publish.
  files: [
    "dist/**/*",
    "package.json",
    "!node_modules/@diwan/*/{src,scripts,swift,fixtures,test}/**",
    "!node_modules/@diwan/*/{tsconfig*.json,turbo.json,vitest.config.ts,drizzle.config.ts}",
  ],
  extraResources: vendored,
  asar: true,
  // The vendored Node.js runs the guard and the API, and spawn(2) runs Postgres: none of them can
  // read an asar, so they get real files (src/main/paths.ts unpackedPath).
  asarUnpack: ["dist/control-plane/**", "node_modules/**"],
  // No native Node modules: the API runs on the vendored Node.js, and nothing is rebuilt for Electron.
  npmRebuild: false,
  nodeGypRebuild: false,
  electronFuses: {
    // The app is never a general Node.js interpreter, and takes no Node options or debugger flags.
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableCookieEncryption: true,
    onlyLoadAppFromAsar: true,
    enableEmbeddedAsarIntegrityValidation: true,
  },
  mac: {
    target: [{ target: "dir" }],
    category: "public.app-category.developer-tools",
    minimumSystemVersion: "13.0",
    // Ad-hoc signature: every Mach-O in the bundle (Electron, vendored Node.js and Temporal,
    // Postgres and its libraries) is signed, with no Team ID. The owner's Developer ID build
    // sets CSC_NAME (or `-c.mac.identity=…`) and notarises (docs/14 §6).
    identity: process.env["CSC_NAME"] ?? "-",
    hardenedRuntime: true,
    entitlements: "build/entitlements.mac.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    notarize: false,
  },
};
