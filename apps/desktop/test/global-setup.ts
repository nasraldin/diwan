import { fileURLToPath } from "node:url";

import type { TestProject } from "vitest/node";

import { ensureVendored } from "../src/vendor/vendor.js";

declare module "vitest" {
  export interface ProvidedContext {
    /** The pinned, checksum-verified Temporal CLI for this platform. */
    temporalPath: string;
    /**
     * The pinned, checksum-verified Node.js the app ships for the API; empty off macOS, where
     * the Electron e2e does not run.
     */
    vendoredNodePath: string;
  }
}

/** `apps/desktop/vendor`, where `pnpm --filter @diwan/desktop vendor` puts the binaries. */
export const VENDOR_ROOT = fileURLToPath(new URL("../vendor", import.meta.url));

/**
 * The integration tests run the real Temporal dev server and the e2e runs the app with its own
 * Node.js, so both are fetched first (once; later runs reuse them). Each download is checked
 * against the SHA-256 pinned in src/vendor/manifest.ts before it is extracted.
 */
export default async function setup(project: TestProject): Promise<void> {
  const [temporalPath, vendoredNodePath] = await Promise.all([
    ensureVendored(VENDOR_ROOT, "temporal"),
    process.platform === "darwin" ? ensureVendored(VENDOR_ROOT, "node") : Promise.resolve(""),
  ]);
  project.provide("temporalPath", temporalPath);
  project.provide("vendoredNodePath", vendoredNodePath);
}
