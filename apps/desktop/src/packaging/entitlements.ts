import { join } from "node:path";

import { isMainApp } from "./passkeys.js";

/**
 * Which hardened-runtime entitlements each signed file of Moca Studio.app gets (docs/14 §5). Each
 * program gets only what it was shown to need, and the one weakening entitlement,
 * `disable-library-validation`, only in an ad-hoc build and only for programs that load libraries
 * signed alongside them: an ad-hoc signature has no Team ID, so library validation refuses every
 * non-Apple library ("mapping process and mapped file (non-platform) have different Team IDs").
 * A Developer ID build signs everything with one Team ID, so it never needs it.
 *
 * | File | Developer ID | Ad-hoc adds |
 * |---|---|---|
 * | Moca Studio.app and its Electron helper apps (V8, Electron Framework) | allow-jit | disable-library-validation |
 * | vendored Node.js (V8: aborts at start without it) | allow-jit | — |
 * | Postgres programs (`@embedded-postgres/…/native/bin`, load `../lib`) | none | disable-library-validation |
 * | Temporal CLI (Go, no JIT, system libraries only), libraries, frameworks, crashpad | none | — |
 *
 * Used by electron-builder.config.mjs; not part of the app (the config excludes dist/packaging).
 */

export type EntitlementsFile = "jit" | "jit.adhoc" | "library-validation.adhoc" | "none";

export function entitlementsFor(file: string, options: { adHoc: boolean }): EntitlementsFile {
  const { adHoc } = options;
  if (/\/vendor\/node\/[^/]+\/darwin-[^/]+\/node$/.test(file)) return "jit";
  if (/\/node_modules\/@embedded-postgres\/darwin-[^/]+\/native\/bin\/[^/]+$/.test(file)) {
    return adHoc ? "library-validation.adhoc" : "none";
  }
  // The app itself and Electron's helper apps (renderer, GPU, plugin, utility).
  if (file.endsWith(".app") && !file.includes("/Contents/Resources/")) {
    return adHoc ? "jit.adhoc" : "jit";
  }
  return "none";
}

/** The part of @electron/osx-sign's options this changes (electron-builder passes the rest). */
export interface SignOptions {
  optionsForFile?: (file: string) => object;
  [option: string]: unknown;
}
export type Signer = (options: SignOptions) => Promise<unknown>;

/**
 * Wraps electron-builder's signer so each file gets {@link entitlementsFor}'s plist from
 * `plistDir` (`<name>.plist`) instead of one set of entitlements for everything.
 */
export function withEntitlementsPerFile(
  sign: Signer,
  options: {
    adHoc: boolean;
    plistDir: string;
    /** The app bundle's own plist when the build has passkeys (src/packaging/passkeys.ts). */
    appEntitlements?: string;
  },
): Signer {
  return (signOptions) =>
    sign({
      ...signOptions,
      optionsForFile: (file: string) => ({
        ...signOptions.optionsForFile?.(file),
        entitlements:
          options.appEntitlements !== undefined && isMainApp(file)
            ? options.appEntitlements
            : join(options.plistDir, `${entitlementsFor(file, options)}.plist`),
      }),
    });
}
