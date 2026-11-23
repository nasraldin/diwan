package claudecode

import (
	"errors"
	"strings"
	"testing"
)

func TestVersionIsReadFromClaudeVersion(t *testing.T) {
	for output, want := range map[string]string{
		"2.1.319 (Claude Code)\n":      "2.1.319",
		"claude 10.20.30\n":            "10.20.30",
		"12345678901.2.3 then 4.5.6":   "4.5.6",
		"2.1.3194567890 (Claude Code)": "2.1.319456789",
	} {
		if got, ok := ParseVersion(output); !ok || got != want {
			t.Errorf("ParseVersion(%q) = %q, %v; want %q", output, got, ok, want)
		}
	}
	for _, output := range []string{"Claude Code", "", "2.1", "v2.x.3"} {
		if got, ok := ParseVersion(output); ok {
			t.Errorf("ParseVersion(%q) = %q; want no version", output, got)
		}
	}
}

func TestOnlyThePinnedRangeIsSupported(t *testing.T) {
	if SupportedMin != "2.1.319" || SupportedBelow != "2.2.0" {
		t.Fatalf("the pinned range is %s .. < %s", SupportedMin, SupportedBelow)
	}
	for version, want := range map[string]bool{
		"2.1.319": true,
		"2.1.400": true,
		"2.1.318": false,
		"2.2.0":   false,
		"3.0.0":   false,
		"2.0.999": false,
	} {
		if got := IsSupported(version); got != want {
			t.Errorf("IsSupported(%s) = %v, want %v", version, got, want)
		}
	}
}

func TestAnUnsupportedVersionIsExplainedWithWhatToDo(t *testing.T) {
	var err error = &VersionError{Found: "2.0.5"}
	var versionError *VersionError
	if !errors.As(err, &versionError) || versionError.Found != "2.0.5" {
		t.Fatalf("not a VersionError for 2.0.5: %v", err)
	}
	for _, want := range []string{"Claude Code 2.0.5 isn’t supported", "claude install 2.1.319"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("%q is not in %q", want, err.Error())
		}
	}
	if message := (&VersionError{}).Error(); !strings.Contains(message, "didn’t report its version") {
		t.Errorf("no version: %q", message)
	}
}
