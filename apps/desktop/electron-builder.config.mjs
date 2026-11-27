// electron-builder (docs/13 §1 Packaging): the desktop app with the embedded control plane, for
// macOS (`--mac`), Linux (`--linux`: AppImage and .deb) and Windows (`--win`: NSIS installer), each
// for x64 and arm64. `pnpm turbo run package --filter @repo/desktop` builds, vendors and runs this
// for macOS; `package:linux` and `package:win` for the others. A Windows package is built on
// Windows (DIW-888). docs/03 §2.7b has the layout.
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { brand } from "@repo/contracts/brand";

import { postgresBinaries, postgresPackage } from "./dist/control-plane/postgres.js";
import { withEntitlementsPerFile } from "./dist/packaging/entitlements.js";
import { appEntitlementsPlist, packagedPasskeys, passkeyBuild } from "./dist/packaging/passkeys.js";
import { minimumMacOS } from "./dist/packaging/macho.js";
import { releaseEnv } from "./dist/packaging/release-env.js";
import { VENDOR } from "./dist/vendor/manifest.js";
import { ensureVendored } from "./dist/vendor/vendor.js";

/** The OS this run packages for, from electron-builder's own flag (`--mac` when none is given). */
const TARGET = process.argv.includes("--linux")
  ? "linux"
  : process.argv.includes("--win")
    ? "win"
    : "mac";
/** Node's name for that OS, as the vendor folders and the Postgres packages use it. */
const NODE_OS = { mac: "darwin", linux: "linux", win: "win32" }[TARGET];
// macOS is arm64 only (Intel Macs are a separate decision); Linux and Windows ship both CPUs.
const ARCHS = TARGET === "mac" ? ["arm64"] : ["x64", "arm64"];
// The display name can contain spaces. Installer and executable names use the CLI slug.
const PRODUCT_NAME = brand.name.en;
// A release (RELEASE=1) must be signed and notarised (src/packaging/release-env.ts).
const RELEASE = releaseEnv(process.env);
if (RELEASE.appId !== undefined && RELEASE.appId !== brand.appId) {
  throw new Error(
    `APP_BUNDLE_ID must match the bundle ID in the brand configuration (${brand.appId})`,
  );
}
const APP_ID = brand.appId;
const FILE_NAME = brand.slug;

// The vendored programs for both architectures (checked against their pinned SHA-256; a stale or
// altered copy fails here, before anything is packaged).
const vendorRoot = fileURLToPath(new URL("vendor/", import.meta.url));
const programs = await Promise.all(
  Object.keys(VENDOR).flatMap((tool) =>
    ARCHS.map((arch) => ensureVendored(vendorRoot, tool, `${NODE_OS}-${arch}`)),
  ),
);

// Postgres comes from node_modules (`@embedded-postgres/<os>-<arch>`, Windows: windows-x64 for
// both, emulated on Arm). A package without it would only fail when the owner starts it.
const embedded = createRequire(createRequire(import.meta.url).resolve("embedded-postgres"));
const postgresPackages = [...new Set(ARCHS.map((arch) => postgresPackage(NODE_OS, arch).name))];
for (const name of postgresPackages) {
  try {
    embedded.resolve(name);
  } catch {
    throw new Error(
      `${name} is not installed: run pnpm install --cpu=x64 --cpu=arm64 before packaging for ${TARGET}`,
    );
  }
}

/** `vendor/<tool>/<version>/<os>-<arch>/` → `resources/vendor/…`, where vendorRoot() looks. */
const vendored = Object.entries(VENDOR).map(([tool, spec]) => ({
  from: `vendor/${tool}/${spec.version}/${NODE_OS}-\${arch}`,
  to: `vendor/${tool}/${spec.version}/${NODE_OS}-\${arch}`,
}));

/** Only this package's own Postgres build goes in; the others are the wrong OS or CPU. */
const postgresFiles =
  TARGET === "win"
    ? ["!node_modules/@embedded-postgres/!(windows-x64)/**"]
    : [`!node_modules/@embedded-postgres/!(${NODE_OS}-\${arch})/**`];

/** macOS only: signing with per-program entitlements, passkeys and the lowest macOS. */
async function macOptions() {
  /** electron-builder's own signer (@electron/osx-sign with retries), wrapped below. */
  const { sign } = createRequire(createRequire(import.meta.url).resolve("electron-builder"))(
    "app-builder-lib/out/codeSign/macCodeSign.js",
  );
  // A certificate without its name would silently give an ad-hoc build: refuse instead.
  if (process.env["CSC_LINK"] && !process.env["CSC_NAME"]) {
    throw new Error(
      "CSC_LINK is set without CSC_NAME: name the Developer ID identity to sign with",
    );
  }
  const identity = process.env["CSC_NAME"] ?? "-";
  // Passkeys (Touch ID, optional iCloud Keychain passkeys) only in a build the owner signs with
  // a provisioning profile; otherwise the app has password and recovery codes only
  // (src/packaging/passkeys.ts, docs/14 §3).
  const passkeys = passkeyBuild({ ...process.env, ...RELEASE.passkeys }, APP_ID);
  let appEntitlements;
  if (passkeys !== null) {
    appEntitlements = join(mkdtempSync(join(tmpdir(), "app-entitlements-")), "app.plist");
    writeFileSync(appEntitlements, appEntitlementsPlist(passkeys));
  }
  return {
    passkeys,
    mac: {
      // A release ships a disk image; otherwise the app folder is enough.
      target: [{ target: process.env["RELEASE"] === "1" ? "dmg" : "dir", arch: ARCHS }],
      artifactName: `${FILE_NAME}-\${version}-macos-\${arch}.\${ext}`,
      category: "public.app-category.developer-tools",
      // Highest `minos` of the vendored programs and Postgres (Node.js 26: 13.5), so an older
      // macOS gets Apple's "not supported" message instead of a control plane that cannot start.
      minimumSystemVersion: await minimumMacOS([...programs, postgresBinaries().postgres]),
      // Every Mach-O in the bundle (Electron, the vendored Node.js and Temporal CLI, Postgres and
      // its libraries) is signed with the hardened runtime and its own entitlements. Without
      // CSC_NAME the signature is ad-hoc (no Team ID); the owner's Developer ID build sets
      // CSC_NAME and notarises (docs/14 §5).
      identity,
      hardenedRuntime: true,
      // Each program signed with only its own entitlements (src/packaging/entitlements.ts).
      sign: withEntitlementsPerFile(sign, {
        adHoc: identity === "-",
        plistDir: fileURLToPath(new URL("build/entitlements/", import.meta.url)),
        ...(appEntitlements === undefined ? {} : { appEntitlements }),
      }),
      ...(passkeys === null ? {} : { provisioningProfile: passkeys.provisioningProfile }),
      // With the App Store Connect API key (APPLE_API_KEY, _ID, _ISSUER), as a release has.
      notarize: RELEASE.notarize,
    },
  };
}

const mac = TARGET === "mac" ? await macOptions() : { passkeys: null };

/** @type {import("electron-builder").Configuration} */
export default {
  appId: APP_ID,
  // Read by the app at start (src/main/relying-party.ts): the RP ID and the Touch ID keychain group.
  extraMetadata: {
    passkeys: packagedPasskeys(mac.passkeys),
    // Linux: the window's app id (Wayland) and WM_CLASS name the .desktop entry, so the dock
    // shows the app's own icon and groups its windows.
    desktopName: `${FILE_NAME}.desktop`,
  },
  productName: PRODUCT_NAME,
  directories: { output: "release", buildResources: "build" },
  // Compiled main, preload, guard and renderer page; sources, tests and vendor/ stay out.
  // The workspace packages are copied whole; keep only what their `files` publish.
  files: [
    "dist/**/*",
    "!dist/packaging/**",
    "package.json",
    "!node_modules/@repo/*/{src,scripts,swift,fixtures,test}/**",
    "!node_modules/@repo/*/{tsconfig*.json,turbo.json,vitest.config.ts,drizzle.config.ts}",
    // Build logs and caches.
    "!node_modules/@repo/*/{.turbo,coverage}/**",
    "!**/*.{log,tsbuildinfo}",
    ...postgresFiles,
  ],
  extraResources: vendored,
  asar: true,
  // The vendored Node.js runs the guard and the API, and spawn(2) runs Postgres: none of them can
  // read an asar, so they get real files (src/main/paths.ts unpackedPath).
  // package.json goes too, so the vendored Node.js reads `"type": "module"` for the guard.
  asarUnpack: ["package.json", "dist/control-plane/**", "node_modules/**"],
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
    // The page is served at https://app.<rpId>/ by the main process (src/main/protocol.ts), so no page needs the extra
    // privileges Chromium gives file:// (docs/03 §2.7b).
    grantFileProtocolExtraPrivileges: false,
  },
  ...(TARGET === "mac" ? { mac: mac.mac } : {}),
  linux: {
    target: [
      { target: "AppImage", arch: ARCHS },
      { target: "deb", arch: ARCHS },
    ],
    category: "Development",
    executableName: FILE_NAME,
    // One name pattern for every Linux artefact: <name>-<version>-linux-<arch>.<AppImage|deb>.
    artifactName: `${FILE_NAME}-\${version}-linux-\${arch}.\${ext}`,
    maintainer: "Nasr Aldin <ns@nasraldin.com>",
  },
  win: {
    target: [{ target: "nsis", arch: ARCHS }],
    artifactName: `${FILE_NAME}-\${version}-windows-\${arch}-setup.\${ext}`,
  },
  nsis: {
    // One installer per CPU (no combined installer carrying both).
    buildUniversalInstaller: false,
    // Per-user install, no administrator prompt; the owner chooses the folder.
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
  },
};
