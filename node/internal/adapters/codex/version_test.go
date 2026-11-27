package codex_test

import (
	"errors"
	"testing"

	"node/internal/adapters/codex"
)

func TestCodexCLIVersionPinReadsCodexVersionFromTheRealOutputOf0167(t *testing.T) {
	for output, want := range map[string]string{
		"codex-cli 0.167.0\n":         "0.167.0",
		"codex-cli 0.168.0-alpha.2\n": "0.168.0-alpha.2",
	} {
		if got, ok := codex.ParseVersion(output); !ok || got != want {
			t.Errorf("ParseVersion(%q) = %q, %v; want %q", output, got, ok, want)
		}
	}
	if got, ok := codex.ParseVersion("something else\n"); ok {
		t.Errorf("ParseVersion read %q from output that has none", got)
	}
}

func TestCodexCLIVersionPinAcceptsOnlyThePinnedVersionWithATypedErrorThatSaysHowToFixIt(t *testing.T) {
	if codex.SupportedVersion != "0.167.0" {
		t.Fatalf("the pinned version is %s", codex.SupportedVersion)
	}
	if err := codex.CheckVersion("codex-cli " + codex.SupportedVersion + "\n"); err != nil {
		t.Fatal(err)
	}
	err := codex.CheckVersion("codex-cli 0.160.0\n")
	var versionError *codex.VersionError
	if !errors.As(err, &versionError) || versionError.Found != "0.160.0" {
		t.Fatalf("got %v", err)
	}
	check(t, err.Error(), "This machine has Codex CLI 0.160.0, and Moca Studio supports 0.167.0. Install it with `npm install -g @openai/codex@0.167.0`, then retry the run.")
	check(t, codex.CheckVersion("").Error(), "Moca Studio couldn’t read the Codex CLI version on this machine. Moca Studio supports Codex CLI 0.167.0: install it with `npm install -g @openai/codex@0.167.0`, then retry the run.")
}

func TestCodexCLIVersionPinReadsOnlyAWholeLineThatNamesTheCLI(t *testing.T) {
	for _, output := range []string{"my-codex-cli 0.167.0\n", "codex-cli 0.167\n", "codex-cli 0.167.0 (extra)\n", ""} {
		if got, ok := codex.ParseVersion(output); ok {
			t.Errorf("ParseVersion(%q) = %q; want no version", output, got)
		}
	}
	if got, ok := codex.ParseVersion("warning: something\ncodex-cli 0.167.0\n"); !ok || got != "0.167.0" {
		t.Errorf("a version on a later line: %q, %v", got, ok)
	}
}
