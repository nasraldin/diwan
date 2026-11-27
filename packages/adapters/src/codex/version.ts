/**
 * The one Codex CLI version this adapter is built and tested against (its JSONL events, flags
 * and limit messages, from the real transcripts in `fixtures/`). Agent CLIs change quickly, so
 * another version is refused until the adapter is upgraded and its contract tests pass again
 * (docs/13 §6, docs/14 §2 “Supply chain of adapters/CLIs”).
 */
export const SUPPORTED_CODEX_VERSION = "0.167.0";

/** `codex --version` prints `codex-cli 0.167.0`. */
const VERSION_LINE = /^codex-cli\s+(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*$/m;

/** The version in `codex --version` output, or null when it is not there. */
export function parseCodexVersion(output: string): string | null {
  return VERSION_LINE.exec(output)?.[1] ?? null;
}

/**
 * The Codex CLI on this machine is not the version the adapter supports. The message says what
 * was found and how to install the supported version.
 */
export class UnsupportedCodexVersionError extends Error {
  /** What `codex --version` reported; null when it printed no version at all. */
  readonly found: string | null;
  readonly supported = SUPPORTED_CODEX_VERSION;

  constructor(found: string | null) {
    super(
      found === null
        ? `Moca Studio couldn't read the Codex CLI version on this machine. Moca Studio supports Codex CLI ${SUPPORTED_CODEX_VERSION}: install it with \`npm install -g @openai/codex@${SUPPORTED_CODEX_VERSION}\`, then retry the run.`
        : `This machine has Codex CLI ${found}, and Moca Studio supports ${SUPPORTED_CODEX_VERSION}. Install it with \`npm install -g @openai/codex@${SUPPORTED_CODEX_VERSION}\`, then retry the run.`,
    );
    this.name = "UnsupportedCodexVersionError";
    this.found = found;
  }
}

/** Throws {@link UnsupportedCodexVersionError} unless `output` names the supported version. */
export function assertSupportedCodexVersion(output: string): void {
  const found = parseCodexVersion(output);
  if (found !== SUPPORTED_CODEX_VERSION) throw new UnsupportedCodexVersionError(found);
}
