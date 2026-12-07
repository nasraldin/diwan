// Builds the node for this machine into apps/desktop/dist/appnode (appnode.exe on Windows).
// The packaged app builds one binary per architecture in electron-builder.config.mjs.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { goExecutable } from "../../../scripts/go/toolchain.mjs";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(desktop, "dist");
mkdirSync(out, { recursive: true });
const name = process.platform === "win32" ? "appnode.exe" : "appnode";
const nodeDir = join(desktop, "..", "..", "node");
execFileSync(goExecutable(), ["run", "./_tools/preparetemporal"], {
  cwd: nodeDir,
  stdio: "inherit",
});
// A coverage run of the desktop exercises the same binary and installed service.
const coverage = process.env.GOCOVERDIR ? ["-cover"] : [];
execFileSync(goExecutable(), ["build", ...coverage, "-o", join(out, name), "./cmd/appnode"], {
  cwd: nodeDir,
  env: { ...process.env, CGO_ENABLED: "0" },
  stdio: "inherit",
});
