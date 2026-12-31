package runner

import (
	"context"
	"errors"
	"testing"

	"node/internal/runner/channel"
	"node/internal/runner/connection"
	"node/internal/runner/home"
)

func TestDeviceAuthorizationIsNeverCached(t *testing.T) {
	const account = "local-account"
	folder := t.TempDir()
	spec := channel.RunSpec{RunID: "first", Adapter: "claude-code", ProviderAccountID: account, Workspace: "local", Project: "private", Folder: &folder}
	machine := &home.Machine{RunnerID: "runner", ServerURL: "https://node.invalid"}
	ctx := t.Context()
	for _, path := range []string{"", "relative", folder + "/missing"} {
		if localAuthorization(path, machine)(ctx, spec) == nil {
			t.Fatal("unavailable authorizer permitted dispatch")
		}
	}
	d := &Daemon{Machine: machine}
	h := handlers{d: d}
	attempt := func() {
		t.Helper()
		refusal, err := h.Command(ctx, connection.Command{Kind: connection.KindRunStart, Spec: &spec})
		if err != nil || refusal == nil || refusal.Code != "authorization_required" {
			t.Fatalf("unexpected authorization: %v, %v", refusal, err)
		}
	}
	attempt()
	checked := 0
	d.opts.AuthorizeRun = func(_ context.Context, s channel.RunSpec) error {
		checked++
		if s.ProviderAccountID != spec.ProviderAccountID || s.Workspace != spec.Workspace {
			t.Fatal("different identity presented to device")
		}
		return errors.New("authorization withdrawn")
	}
	attempt()
	spec.RunID = "resume"
	attempt()
	spec.ProviderAccountID = "another-account"
	attempt()
	spec.Workspace = "other-tenant"
	attempt()
	if checked != 4 {
		t.Fatalf("device checked %d attempts", checked)
	}
}
