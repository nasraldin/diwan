// electron-builder (docs/13 §1 Packaging): the desktop app and the node program (`diwan`),
// for macOS (`--mac`), Linux (`--linux`: AppImage and .deb) and Windows (`--win`: NSIS), each
// for the architectures below. The package does not contain PostgreSQL, Temporal or Node.js:
// the node starts those on the machine (DIW-975).
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { brand } from "@diwan/contracts/brand";

import { goExecutable } from "../../scripts/go/toolchain.mjs";

import { checkPackagedApp } from "./dist/packaging/check-package.js";
import { withEntitlementsPerFile } from "./dist/packaging/entitlements.js";
import { appEntitlementsPlist, packagedPasskeys, passkeyBuild } from "./dist/packaging/passkeys.js";
import { minimumMacOS } from "./dist/packaging/macho.js";
import { releaseEnv } from "./dist/packaging/release-env.js";

/** The OS this run packages for, from electron-builder's own flag (`--mac` when none is given). */
const TARGET = ["linux", "win"].find((target) => process.argv.includes("--" + target)) ?? "mac";
const GOOS = { mac: "darwin", linux: "linux", win: "windows" }[TARGET];
// macOS is arm64 only (Intel Macs are a separate decision); Linux and Windows ship both CPUs.
const supportedArchs = TARGET === "mac" ? ["arm64"] : ["x64", "arm64"];
const requestedArchs = supportedArchs.filter((arch) => process.argv.includes(`--${arch}`));
const ARCHS = requestedArchs.length > 0 ? requestedArchs : supportedArchs;
const PRODUCT_NAME = brand.name.en;
const RELEASE = releaseEnv(process.env);
if (RELEASE.appId !== undefined && RELEASE.appId !== brand.appId) {
  throw new Error(
    `APP_BUNDLE_ID must match the bundle ID in the brand configuration (${brand.appId})`,
  );
}
const APP_ID = brand.appId;
const FILE_NAME = brand.slug;
const storeVersion = TARGET === "win" ? process.env["WINDOWS_STORE_VERSION"] : undefined;
const storeIdentity = process.env["WINDOWS_STORE_IDENTITY_NAME"];
const storePublisher = process.env["WINDOWS_STORE_PUBLISHER"];
const storePublisherDisplayName = process.env["WINDOWS_STORE_PUBLISHER_DISPLAY_NAME"];

if (storeVersion !== undefined) {
  const versionParts = storeVersion.split(".");
  if (
    !/^[1-9]\d*\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(storeVersion) ||
    versionParts.some((field) => Number(field) > 65_535)
  ) {
    throw new Error(
      "WINDOWS_STORE_VERSION must be major.minor.patch with a nonzero major and each field at most 65535",
    );
  }
  if (!storeIdentity || !storePublisher || !storePublisherDisplayName) {
    throw new Error("Set the three Windows package identity variables from Partner Center");
  }
}

const BINARY = TARGET === "win" ? `${FILE_NAME}.exe` : FILE_NAME;
const NODE_DIR = fileURLToPath(new URL("../../node", import.meta.url));

/** One `diwan` for an electron-builder architecture, at dist/node-<arch>/. */
function buildAppnode(arch) {
  const goarch = arch === "x64" ? "amd64" : arch;
  const dir = fileURLToPath(new URL(`dist/node-${arch}/`, import.meta.url));
  mkdirSync(dir, { recursive: true });
  const out = join(dir, BINARY);
  execFileSync(goExecutable(), ["build", "-o", out, "./cmd/appnode"], {
    cwd: NODE_DIR,
    env: { ...process.env, CGO_ENABLED: "0", GOOS, GOARCH: goarch },
    stdio: "inherit",
  });
  return out;
}

execFileSync(goExecutable(), ["run", "./_tools/preparetemporal"], {
  cwd: NODE_DIR,
  stdio: "inherit",
});
const built = ARCHS.map((arch) => buildAppnode(arch));

/** macOS only: signing with per-program entitlements, passkeys and the lowest macOS. */
async function macOptions() {
  const { sign } = createRequire(createRequire(import.meta.url).resolve("electron-builder"))(
    "app-builder-lib/out/codeSign/macCodeSign.js",
  );
  if (process.env["CSC_LINK"] && !process.env["CSC_NAME"]) {
    throw new Error(
      "CSC_LINK is set without CSC_NAME: name the Developer ID identity to sign with",
    );
  }
  const identity = process.env["CSC_NAME"] ?? "-";
  const passkeys = passkeyBuild({ ...process.env, ...RELEASE.passkeys });
  let appEntitlements;
  if (passkeys !== null) {
    appEntitlements = join(mkdtempSync(join(tmpdir(), "app-entitlements-")), "app.plist");
    writeFileSync(appEntitlements, appEntitlementsPlist(passkeys));
  }
  return {
    passkeys,
    mac: {
      icon: fileURLToPath(new URL("../../brand/desktop/macos/icon.icns", import.meta.url)),
      target: [{ target: process.env["RELEASE"] === "1" ? "dmg" : "dir", arch: ARCHS }],
      artifactName: `${FILE_NAME}-\${version}-macos-\${arch}.\${ext}`,
      category: "public.app-category.developer-tools",
      // The node's own macOS minimum. Electron's is lower.
      minimumSystemVersion: await minimumMacOS(built),
      identity,
      hardenedRuntime: true,
      sign: withEntitlementsPerFile(sign, {
        adHoc: identity === "-",
        plistDir: fileURLToPath(new URL("build/entitlements/", import.meta.url)),
        ...(appEntitlements === undefined ? {} : { appEntitlements }),
      }),
      ...(passkeys === null ? {} : { provisioningProfile: passkeys.provisioningProfile }),
      notarize: RELEASE.notarize,
    },
  };
}

const mac = TARGET === "mac" ? await macOptions() : { passkeys: null };

/** @type {import("electron-builder").Configuration} */
export default {
  appId: APP_ID,
  toolsets: { appimage: "1.0.3" },
  extraMetadata: {
    passkeys: packagedPasskeys(mac.passkeys),
    desktopName: `${FILE_NAME}.desktop`,
    ...(storeVersion === undefined ? {} : { version: storeVersion }),
  },
  productName: PRODUCT_NAME,
  directories: { output: "release", buildResources: "build" },
  files: [
    "dist/**/*",
    "!dist/packaging/**",
    `!dist/${FILE_NAME}`,
    `!dist/${FILE_NAME}.exe`,
    "!dist/node-*/**",
    "package.json",
    "!node_modules/@diwan/*/{src,scripts,swift,fixtures,test}/**",
    "!node_modules/@diwan/*/{tsconfig*.json,turbo.json,vitest.config.ts,drizzle.config.ts}",
    "!node_modules/@diwan/*/{.turbo,coverage}/**",
    "!**/*.{log,tsbuildinfo}",
    "!node_modules/embedded-postgres/**",
    "!node_modules/@embedded-postgres/**",
    "!node_modules/pg/**",
    "!node_modules/@diwan/server/**",
  ],
  extraResources: [
    { from: `dist/node-\${arch}/${BINARY}`, to: BINARY },
    {
      from:
        TARGET === "linux"
          ? "../../brand/desktop/linux/256x256.png"
          : "../../brand/png/diwan-app-icon-180.png",
      to: "window-icon.png",
    },
  ],
  afterPack: checkPackagedApp,
  asar: true,
  npmRebuild: false,
  nodeGypRebuild: false,
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableCookieEncryption: true,
    onlyLoadAppFromAsar: true,
    enableEmbeddedAsarIntegrityValidation: true,
    grantFileProtocolExtraPrivileges: false,
  },
  ...(TARGET === "mac" ? { mac: mac.mac } : {}),
  linux: {
    icon: fileURLToPath(new URL("../../brand/desktop/linux", import.meta.url)),
    target: [
      { target: "AppImage", arch: ARCHS },
      { target: "deb", arch: ARCHS },
    ],
    category: "Development",
    // Reserve the bare slug for the standalone CLI on PATH.
    executableName: `${FILE_NAME}-desktop`,
    artifactName: `${FILE_NAME}-\${version}-linux-\${arch}.\${ext}`,
    maintainer: "Nasr Aldin <ns@nasraldin.com>",
  },
  deb: {
    recommends: ["libappindicator3-1", "libsecret-tools"],
  },
  win: {
    icon: fileURLToPath(new URL("../../brand/desktop/windows/icon.ico", import.meta.url)),
    target: [{ target: storeVersion === undefined ? "nsis" : "appx", arch: ARCHS }],
    ...(storeVersion === undefined ? {} : { signAndEditExecutable: false }),
    artifactName: `${FILE_NAME}-\${version}-windows-\${arch}-setup.\${ext}`,
  },
  ...(storeVersion === undefined
    ? {}
    : {
        appx: {
          displayName: PRODUCT_NAME,
          applicationId: APP_ID,
          identityName: storeIdentity,
          publisher: storePublisher,
          publisherDisplayName: storePublisherDisplayName,
          artifactName: `${FILE_NAME}-\${version}-windows-\${arch}.msix`,
          minVersion: "10.0.22000.0",
        },
      }),
  nsis: {
    // Keep the upgrade and uninstall registration derived from the previous desktop app ID.
    guid: "c1596e45-f79e-58f1-b753-0fac2ee1e7ad",
    buildUniversalInstaller: false,
    oneClick: false,
    perMachine: true,
    allowToChangeInstallationDirectory: false,
  },
};
