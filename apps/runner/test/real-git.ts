import { accessSync, constants, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";

/**
 * The absolute path of the first `git` on PATH, found once when a test file loads, before any
 * test puts a fake one first. Tests run this Git by path, so they use the same Git as the runner
 * (CI's is in /usr/local/bin; /usr/bin/git can be an older one, or a shim on macOS). Relative PATH
 * entries are skipped: they depend on the working directory.
 */
export const REAL_GIT: string = findGit();

function findGit(): string {
  for (const dir of (process.env["PATH"] ?? "").split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const candidate = join(dir, "git");
    try {
      accessSync(candidate, constants.X_OK);
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // Not here; try the next folder.
    }
  }
  throw new Error("no git on PATH: the runner tests need Git installed");
}
