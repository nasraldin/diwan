import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { goExecutable } from "../../../scripts/go/toolchain.mjs";

const env = { ...process.env };
if (env.APP_E2E_POSTGRES_ARCHIVE === undefined) {
  const nodeDir = fileURLToPath(new URL("../../../node/", import.meta.url));
  env.APP_E2E_POSTGRES_ARCHIVE = execFileSync(goExecutable(), ["run", "./_tools/preparepostgres"], {
    cwd: nodeDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
if (args.some((arg) => /^--coverage(?:\.enabled)?(?:=true)?$/.test(arg))) {
  // Minification combines statements that V8 can no longer map back to their source lines.
  const vite = join(dirname(require.resolve("vite/package.json")), "bin", "vite.js");
  execFileSync(process.execPath, [vite, "build", "--minify", "false"], { env, stdio: "inherit" });
}
const vitest = join(dirname(require.resolve("vitest/package.json")), "vitest.mjs");
const run = spawnSync(
  process.execPath,
  [vitest, "run", "--config", "vitest.e2e.config.ts", ...args],
  { env, stdio: "inherit" },
);
if (run.error !== undefined) throw run.error;
process.exitCode = run.status ?? 1;
