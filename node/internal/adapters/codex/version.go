package codex

import (
	"fmt"
	"regexp"
)

// SupportedVersion is the one Codex CLI version this adapter is built and tested against: its
// JSONL events, flags and limit messages, from the real transcripts in fixtures/0.167.0. Agent
// CLIs change quickly, so another version is refused until the adapter is upgraded and its
// contract tests pass again (docs/13 §6, docs/14 §2 “Supply chain of adapters/CLIs”).
const SupportedVersion = "0.167.0"

// installCommand installs the supported version.
const installCommand = "npm install -g @openai/codex@" + SupportedVersion

// versionLine is `codex --version`'s output: `codex-cli 0.167.0`.
var versionLine = regexp.MustCompile(`(?m)^codex-cli\s+(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*$`)

// ParseVersion is the version in `codex --version` output, and false when it is not there.
func ParseVersion(output string) (string, bool) {
	match := versionLine.FindStringSubmatch(output)
	if match == nil {
		return "", false
	}
	return match[1], true
}

// VersionError means the Codex CLI on this machine is not the version the adapter supports. Its
// message says what was found and how to install the supported version.
type VersionError struct {
	// Found is what `codex --version` reported, or empty when it printed no version at all.
	Found string
}

func (e *VersionError) Error() string {
	if e.Found == "" {
		return fmt.Sprintf("Moca Studio couldn’t read the Codex CLI version on this machine. Moca Studio supports Codex CLI %s: install it with `%s`, then retry the run.", SupportedVersion, installCommand)
	}
	return fmt.Sprintf("This machine has Codex CLI %s, and Moca Studio supports %s. Install it with `%s`, then retry the run.", e.Found, SupportedVersion, installCommand)
}

// CheckVersion is nil when output names the supported version, and a *VersionError otherwise.
func CheckVersion(output string) error {
	if found, ok := ParseVersion(output); !ok || found != SupportedVersion {
		return &VersionError{Found: found}
	}
	return nil
}

// NotInstalledError means the Codex CLI is not on this machine's PATH, as the agent's
// environment sees it.
type NotInstalledError struct{}

func (NotInstalledError) Error() string {
	return fmt.Sprintf("Moca Studio can’t find the Codex CLI on this machine. Install Codex CLI %s with `%s`, then retry the run.", SupportedVersion, installCommand)
}
