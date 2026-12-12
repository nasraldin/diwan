package supervisor

import (
	"encoding/json"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// The cases of state.test.ts, status.test.ts and rotating-log.test.ts, carried by name.

// ControlPlaneState
func TestKeepsAChosenPortAcrossLoads(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	first, err := LoadFolderState(path).Port(t.Context(), "postgres", 0)
	if err != nil {
		t.Fatal(err)
	}
	again, err := LoadFolderState(path).Port(t.Context(), "postgres", 0)
	if err != nil || again != first {
		t.Fatalf("port %d then %d (%v)", first, again, err)
	}
}

func TestPortReplacementWaitsForTheNewPortToBeSaved(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "state.json")
	state := LoadFolderState(path)
	previous, err := state.Port(t.Context(), "postgres", 0)
	if err != nil {
		t.Fatal(err)
	}
	// Make an atomic replacement fail on every platform, even for an elevated runner.
	saved := filepath.Join(dir, "previous.json")
	if err := os.Rename(path, saved); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(path, 0o700); err != nil {
		t.Fatal(err)
	}
	if _, err := state.ReplacePort(t.Context(), "postgres"); err == nil {
		t.Fatal("replacing a directory with the port state succeeded")
	}
	if actual := state.Recorded("postgres"); actual != previous {
		t.Errorf("the in-memory port changed after the save failed: %d, want %d", actual, previous)
	}
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(saved, path); err != nil {
		t.Fatal(err)
	}
	port, err := state.ReplacePort(t.Context(), "postgres")
	if err != nil {
		t.Fatal(err)
	}
	if actual := LoadFolderState(path).Recorded("postgres"); actual != port || port == previous {
		t.Fatalf("replacement %d was not persisted after repair: %d (previous %d)", port, actual, previous)
	}
}

func TestUsesThePreferredPortWhenFreeAndAnotherWhenItIsTaken(t *testing.T) {
	ctx := t.Context()
	preferred, err := freePort(ctx)
	if err != nil {
		t.Fatal(err)
	}
	s := LoadFolderState(filepath.Join(t.TempDir(), "state.json"))
	if got, _ := s.Port(ctx, "server", preferred); got != preferred {
		t.Fatalf("got %d, preferred %d free", got, preferred)
	}
	var lc net.ListenConfig
	busy, err := lc.Listen(ctx, "tcp", fmt.Sprintf("127.0.0.1:%d", preferred))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = busy.Close() }()
	other := LoadFolderState(filepath.Join(t.TempDir(), "state.json"))
	if got, _ := other.Port(ctx, "server", preferred); got == preferred || got == 0 {
		t.Fatalf("got %d while %d is taken", got, preferred)
	}
}

func TestNeverGivesTwoNamesTheSamePort(t *testing.T) {
	s := LoadFolderState(filepath.Join(t.TempDir(), "state.json"))
	seen := map[int]string{}
	for _, name := range []string{"postgres", "graph", "server", "metrics"} {
		p, err := s.Port(t.Context(), name, 0)
		if err != nil {
			t.Fatal(err)
		}
		if other, ok := seen[p]; ok {
			t.Fatalf("%s and %s share %d", name, other, p)
		}
		seen[p] = name
	}
}

func TestStartsEmptyFromADamagedFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	if err := os.WriteFile(path, []byte("{not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	if s := LoadFolderState(path); len(s.Ports) != 0 {
		t.Fatalf("ports %v", s.Ports)
	}
}

// control-plane text (docs/19): the node reports with the desktop's keys, so packages/i18n
// already has the text and does not change.
func i18nKeys(t *testing.T, locale string) []string {
	t.Helper()
	raw, err := readFileIn(filepath.Join("..", "..", "..", "packages", "i18n", "src", "locales"), locale+".json")
	if err != nil {
		t.Fatal(err)
	}
	var tree map[string]any
	if err := json.Unmarshal(raw, &tree); err != nil {
		t.Fatal(err)
	}
	var keys []string
	var walk func(prefix string, v any)
	walk = func(prefix string, v any) {
		if m, ok := v.(map[string]any); ok {
			for k, child := range m {
				walk(strings.TrimPrefix(prefix+"."+k, "."), child)
			}
			return
		}
		keys = append(keys, prefix)
	}
	walk("", tree)
	return keys
}

func expectedKeys() []string {
	var keys []string
	for _, p := range []Phase{PhaseStopped, PhaseStarting, PhaseReady, PhaseDegraded, PhaseFailed, PhaseStopping} {
		keys = append(keys, "controlPlane.phase."+string(p))
	}
	for _, c := range Codes {
		keys = append(keys, "controlPlane.error."+string(c))
		if keyringCodes[c] {
			keys = append(keys, "controlPlane.error."+string(c)+".linux")
		}
	}
	return keys
}

func TestEveryKeyHasTextInEnglishAndArabic(t *testing.T) {
	for _, locale := range []string{"en", "ar"} {
		have := i18nKeys(t, locale)
		for _, k := range expectedKeys() {
			if !slices.Contains(have, k) {
				t.Errorf("%s has no text in %s", k, locale)
			}
		}
	}
}

func TestHasNoControlPlaneErrorKeyLeftOverFromARemovedCode(t *testing.T) {
	want := expectedKeys()
	for _, k := range i18nKeys(t, "en") {
		if strings.HasPrefix(k, "controlPlane.error.") && !slices.Contains(want, k) {
			t.Errorf("%s has no code", k)
		}
	}
}

func TestEveryErrorPointsAtItsKey(t *testing.T) {
	for _, c := range Codes {
		if e := NewError(c, "", "darwin"); e.MessageKey != "controlPlane.error."+string(c) || e.Code != c {
			t.Errorf("%s → %+v", c, e)
		}
	}
}

func TestTellsALinuxOwnerAboutTheirKeyringNotTheMacOSKeychain(t *testing.T) {
	if got := NewError(CodeKeyStoreUnavailable, "", "linux").MessageKey; got != "controlPlane.error.secret_key_unavailable.linux" {
		t.Fatal(got)
	}
	if got := NewError(CodeStartFailed, "", "linux").MessageKey; got != "controlPlane.error.start_failed" {
		t.Fatal(got)
	}
}

// RotatingLog
func TestRotatesAtTheSizeLimitAndKeepsOnlyTheNewestFiles(t *testing.T) {
	dir := t.TempDir()
	l, err := OpenRotatingLog(dir, "node.log", 10, 2)
	if err != nil {
		t.Fatal(err)
	}
	for _, line := range []string{"aaaaaaaa\n", "bbbbbbbb\n", "cccccccc\n", "dddddddd\n"} {
		_, _ = l.Write([]byte(line))
	}
	_ = l.Close()
	read := func(name string) string {
		b, _ := readFileIn(dir, name)
		return string(b)
	}
	if read("node.log") != "dddddddd\n" || read("node.log.1") != "cccccccc\n" || read("node.log.2") != "bbbbbbbb\n" {
		t.Fatalf("%q %q %q", read("node.log"), read("node.log.1"), read("node.log.2"))
	}
	if _, err := os.Stat(filepath.Join(dir, "node.log.3")); err == nil {
		t.Fatal("kept more than two rotated files")
	}
}

func TestAppendsToAnExistingFileAndCountsItsSize(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "node.log"), []byte("123456789\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	l, err := OpenRotatingLog(dir, "node.log", 15, 1)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = l.Write([]byte("abcdef\n")) // 10 + 7 > 15: rotates
	_ = l.Close()
	if b, _ := readFileIn(dir, "node.log.1"); string(b) != "123456789\n" {
		t.Fatalf("rotated %q", b)
	}
}

func TestIgnoresWritesAfterClose(t *testing.T) {
	dir := t.TempDir()
	l, err := OpenRotatingLog(dir, "node.log", 0, 0)
	if err != nil {
		t.Fatal(err)
	}
	_ = l.Close()
	if _, err := l.Write([]byte("late\n")); err != nil {
		t.Fatal(err)
	}
	if b, _ := readFileIn(dir, "node.log"); len(b) != 0 {
		t.Fatalf("wrote %q after close", b)
	}
	_ = l.Close() // idempotent
}

// RotatingLog when writing fails
func TestDropsTheLineInsteadOfFailingAFullDiskMustNotCrashTheNode(t *testing.T) {
	dir := t.TempDir()
	l, err := OpenRotatingLog(dir, "node.log", 5, 1)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = l.Write([]byte("first\n"))
	// The rotation cannot happen: the folder is gone.
	if err := os.RemoveAll(dir); err != nil {
		t.Fatal(err)
	}
	if n, err := l.Write([]byte("second\n")); err != nil || n != 7 {
		t.Fatalf("write on a failing disk: %d %v", n, err)
	}
	_ = l.Close()
}

// RotatingLog after a failed rotation (R3 regression)
func TestClosesWithoutFailingAfterAFailedRotation(t *testing.T) {
	dir := t.TempDir()
	l, err := OpenRotatingLog(dir, "node.log", 5, 1)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = l.Write([]byte("first\n"))
	_ = os.RemoveAll(dir)
	_, _ = l.Write([]byte("second\n"))
	if err := l.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestNeverClosesAFileTheProcessHasReusedForAnotherFile(t *testing.T) {
	dir := t.TempDir()
	l, err := OpenRotatingLog(dir, "node.log", 5, 1)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = l.Write([]byte("first\n"))
	_ = os.RemoveAll(dir) // the rotation fails; the log forgets its file
	_, _ = l.Write([]byte("second\n"))
	other, err := os.CreateTemp(t.TempDir(), "other")
	if err != nil {
		t.Fatal(err)
	}
	_ = l.Close()
	if _, err := other.WriteString("still open"); err != nil {
		t.Fatalf("the log closed another file: %v", err)
	}
	_ = other.Close()
}
