package service

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"node/internal/api"
	"node/internal/local"
)

// fakeManager stands in for the system's service manager: start runs the installed program's
// `version` and serves the node's real API on the configured address with that version, unless
// the program says it is broken, which never answers (a build that fails to start).
type fakeManager struct {
	in        *Installation
	mu        sync.Mutex
	installed bool
	srv       *http.Server
}

func (f *fakeManager) install(context.Context, Definition) error { f.installed = true; return nil }
func (f *fakeManager) uninstall(ctx context.Context) error {
	if !f.installed {
		return errNotInstalled
	}
	_ = f.stop(ctx)
	f.installed = false
	return nil
}

func (f *fakeManager) start(ctx context.Context) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	v, err := programVersion(ctx, f.in.Paths.Executable())
	if err != nil || strings.Contains(v, "broken") {
		return nil // started, then exits: it never answers
	}
	cfg, err := ReadConfig(f.in.Paths.ConfigFile())
	if err != nil {
		return err
	}
	endpoint, err := local.Parse(cfg.Local)
	if err != nil {
		return err
	}
	ln, err := local.ListenWithAccess(ctx, endpoint, cfg.AccessSID)
	if err != nil {
		return err
	}
	f.srv = &http.Server{Handler: api.New(api.Options{
		Services: api.Services{System: &api.System{
			Version: v, Migrated: func(context.Context) bool { return true },
		}},
		Guard: api.GuardOptions{Listen: local.Host},
	}), ReadHeaderTimeout: time.Second}
	go func() { _ = f.srv.Serve(ln) }()
	if _, err := EnsureNodeID(cfg.Data); err != nil {
		return err
	}
	return nil
}

func (f *fakeManager) stop(context.Context) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.srv != nil {
		_ = f.srv.Close()
		f.srv = nil
	}
	return nil
}

func (f *fakeManager) state(context.Context) (State, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	switch {
	case !f.installed:
		return StateNotInstalled, nil
	case f.srv != nil:
		return StateRunning, nil
	default:
		return StateStopped, nil
	}
}

// program writes a program that prints version for `version` (a shell script).
func program(t *testing.T, dir, version string) string {
	t.Helper()
	path := filepath.Join(dir, version)
	if err := writeFile(path, []byte("#!/bin/sh\necho "+version+"\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	return path
}

func fixture(t *testing.T) (*Installation, string) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("the fake programs are shell scripts; Windows runs the real service in the e2e VM")
	}
	if _, err := exec.LookPath("sh"); err != nil {
		t.Skip("no sh")
	}
	root := t.TempDir()
	in := &Installation{Paths: Paths{Program: filepath.Join(root, "program"), Data: filepath.Join(root, "data")}, Ready: 10 * time.Second}
	in.manager = &fakeManager{in: in}
	return in, t.TempDir()
}

func TestInstallUpgradeAndReturnToThePreviousProgram(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	h, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")})
	if err != nil || h.Version != "1.0.0" || !h.Answers || h.NodeID == "" {
		t.Fatalf("install: %+v, %v", h, err)
	}
	id := h.NodeID
	if _, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")}); err == nil {
		t.Fatal("a second install was accepted")
	}
	h, err = in.Upgrade(ctx, program(t, progs, "2.0.0"))
	if err != nil || h.Version != "2.0.0" || h.NodeID != id {
		t.Fatalf("upgrade to 2.0.0: %+v, %v (node id %s)", h, err, id)
	}
	// A build that does not start: the error says so and 2.0.0 is back, with the same data.
	_, err = in.Upgrade(ctx, program(t, progs, "3.0.0-broken"))
	if err == nil || !strings.Contains(err.Error(), "returned to the previous program") {
		t.Fatalf("upgrade to a broken build: %v", err)
	}
	h = in.Status(ctx)
	if !h.Answers || h.Version != "2.0.0" || h.NodeID != id {
		t.Fatalf("after the failed upgrade: %+v", h)
	}
}

func TestUninstallKeepsTheDataUnlessPurged(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	h, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")})
	if err != nil {
		t.Fatal(err)
	}
	if err := in.Uninstall(ctx, false); err != nil {
		t.Fatal(err)
	}
	if exists(in.Paths.Program) {
		t.Fatal("the program is still installed")
	}
	if id, err := ReadNodeID(in.Paths.Data); err != nil || id != h.NodeID {
		t.Fatalf("data after uninstall: %q, %v; want %q", id, err, h.NodeID)
	}
	// Installing again finds the same data, and the same address.
	h2, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")})
	if err != nil || h2.NodeID != h.NodeID {
		t.Fatalf("reinstall: %+v, %v", h2, err)
	}
	if err := in.Uninstall(ctx, true); err != nil {
		t.Fatal(err)
	}
	if exists(in.Paths.Data) {
		t.Fatal("purge left the data")
	}
}

func TestInstallPreservesAnUnreadablePreviousConfiguration(t *testing.T) {
	in, progs := fixture(t)
	if err := os.MkdirAll(in.Paths.Program, 0o750); err != nil {
		t.Fatal(err)
	}
	const invalid = `{"desktopVersion":1,"listen":`
	config := in.Paths.ConfigFile()
	if err := writeFile(config, []byte(invalid), 0o600); err != nil {
		t.Fatal(err)
	}

	if _, err := in.Install(t.Context(), InstallOptions{Program: program(t, progs, "1.0.0")}); err == nil {
		t.Fatal("install replaced an unreadable previous configuration")
	}
	if exists(in.Paths.Executable()) {
		t.Fatal("install copied a program before validating the previous configuration")
	}
	root, err := os.OpenRoot(in.Paths.Program)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	contents, err := root.ReadFile(filepath.Base(config))
	if err != nil || string(contents) != invalid {
		t.Fatalf("previous configuration changed: %v", err)
	}
	if state, err := in.manager.state(t.Context()); err != nil || state != StateNotInstalled {
		t.Fatalf("service was registered after failed validation: %v, %v", state, err)
	}
}

func TestInstallKeepsValidExistingClientAddressesAndPasskeySettings(t *testing.T) {
	in, progs := fixture(t)
	if err := os.MkdirAll(in.Paths.Program, 0o750); err != nil {
		t.Fatal(err)
	}
	previous := Config{
		DesktopVersion: DesktopVersion,
		Data:           in.Paths.Data,
		Local:          local.Default(filepath.Join(in.Paths.Data, "previous")).String(),
		Listen:         "127.0.0.1:46001",
		RPID:           "diwan.localhost",
		Origins:        []string{"https://diwan.localhost"},
	}
	config := in.Paths.ConfigFile()
	if err := writeConfig(config, previous); err != nil {
		t.Fatal(err)
	}
	ctx := t.Context()
	if _, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = in.manager.stop(context.Background()) })
	installed, err := ReadConfig(config)
	if err != nil {
		t.Fatal(err)
	}
	if installed.Local != previous.Local || installed.Listen != previous.Listen ||
		installed.RPID != previous.RPID || !slices.Equal(installed.Origins, previous.Origins) {
		t.Fatal("install changed a client address or relying-party setting")
	}
}

func TestTheAPIListensOnLoopbackOnly(t *testing.T) {
	dir := t.TempDir()
	for _, listen := range []string{"0.0.0.0:4000", "[::]:4000", "192.168.1.2:4000", "localhost:4000", ":4000"} {
		path := filepath.Join(dir, "node.json")
		if err := writeConfig(path, Config{DesktopVersion: DesktopVersion, Data: dir, Local: local.Default(dir).String(), Listen: listen}); err != nil {
			t.Fatal(err)
		}
		if _, err := ReadConfig(path); err == nil {
			t.Errorf("listen %q was accepted", listen)
		}
	}
	path := filepath.Join(dir, "node.json")
	if err := writeConfig(path, Config{DesktopVersion: DesktopVersion, Data: dir, Local: local.Default(dir).String(), Listen: "127.0.0.1:4000"}); err != nil {
		t.Fatal(err)
	}
	if _, err := ReadConfig(path); err != nil {
		t.Fatal(err)
	}
	// Local only (no TCP) is the default after DIW-973.
	if err := writeConfig(path, Config{DesktopVersion: DesktopVersion, Data: dir, Local: local.Default(dir).String(), Listen: ""}); err != nil {
		t.Fatal(err)
	}
	cfg, err := ReadConfig(path)
	if err != nil || cfg.Listen != "" {
		t.Fatalf("local-only config: %+v, %v", cfg, err)
	}
	// A retired TCP-only config cannot be adopted implicitly.
	if err := os.WriteFile(path, []byte(`{"desktopVersion":2,"data":"/d","listen":"127.0.0.1:4000"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := ReadConfig(path); err == nil {
		t.Fatal("accepted a service configuration without a local endpoint")
	}
}

func TestHealthDoesNotFallBackToAnUnrelatedLoopbackServer(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("health contacted a TCP listener after the local endpoint failed")
	}))
	t.Cleanup(server.Close)
	dir := t.TempDir()
	endpoint := local.Default(dir)
	if endpoint.Network == "npipe" {
		endpoint.Path += "-missing-" + filepath.Base(dir)
	}
	cfg := Config{DesktopVersion: DesktopVersion, Data: dir, Local: endpoint.String(), Listen: server.Listener.Addr().String()}
	if _, err := health(t.Context(), cfg); err == nil {
		t.Fatal("health succeeded without a local endpoint")
	}
}

func TestStatusUsesTheLocalSocketByDefault(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	h, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")})
	if err != nil {
		t.Fatal(err)
	}
	if h.Local == "" {
		t.Fatal("status did not report the local endpoint")
	}
	e, err := local.Parse(h.Local)
	if err != nil || !e.IsLocal() {
		t.Fatalf("local %q: %+v, %v", h.Local, e, err)
	}
	if h.Listen != "" {
		t.Fatalf("install without --port opened a TCP listen: %q", h.Listen)
	}
}

func TestUpgradeRefusesAProgramThatDoesNotRun(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	if _, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")}); err != nil {
		t.Fatal(err)
	}
	missing := filepath.Join(progs, "nothing")
	if _, err := in.Upgrade(ctx, missing); err == nil {
		t.Fatal("an upgrade to a missing program was accepted")
	}
	if h := in.Status(ctx); h.Version != "1.0.0" || !h.Answers {
		t.Fatalf("after a refused upgrade: %+v", h)
	}
}

func TestUpgradeRestartsTheCurrentServiceWhenItsProgramCannotBeMoved(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	t.Cleanup(func() { _ = in.manager.stop(context.Background()) })
	before, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(in.Paths.Previous(), 0o700); err != nil {
		t.Fatal(err)
	}
	next := program(t, progs, "2.0.0")

	// The caller's deadline expires while the blocked filesystem move is retried.
	upgrade, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	if _, err := in.Upgrade(upgrade, next); err == nil {
		t.Fatal("the upgrade replaced a directory with the saved program")
	}
	if after := in.Status(ctx); !after.Answers || after.Version != before.Version || after.NodeID != before.NodeID {
		t.Fatalf("the failed upgrade did not restore the running service: %+v", after)
	}
	if err := os.Remove(in.Paths.Previous()); err != nil {
		t.Fatal(err)
	}
	if after, err := in.Upgrade(ctx, next); err != nil || after.Version != "2.0.0" || after.NodeID != before.NodeID {
		t.Fatalf("retry after restoring the install directory: %+v, %v", after, err)
	}
}

func TestUpgradeRestoresThePreviousProgramAfterTheCallerTimesOut(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	t.Cleanup(func() { _ = in.manager.stop(context.Background()) })
	before, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")})
	if err != nil {
		t.Fatal(err)
	}
	broken := program(t, progs, "2.0.0-broken")
	upgrade, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	_, err = in.Upgrade(upgrade, broken)
	if err == nil || !strings.Contains(err.Error(), "returned to the previous program") {
		t.Fatalf("the upgrade did not report a successful rollback: %v", err)
	}
	if after := in.Status(ctx); !after.Answers || after.Version != before.Version || after.NodeID != before.NodeID {
		t.Fatalf("the expired upgrade did not restore the running service: %+v", after)
	}
}

// Removal never runs a program found in the data folder: whoever can write the data folder could
// otherwise make a command with more rights (an administrator's, the system's) run theirs. A
// leftover PostgreSQL is stopped only by signalling the process the node recorded.
func TestRemovalRunsNoProgramFromTheDataFolder(t *testing.T) {
	in, progs := fixture(t)
	ctx := t.Context()
	if _, err := in.Install(ctx, InstallOptions{Program: program(t, progs, "1.0.0")}); err != nil {
		t.Fatal(err)
	}
	ran := filepath.Join(t.TempDir(), "ran")
	planted := "#!/bin/sh\necho planted > " + ran + "\n"
	for _, file := range []string{
		filepath.Join(in.Paths.Data, "postgres", "bin-planted", "bin", "pg_ctl"),
		filepath.Join(in.Paths.Data, "postgres", "data", "postmaster.pid"),
	} {
		if err := os.MkdirAll(filepath.Dir(file), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := writeFile(file, []byte(planted), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := in.Uninstall(ctx, true); err != nil {
		t.Fatal(err)
	}
	if exists(ran) {
		t.Fatal("removal ran a program it found in the data folder")
	}
}

// Install refuses a data or program folder that is not the user's own plain folder: a link, or
// one that others may write, could hold a program the service would then run.
func TestInstallRefusesAFolderOthersCouldWrite(t *testing.T) {
	for name, prepare := range map[string]func(t *testing.T, dir string){
		"others may write it": othersMayWrite,
		"it is a link":        linkTo,
	} {
		for _, folder := range []string{"program", "data"} {
			t.Run(name+"/"+folder, func(t *testing.T) { refusesFolder(t, folder, prepare) })
		}
	}
}

func refusesFolder(t *testing.T, folder string, prepare func(t *testing.T, dir string)) {
	in, progs := fixture(t)
	dir := in.Paths.Data
	if folder == "program" {
		dir = in.Paths.Program
	}
	prepare(t, dir)
	if _, err := in.Install(t.Context(), InstallOptions{Program: program(t, progs, "1.0.0")}); err == nil {
		t.Fatalf("installed into an unsafe %s folder", folder)
	}
}

func othersMayWrite(t *testing.T, dir string) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(filepath.Dir(dir))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if err := root.Chmod(filepath.Base(dir), os.ModeDir|0o777); err != nil {
		t.Fatal(err)
	}
}

func linkTo(t *testing.T, dir string) {
	if err := os.Symlink(t.TempDir(), dir); err != nil {
		t.Fatal(err)
	}
}

// The offline bundle is copied into the data folder's cache through the data folder itself: a
// link someone put at the cache cannot take the copy (made with the installer's rights)
// anywhere else.
func TestTheBundleIsNotCopiedThroughALinkAtTheCache(t *testing.T) {
	in, progs := fixture(t)
	if err := os.MkdirAll(in.Paths.Data, 0o700); err != nil {
		t.Fatal(err)
	}
	elsewhere := t.TempDir()
	if err := os.Symlink(elsewhere, filepath.Join(in.Paths.Data, "cache")); err != nil {
		t.Fatal(err)
	}
	bundle := t.TempDir()
	if err := writeFile(filepath.Join(bundle, "postgres.txz"), []byte("archive"), 0o600); err != nil {
		t.Fatal(err)
	}
	_, err := in.Install(t.Context(), InstallOptions{Program: program(t, progs, "1.0.0"), Bundle: bundle})
	if err == nil {
		t.Fatal("installed with a link at the cache")
	}
	if exists(filepath.Join(elsewhere, "postgres.txz")) {
		t.Fatal("the bundle was copied through the link")
	}
}
