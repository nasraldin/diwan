// electron-builder (docs/13 §1 Packaging): the macOS app with the embedded control plane.
// `pnpm --filter @diwan/desktop package` builds, vendors and runs this. docs/03 §2.7b has the layout.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { entitlementsFor } from "./dist/packaging/entitlements.js";
import { VENDOR } from "./dist/vendor/manifest.js";

/** electron-builder's own signer (@electron/osx-sign with retries), wrapped below. */
const { sign } = createRequire(createRequire(import.meta.url).resolve("electron-builder"))(
  "app-builder-lib/out/codeSign/macCodeSign.js",
);

const identity = process.env["CSC_NAME"] ?? "-";
const adHoc = identity === "-";

/**
 * Signs with electron-builder's signer, but with each file's own entitlements
 * (src/packaging/entitlements.ts) instead of one set for everything.
 */
const signWithEntitlementsPerFile = (options) =>
  sign({
    ...options,
    optionsForFile: (file) => ({
      ...options.optionsForFile(file),
      entitlements: fileURLToPath(
        new URL(`build/entitlements/${entitlementsFor(file, { adHoc })}.plist`, import.meta.url),
      ),
    }),
  });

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
    "!dist/packaging/**",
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
    // Every Mach-O in the bundle (Electron, the vendored Node.js and Temporal CLI, Postgres and
    // its libraries) is signed with the hardened runtime and its own entitlements. Without
    // CSC_NAME the signature is ad-hoc (no Team ID); the owner's Developer ID build sets CSC_NAME
    // and notarises (docs/14 §6).
    identity,
    hardenedRuntime: true,
    sign: signWithEntitlementsPerFile,
    notarize: false,
  },
};
