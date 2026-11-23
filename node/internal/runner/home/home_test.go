package home

import (
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"

	"node/internal/runner/keystore"
)

func TestCreatesTheFolderLayoutPrivateToTheUser(t *testing.T) { // home.test.ts
	root := filepath.Join(t.TempDir(), "Home")
	f, err := Open(root)
	if err != nil {
		t.Fatal(err)
	}
	entries, _ := os.ReadDir(f.Internal())
	var names []string
	for _, e := range entries {
		names = append(names, e.Name())
	}
	slices.Sort(names)
	if !slices.Equal(names, []string{"cache", "logs", "outbox", "worktrees"}) {
		t.Fatalf("layout %v", names)
	}
	if info, _ := os.Stat(f.Internal()); runtime.GOOS != "windows" && info.Mode().Perm() != 0o700 {
		t.Fatalf("the internal folder is %v", info.Mode().Perm())
	}
	// Opening again reuses it.
	if _, err := Open(root); err != nil {
		t.Fatal(err)
	}
}

func TestRefusesAPathThatIsAFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "Home")
	if err := os.WriteFile(path, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(path); err == nil || !strings.Contains(err.Error(), "not a folder") {
		t.Fatalf("got %v", err)
	}
}

func TestResolveExpandsTheUsersHomeFolder(t *testing.T) {
	user, err := os.UserHomeDir()
	if err != nil {
		t.Skip("no home folder")
	}
	got, err := Resolve("~/Work")
	if err != nil || got != filepath.Join(user, "Work") {
		t.Fatalf("got %q, %v", got, err)
	}
	if got, _ := Resolve("relative"); !filepath.IsAbs(got) {
		t.Fatalf("%q is not absolute", got)
	}
}

func machine() Machine {
	return Machine{
		Version:    1,
		RunnerID:   "6b7a5a0e-6a43-4f3b-9d0b-6f1b8a3f7c11",
		Name:       "MacBook",
		ServerURL:  "http://127.0.0.1:4310",
		KeyStore:   keystore.Keychain,
		KeyID:      "key-abc",
		EnrolledAt: time.Now().UTC().Format(time.RFC3339),
	}
}

func TestKeepsMachineJSONWithoutSecretsWrittenAtomically(t *testing.T) {
	f, err := Open(filepath.Join(t.TempDir(), "Home"))
	if err != nil {
		t.Fatal(err)
	}
	if got, err := f.ReadMachine(); got != nil || err != nil {
		t.Fatalf("a machine that is not enrolled reads %v, %v", got, err)
	}
	want := machine()
	if err := f.WriteMachine(want); err != nil {
		t.Fatal(err)
	}
	got, err := f.ReadMachine()
	if err != nil || got == nil || *got != want {
		t.Fatalf("got %+v, %v", got, err)
	}
	// The same field names as the TypeScript runner's machine.json.
	text, _ := os.ReadFile(f.MachineFile())
	for _, key := range []string{`"runnerId"`, `"serverUrl"`, `"keyStore"`, `"keyId"`, `"enrolledAt"`} {
		if !strings.Contains(string(text), key) {
			t.Errorf("machine.json lacks %s: %s", key, text)
		}
	}
	entries, _ := os.ReadDir(f.Internal())
	for _, e := range entries {
		if strings.HasSuffix(e.Name(), ".tmp") {
			t.Fatalf("a temporary file is left: %s", e.Name())
		}
	}
}

func TestMachineJSONIsValidatedOnTheWayInAndOut(t *testing.T) {
	f, _ := Open(filepath.Join(t.TempDir(), "Home"))
	for name, change := range map[string]func(*Machine){
		"version":    func(m *Machine) { m.Version = 2 },
		"runnerId":   func(m *Machine) { m.RunnerID = "nope" },
		"name":       func(m *Machine) { m.Name = "" },
		"serverUrl":  func(m *Machine) { m.ServerURL = "ftp://x" },
		"keyStore":   func(m *Machine) { m.KeyStore = "cloud" },
		"keyId":      func(m *Machine) { m.KeyID = "" },
		"enrolledAt": func(m *Machine) { m.EnrolledAt = "yesterday" },
	} {
		m := machine()
		change(&m)
		if err := f.WriteMachine(m); err == nil || !strings.Contains(err.Error(), name) {
			t.Errorf("%s: got %v", name, err)
		}
	}
	if err := os.WriteFile(f.MachineFile(), []byte(`{"version":1`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := f.ReadMachine(); err == nil {
		t.Fatal("a damaged machine.json is read")
	}
}
