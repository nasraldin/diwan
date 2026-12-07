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

/** Each illustrated step has an English and an Arabic light-theme capture. */
const steps = {
  welcome: "s12-a1-step",
  "where-it-runs": "s12-a2-step",
  "owner-account": "s12-b1-step-filling",
  "passkey-offer": "s12-b1b-step-offer",
  "recovery-codes": "s12-b1c-step-unsaved",
  "about-you": "s12-b2-step",
  "first-workspace": "s12-b3-step",
  home: "s12-done-home",
  "sign-in": "s12-signin-password",
  "home-running": "s01-home-running",
  "run-timeline": "s04-run-timeline",
  "run-terminal": "s04-run-terminal",
  "run-paused-limit": "s04-run-paused-limit",
  usage: "s08-usage",
};

export const SCREENSHOTS = Object.fromEntries(
  Object.entries(steps).flatMap(([name, capture]) => [
    [`${name}.jpg`, `${capture}.en.light.jpg`],
    [`${name}-arabic.jpg`, `${capture}.ar.light.jpg`],
  ]),
);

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
