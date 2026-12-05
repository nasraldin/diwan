// The absolute path of the first `git` on PATH, so the checks run the developer's or CI's Git by
// path (CI's is in /usr/local/bin; /usr/bin/git can be an older one, or a shim on macOS that opens
// the developer-tools installer). Relative PATH entries are skipped: they depend on the working
// directory.
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";

export function findGit(searchPath, platform) {
  for (const dir of searchPath.split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const candidate = join(dir, platform === "win32" ? "git.exe" : "git");
    try {
      accessSync(candidate, constants.X_OK);
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // Not here; try the next folder.
    }
  }
  throw new Error("no git on PATH: the governance checks need Git installed");
}

export const GIT = findGit(process.env.PATH ?? "", process.platform);
