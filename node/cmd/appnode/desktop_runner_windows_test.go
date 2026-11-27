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
