/**
 * The Claude Code versions this adapter is tested against (docs/15 risk table: “pinned
 * versions”). Claude Code ships patch releases almost daily within a minor line, and the
 * stream-json protocol is stable within it, so the pin is a range inside one minor line, starting
 * at the version the fixtures were captured with. Widening it means capturing new fixtures and
 * passing the contract suite with them first (docs/13 §6).
 */
export const SUPPORTED_CLAUDE_CODE = {
  /** Oldest supported version: the fixtures in `fixtures/2.1.319` were captured with it. */
  min: "2.1.319",
  /** First version that is not supported (the next minor line). */
  below: "2.2.0",
} as const;

/** The installed Claude Code is outside {@link SUPPORTED_CLAUDE_CODE}, or says no version. */
export class ClaudeCodeVersionError extends Error {
  /** The version the CLI reported, or null when it printed none. */
  readonly found: string | null;
  constructor(found: string | null) {
    super(
      found === null
        ? `Claude Code didn’t report its version, so Moca Studio can’t tell whether it supports it. Reinstall Claude Code (version ${SUPPORTED_CLAUDE_CODE.min} or later, before ${SUPPORTED_CLAUDE_CODE.below}) and run the task again.`
        : `Claude Code ${found} isn’t supported by this runner, which works with versions from ${SUPPORTED_CLAUDE_CODE.min} up to, but not including, ${SUPPORTED_CLAUDE_CODE.below}. Install a supported version (\`claude install ${SUPPORTED_CLAUDE_CODE.min}\`) or update the Moca Studio runner, then run the task again.`,
    );
    this.name = "ClaudeCodeVersionError";
    this.found = found;
  }
}

const VERSION = /(?<!\d)(\d{1,9})\.(\d{1,9})\.(\d{1,9})/;

/** The x.y.z version in `claude --version` output (`2.1.319 (Claude Code)`), or null. */
export function parseClaudeCodeVersion(output: string): string | null {
  const match = VERSION.exec(output);
  return match === null ? null : `${match[1] ?? ""}.${match[2] ?? ""}.${match[3] ?? ""}`;
}

function compare(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Whether `version` (x.y.z) is inside {@link SUPPORTED_CLAUDE_CODE}. */
export function isSupportedClaudeCode(version: string): boolean {
  return (
    compare(version, SUPPORTED_CLAUDE_CODE.min) >= 0 &&
    compare(version, SUPPORTED_CLAUDE_CODE.below) < 0
  );
}
