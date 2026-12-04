package main

import (
	"strings"
	"testing"
	"testing/iotest"

	"node/internal/runner/home"
	"node/internal/runner/keystore"
	"node/internal/supervisor/service"
)

func TestDesktopKeepsItsExistingRunnerEnrollment(t *testing.T) {
	folder, err := home.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	cfg := service.Config{Listen: "127.0.0.1:4310"}
	url := "http://" + cfg.Listen
	machine := home.Machine{
		Version: 1, Name: "Test runner", ServerURL: url, RunnerID: "00000000-0000-4000-8000-000000000001",
		KeyStore: keystore.File, KeyID: "test-runner", EnrolledAt: "2026-11-27T00:00:00Z",
	}
	if err := folder.WriteMachine(machine); err != nil {
		t.Fatal(err)
	}
	input := iotest.ErrReader(iotest.ErrTimeout)
	if err := enrollDesktopRunner(t.Context(), folder, cfg, url, input); err != nil {
		t.Fatalf("existing enrollment required another token: %v", err)
	}
	if err := enrollDesktopRunner(t.Context(), folder, cfg, "http://127.0.0.1:4311", input); err == nil {
		t.Fatal("a different node claimed the registered home")
	}
	after, err := folder.ReadMachine()
	if err != nil || after == nil || *after != machine {
		t.Fatal("the runner identity changed")
	}
}

func TestDesktopAttachChecksTheHomeBeforeEnrollment(t *testing.T) {
	if err := attachRunner(t.Context(), []string{"--home", "relative"}, strings.NewReader("")); err == nil {
		t.Fatal("relative runner home was accepted")
	}
}
