// Builds the node for this machine into apps/desktop/dist/appnode (appnode.exe on Windows).
// The packaged app builds one binary per architecture in electron-builder.config.mjs.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(desktop, "dist");
mkdirSync(out, { recursive: true });
const name = process.platform === "win32" ? "appnode.exe" : "appnode";
const nodeDir = join(desktop, "..", "..", "node");
execFileSync("go", ["run", "./_tools/preparetemporal"], { cwd: nodeDir, stdio: "inherit" });
execFileSync("go", ["build", "-o", join(out, name), "./cmd/appnode"], {
  cwd: nodeDir,
  env: { ...process.env, CGO_ENABLED: "0" },
  stdio: "inherit",
});
