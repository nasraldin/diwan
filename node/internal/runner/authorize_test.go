package runner

import (
	"context"
	"errors"
	"testing"

	"node/internal/runner/channel"
	"node/internal/runner/home"
)

func TestDeviceAuthorizationIsNeverCached(t *testing.T) {
	const account = "local-account"
	folder := t.TempDir()
	spec := channel.RunSpec{RunID: "first", Adapter: "claude-code", ProviderAccountID: account, Workspace: "local", Project: "private", Folder: &folder}
	machine := &home.Machine{RunnerID: "runner", ServerURL: "https://node.invalid"}
	ctx := t.Context()
	for _, path := range []string{"", "relative", folder + "/missing"} {
		if _, err := localAuthorization(path, machine).Check(ctx, &spec); err == nil {
			t.Fatal("unavailable authorizer permitted dispatch")
		}
	}
	var authorize Authorizer
	attempt := func() {
		t.Helper()
		if _, err := authorize.Check(ctx, &spec); err == nil {
			t.Fatal("unexpected authorization")
		}
	}
	attempt()
	checked := 0
	authorize = func(_ context.Context, s channel.RunSpec) error {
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
