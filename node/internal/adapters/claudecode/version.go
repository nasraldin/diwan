package claudecode

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// The Claude Code versions this adapter is tested against (docs/15 risk table: “pinned
// versions”). Claude Code ships patch releases almost daily within a minor line, and the
// stream-json protocol is stable within it, so the pin is a range inside one minor line, starting
// at the version the fixtures were captured with. Widening it means capturing new fixtures and
// passing the contract suite with them first (docs/13 §6).
const (
	// SupportedMin is the oldest supported version: the fixtures in fixtures/2.1.319 were
	// captured with it.
	SupportedMin = "2.1.319"
	// SupportedBelow is the first version that is not supported (the next minor line).
	SupportedBelow = "2.2.0"
)

// VersionError means the installed Claude Code is outside the supported range, or says no
// version.
type VersionError struct {
	// Found is the version the CLI reported, or empty when it printed none.
	Found string
}

func (e *VersionError) Error() string {
	if e.Found == "" {
		return fmt.Sprintf("Claude Code didn’t report its version, so Moca Studio can’t tell whether it supports it. Reinstall Claude Code (version %s or later, before %s) and run the task again.", SupportedMin, SupportedBelow)
	}
	return fmt.Sprintf("Claude Code %s isn’t supported by this runner, which works with versions from %s up to, but not including, %s. Install a supported version (`claude install %s`) or update the Moca Studio runner, then run the task again.", e.Found, SupportedMin, SupportedBelow, SupportedMin)
}

// versionAt is an x.y.z version at the start of a text.
var versionAt = regexp.MustCompile(`^(\d{1,9})\.(\d{1,9})\.(\d{1,9})`)

// ParseVersion is the x.y.z version in `claude --version` output (`2.1.319 (Claude Code)`), and
// false when there is none. A version does not start in the middle of a number.
func ParseVersion(output string) (string, bool) {
	for i := range len(output) {
		if output[i] < '0' || output[i] > '9' || (i > 0 && output[i-1] >= '0' && output[i-1] <= '9') {
			continue
		}
		if m := versionAt.FindStringSubmatch(output[i:]); m != nil {
			return m[1] + "." + m[2] + "." + m[3], true
		}
	}
	return "", false
}

// compareVersions is negative, zero or positive as a is before, equal to or after b.
func compareVersions(a, b string) int {
	left, right := strings.Split(a, "."), strings.Split(b, ".")
	for i := range 3 {
		if difference := part(left, i) - part(right, i); difference != 0 {
			return difference
		}
	}
	return 0
}

func part(parts []string, index int) int {
	if index >= len(parts) {
		return 0
	}
	n, _ := strconv.Atoi(parts[index])
	return n
}

// IsSupported is whether version (x.y.z) is inside the supported range.
func IsSupported(version string) bool {
	return compareVersions(version, SupportedMin) >= 0 && compareVersions(version, SupportedBelow) < 0
}
