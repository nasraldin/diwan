// Resolve Go once on the host. Package builds change cwd to node/, so relative
// search entries and workspace executables must never select the build tool.
import { accessSync, constants, realpathSync, statSync } from "node:fs";
import { delimiter, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export function goExecutable() {
  const root = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
  const name = process.platform === "win32" ? "go.exe" : "go";
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    try {
      const file = realpathSync(join(dir, name));
      const fromRoot = relative(root, file);
      if (!isAbsolute(fromRoot) && !fromRoot.startsWith(".." + sep)) continue;
      accessSync(file, constants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch (error) {
      if (!["ENOENT", "ENOTDIR", "EACCES"].includes(error.code)) throw error;
    }
  }
  throw new Error("Go must be installed outside the checkout and available on PATH");
}
