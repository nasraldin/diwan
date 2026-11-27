//go:build !windows

package main

import (
	"os"
	"sync"
	"testing"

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
