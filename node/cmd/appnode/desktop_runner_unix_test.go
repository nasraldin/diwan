//go:build !windows

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"testing/iotest"
	"time"

	"node/internal/local"
	"node/internal/runner/home"
	"node/internal/runner/keystore"
	"node/internal/supervisor/service"
)

func TestDesktopRunnerRegistrationIsExclusiveAndRepeatable(t *testing.T) {
	paths := service.Paths{Data: t.TempDir()}
	homes := []string{t.TempDir(), t.TempDir()}
	if err := checkRunnerRegistration(t.Context(), paths, homes[0]); (err == nil) != (os.Geteuid() != 0) {
		t.Fatal("unexpected preflight for an unregistered home")
	}
	var group sync.WaitGroup
	errs := make([]error, len(homes))
	for i, dir := range homes {
		group.Go(func() { errs[i] = registerDesktopRunner(t.Context(), paths, dir) })
	}
	group.Wait()
	registered, err := readRunnerHome(paths.Data)
	if err != nil {
		t.Fatal(err)
	}
	if (errs[0] == nil) == (errs[1] == nil) {
		t.Fatal("only one runner home may win registration")
	}
	for i, dir := range homes {
		winner := string(registered) == dir
		if (errs[i] == nil) != winner {
			t.Fatal("stored registration does not match the successful caller")
		}
		if err := registerDesktopRunner(t.Context(), paths, dir); (err == nil) != winner {
			t.Fatal("registration retry changed the selected home")
		}
		if err := checkRunnerRegistration(t.Context(), paths, dir); (err == nil) != (winner && os.Geteuid() != 0) {
			t.Fatal("registration preflight disagrees with stored ownership")
		}
	}
	files, err := os.ReadDir(paths.Data)
	if err != nil || len(files) != 1 {
		t.Fatal("registration left a temporary enrollment behind")
	}
}

func installedRunnerFixture(t *testing.T) (*service.Installation, *home.Folder, string) {
	t.Helper()
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	in, err := service.Here()
	if err != nil {
		t.Fatal(err)
	}
	for _, dir := range []string{in.Paths.Program, in.Paths.Data} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	cfg := service.Config{DesktopVersion: service.DesktopVersion, Data: in.Paths.Data, Local: local.Default(in.Paths.Data).String(), Listen: "127.0.0.1:4310"}
	raw, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(in.Paths.ConfigFile(), raw, 0o600); err != nil {
		t.Fatal(err)
	}
	folder, err := home.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	server := "http://" + cfg.Listen
	machine := home.Machine{Version: 1, Name: "Fixture runner", ServerURL: server, RunnerID: "00000000-0000-4000-8000-000000000001", KeyStore: keystore.File, KeyID: "fixture", EnrolledAt: "2026-11-27T00:00:00Z"}
	if err := folder.WriteMachine(machine); err != nil {
		t.Fatal(err)
	}
	return in, folder, server
}

func TestDesktopAttachReusesOnlyTheInstalledNodeAndHome(t *testing.T) {
	in, folder, server := installedRunnerFixture(t)
	attach := func(dir, server string) error {
		return attachRunner(t.Context(), []string{"--home", dir, "--server", server}, iotest.ErrReader(iotest.ErrTimeout))
	}
	if err := attach(folder.Root, "http://127.0.0.1:4311"); err == nil || !strings.Contains(err.Error(), "address changed") {
		t.Fatal("stale node address accepted")
	}
	err := attach(folder.Root, server)
	if os.Geteuid() == 0 {
		if err == nil {
			t.Fatal("privileged runner accepted")
		}
		return
	}
	if err != nil {
		t.Fatal(err)
	}
	if err := attach(folder.Root, server); err != nil {
		t.Fatal(err)
	}
	if err := attach(t.TempDir(), server); err == nil || !strings.Contains(err.Error(), "different home") {
		t.Fatal("registration replaced")
	}
	registered, err := readRunnerHome(in.Paths.Data)
	if err != nil || string(registered) != folder.Root {
		t.Fatal("runner home did not survive reattachment")
	}
}

func TestDesktopRunnerStartRequiresAnEnrollmentAndKeepsTheServicePath(t *testing.T) {
	in, _, _ := installedRunnerFixture(t)
	bin := t.TempDir()
	t.Setenv("PATH", bin)
	home, err := os.UserHomeDir()
	if err != nil {
		t.Fatal(err)
	}
	want := "PATH=" + strings.Join([]string{filepath.Join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", bin}, string(os.PathListSeparator))
	if !slices.Contains(desktopAgentEnvironment(), want) || os.Getenv("PATH") != bin {
		t.Fatal("desktop tool search path was not isolated")
	}
	dir := t.TempDir()
	for _, args := range [][]string{{"--home", dir}, {"--local-node", "--home", dir}} {
		err := runnerStart(t.Context(), args, io.Discard)
		if err == nil || !strings.Contains(err.Error(), "no enrolled runner") {
			t.Fatal("missing enrollment was not reported")
		}
	}
	if err := os.Remove(in.Paths.ConfigFile()); err != nil {
		t.Fatal(err)
	}
	err = runnerStart(t.Context(), []string{"--local-node", "--home", dir}, io.Discard)
	if !errors.Is(err, os.ErrNotExist) {
		t.Fatal("missing desktop configuration was not reported")
	}
}

func TestDesktopEnrollmentKeepsOtherNodesAndUnenrolledHomesIntact(t *testing.T) {
	_, enrolled, server := installedRunnerFixture(t)
	cfg := service.Config{}
	err := enrollDesktopRunner(t.Context(), enrolled, cfg, server+"/other", iotest.ErrReader(iotest.ErrTimeout))
	if err == nil || !strings.Contains(err.Error(), "another node") {
		t.Fatal("enrollment did not preserve another node's runner")
	}
	fresh, err := home.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if err := enrollDesktopRunner(t.Context(), fresh, cfg, server, iotest.ErrReader(iotest.ErrTimeout)); !errors.Is(err, iotest.ErrTimeout) {
		t.Fatal("stdin failure was lost")
	}
	err = enrollDesktopRunner(t.Context(), fresh, cfg, server, strings.NewReader("invalid"))
	if err == nil || !strings.Contains(err.Error(), "enrolment token") {
		t.Fatal("invalid enrollment input was accepted")
	}
	if machine, err := fresh.ReadMachine(); err != nil || machine != nil {
		t.Fatal("failed enrollment changed the runner home")
	}
}

func TestDesktopWatcherStopsWhileWaitingForARegisteredRunner(t *testing.T) {
	in, folder, _ := installedRunnerFixture(t)
	if err := registerDesktopRunner(t.Context(), in.Paths, folder.Root); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	r, w := io.Pipe()
	defer func() { _ = r.Close() }()
	done := make(chan struct{})
	go func() {
		defer close(done)
		defer func() { _ = w.Close() }()
		watchDesktopRunner(ctx, service.Config{Data: in.Paths.Data, Listen: "127.0.0.1:4311"}, slog.New(slog.NewTextHandler(w, nil)))
	}()
	buf := make([]byte, 1024)
	n, err := r.Read(buf)
	cancel()
	if err != nil || !bytes.Contains(buf[:n], []byte("runner home does not contain this node's enrollment")) {
		t.Fatal("wrong-node registration was not diagnosed")
	}
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("runner watcher did not stop on cancellation")
	}
}
