import type { ProcessIdentity } from "../src/control-plane/processes.js";

export interface ProcessLine {
  pid: number;
  command: string;
}

/** `path` is `root` or inside it (a path boundary, not a text prefix: `<root>-x` is outside). */
export const isUnder = (path: string, root: string): boolean =>
  path === root || path.startsWith(`${root}/`);

/**
 * What global teardown may stop: processes running one of `programs` (the ones the tests and
 * the code under test start) with an argument that is a path under `root`. An observer that
 * merely mentions the root (`tail -f <root>/…`), or a process for a folder next to it
 * (`<root>-outside/…`), is never selected. Returns identities, so each signal is re-checked.
 * Paths under the test root contain no spaces (it is made by mkdtemp in the temp folder).
 */
export function selectLeftovers(
  lines: readonly ProcessLine[],
  root: string,
  programs: readonly string[],
): ProcessIdentity[] {
  const selected: ProcessIdentity[] = [];
  for (const line of lines) {
    const words = line.command.split(" ");
    const program = words[0] ?? "";
    if (!programs.includes(program)) continue;
    const marker = words.slice(1).find((word) => isUnder(word.replace(/^--[a-z-]+=/, ""), root));
    if (marker === undefined) continue;
    selected.push({ pid: line.pid, program, marker, startedAt: null });
  }
  return selected;
}
