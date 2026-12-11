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
const vitest = join(dirname(require.resolve("vitest/package.json")), "vitest.mjs");
const run = spawnSync(
  process.execPath,
  [vitest, "run", "--config", "vitest.e2e.config.ts", ...process.argv.slice(2)],
  { env, stdio: "inherit" },
);
if (run.error !== undefined) throw run.error;
process.exitCode = run.status ?? 1;
