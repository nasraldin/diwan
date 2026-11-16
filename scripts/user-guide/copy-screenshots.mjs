#!/usr/bin/env node
// The user guide's app screenshots (DIW-928) are the e2e's own (apps/desktop/e2e/screenshots),
// so they always show the app as its tests last saw it. Rerun after the e2e updates them:
//
//   node scripts/user-guide/copy-screenshots.mjs
import { copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const from = join(root, "apps/desktop/e2e/screenshots");
const to = join(root, "docs/user-guide/images");

/** Guide image name → the e2e screenshot it is (English, light; one in Arabic). */
export const SCREENSHOTS = {
  "welcome.jpg": "s12-a1-step.en.light.jpg",
  "welcome-arabic.jpg": "s12-a1-step.ar.light.jpg",
  "where-it-runs.jpg": "s12-a2-step.en.light.jpg",
  "owner-account.jpg": "s12-b1-step-filling.en.light.jpg",
  "passkey-offer.jpg": "s12-b1b-step-offer.en.light.jpg",
  "recovery-codes.jpg": "s12-b1c-step-unsaved.en.light.jpg",
  "about-you.jpg": "s12-b2-step.en.light.jpg",
  "first-workspace.jpg": "s12-b3-step.en.light.jpg",
  "home.jpg": "s12-done-home.en.light.jpg",
  "sign-in.jpg": "s12-signin-password.en.light.jpg",
  "home-running.jpg": "s01-home-running.en.light.jpg",
  "run-timeline.jpg": "s04-run-timeline.en.light.jpg",
  "run-terminal.jpg": "s04-run-terminal.en.light.jpg",
  "run-paused-limit.jpg": "s04-run-paused-limit.en.light.jpg",
  "usage.jpg": "s08-usage.en.light.jpg",
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, source] of Object.entries(SCREENSHOTS)) {
    const path = join(from, source);
    if (!existsSync(path)) throw new Error(`no e2e screenshot ${source}: run the desktop e2e`);
    copyFileSync(path, join(to, name));
  }
  console.log(
    `copied ${String(Object.keys(SCREENSHOTS).length)} screenshots into docs/user-guide/images`,
  );
}
