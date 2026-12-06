#!/usr/bin/env node
import { fileURLToPath } from "node:url";

import { VENDOR, type VendorToolName } from "./manifest.js";
import { ensureVendored } from "./vendor.js";

/**
 * `pnpm --filter @diwan/desktop vendor`: fetches and verifies the pinned Node.js and Temporal
 * CLI for this platform into `apps/desktop/vendor/` (git-ignored). Packaging copies that folder
 * into the app's resources.
 */
const root = fileURLToPath(new URL("../../vendor", import.meta.url));
for (const tool of Object.keys(VENDOR) as VendorToolName[]) {
  const path = await ensureVendored(root, tool);
  process.stdout.write(`${tool} ${VENDOR[tool].version}: ${path}\n`);
}
