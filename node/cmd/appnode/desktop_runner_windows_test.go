//go:build windows

package main

import (
	"path/filepath"
	"strings"
	"testing"

	"golang.org/x/sys/windows"

	"node/internal/supervisor/service"
)

func TestWindowsRunnerPreflightForAnUnregisteredInstallation(t *testing.T) {
	paths := service.Paths{Program: filepath.Join(t.TempDir(), "unused installation")}
	dir := filepath.Join(t.TempDir(), "runner home")
	err := checkRunnerRegistration(t.Context(), paths, dir)
	if windows.GetCurrentProcessToken().IsElevated() {
		if err == nil || !strings.Contains(err.Error(), "standard user") {
			t.Fatal("an elevated desktop did not receive the standard-user requirement")
		}
		return
	}
	if err != nil {
		t.Fatalf("preflight for a new standard-user runner home: %v", err)
	}
}

func TestWindowsSchedulerCanCheckUnusedRunnerHomeWithoutInstallingIt(t *testing.T) {
	root := t.TempDir()
	paths := service.Paths{Program: filepath.Join(root, "unused installation")}
	// A check must leave the name available for a different home. An installed
	// task for the first home would make the second check report a conflict.
	for _, home := range []string{"first home", "second home"} {
		if err := scheduledDesktopRunner(t.Context(), paths, filepath.Join(root, home), true); err != nil {
			t.Fatalf("read-only scheduler check for %s: %v", home, err)
		}
	}
}
