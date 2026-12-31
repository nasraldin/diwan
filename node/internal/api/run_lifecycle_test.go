package api

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/google/uuid"

	"node/internal/adapters"
	domainv1 "node/internal/gen/app/domain/v1"
	runsv1 "node/internal/gen/app/runs/v1"
	"node/internal/runner"
	"node/internal/runner/channel"
	"node/internal/runner/keystore"
	"node/internal/runner/runmgr"
)

// Only the provider is scripted. The RPC client, channel, Go runner, outbox,
// Git worktree and PostgreSQL projection all use their production implementations.
type checkpointAgent struct{ pause chan string }

func (*checkpointAgent) ID() string             { return "claude-code" }
func (*checkpointAgent) Version() string        { return "1.0.0" }
func (*checkpointAgent) EnvAllowlist() []string { return nil }
func (a *checkpointAgent) Detect(context.Context) adapters.Info {
	return adapters.Info{ID: a.ID(), Installed: true, SignedIn: true, Version: a.Version()}
}
func (*checkpointAgent) Send(string, string) error { return nil }
func (*checkpointAgent) Stop(string) error         { return nil }
func (a *checkpointAgent) Pause(id string) error   { a.pause <- id; return nil }
func (a *checkpointAgent) Start(ctx context.Context, s adapters.RunSpec, rc adapters.RunContext) (adapters.Stream, error) {
	return func(yield func(adapters.Event, error) bool) {
		if !yield(adapters.Started{Adapter: a.ID(), AdapterVersion: a.Version()}, nil) {
			return
		}
		root, err := os.OpenRoot(rc.Workdir)
		if err != nil {
			yield(nil, err)
			return
		}
		defer func() { _ = root.Close() }()
		if resumeCheckpoint(root, yield) {
			return
		}
		select {
		case <-ctx.Done():
			return
		case id := <-a.pause:
			if id != s.RunID {
				return
			}
			if err := root.WriteFile("HANDOFF.md", []byte("First checkpoint\n"), 0o600); err != nil {
				yield(nil, err)
			}
		}
	}, nil
}

func enrollGoRunner(t *testing.T, n *node, owner string) (runner.Options, string) {
	t.Helper()
	token := issueRunnerEnrollment(t, n, owner)
	root := t.TempDir()
	keys := &runner.KeyStores{Identity: keystore.NewFileStore(filepath.Join(root, "identity")), Secrets: keystore.NewFileStore(filepath.Join(root, "secrets"))}
	home := filepath.Join(root, "Home")
	enrolled, err := runner.Enroll(t.Context(), runner.EnrollOptions{ServerURL: n.url, Token: token, Home: home, Name: "Fixture", KeyStores: keys})
	if err != nil {
		t.Fatal(err)
	}
	return runner.Options{
		Version: "1.0.0", Home: home, KeyStores: keys,
		AuthorizeRun: func(context.Context, channel.RunSpec) error { return nil },
		Scan: func(context.Context) ([]*domainv1.RunnerTool, error) {
			return []*domainv1.RunnerTool{{Name: "claude-code", Kind: "agent", Status: "signed_in", SignedIn: true}}, nil
		},
		Runs: func(env runner.RunsEnv) (runner.Runs, error) {
			return runmgr.New(runmgr.Config{Env: env, Adapters: []adapters.Adapter{&checkpointAgent{pause: make(chan string, 1)}}})
		},
	}, enrolled.Runner.Id
}

func startGoRunner(t *testing.T, n *node, opts runner.Options, id string) {
	t.Helper()
	daemon, err := runner.Start(t.Context(), opts)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := daemon.Stop(context.Background()); err != nil {
			t.Error(err)
		}
	})
	waitFor(t, func() bool {
		r, err := n.store.Find(t.Context(), nil, id, false)
		return err == nil && r != nil && r.Runner.State == "online"
	}, "Go runner did not connect")
}

func resumeCheckpoint(root *os.Root, yield func(adapters.Event, error) bool) bool {
	data, err := root.ReadFile("HANDOFF.md")
	if err != nil && !os.IsNotExist(err) {
		yield(nil, err)
		return true
	}
	if string(data) != "First checkpoint\n" {
		return false
	}
	if err := root.WriteFile("HANDOFF.md", []byte("Completed\n"), 0o600); err != nil {
		yield(nil, err)
		return true
	}
	yield(adapters.Finished{Outcome: "succeeded"}, nil)
	return true
}

func TestRunStartChecksAccountBeforeDispatch(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	ctx := as(t.Context(), token)
	client, _ := rpcClients(n)
	id, _ := enrollRunnerIdentity(t, n, token)
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, id, "claude-code", "claude", "local:claude-code@Fixture")
	if err != nil {
		t.Fatal(err)
	}
	req := &runsv1.StartRunRequest{RunnerId: id, ProviderAccountId: account.Id, Folder: t.TempDir(), Title: "Review", Prompt: "Check"}
	if _, err := client.StartRun(t.Context(), req); codeOf(err) != CodeUnauthorized {
		t.Fatalf("anonymous start: %v", err)
	}
	other, _ := enrollRunnerIdentity(t, n, token)
	req.RunnerId = other
	if _, err := client.StartRun(ctx, req); codeOf(err) != CodeNotFound {
		t.Fatalf("mismatched runner: %v", err)
	}
	req.RunnerId = id
	req.ProviderAccountId = uuid.NewString()
	if _, err := client.StartRun(ctx, req); codeOf(err) != CodeNotFound {
		t.Fatalf("missing account: %v", err)
	}
	req.ProviderAccountId = account.Id
	for _, state := range []string{"error", "cooling", "exhausted", "disabled"} {
		if _, err := n.store.UpdateAccount(ctx, nil, account.Id, &state, nil); err != nil {
			t.Fatal(err)
		}
		if _, err := client.StartRun(ctx, req); codeOf(err) != CodeNotFound {
			t.Fatalf("unavailable account %s: %v", state, err)
		}
	}
	if _, err := n.store.UpdateAccount(ctx, nil, account.Id, ptr("active"), nil); err != nil {
		t.Fatal(err)
	}
	if _, err := client.StartRun(ctx, req); codeOf(err) != CodeRunnerUnavailable {
		t.Fatalf("offline runner: %v", err)
	}
	recent, err := client.ListRuns(ctx, &runsv1.ListRunsRequest{Scope: ptr("recent")})
	if err != nil || len(recent.GetRuns()) != 1 || recent.Runs[0].State != "failed" {
		t.Fatalf("expected only the offline request to create a failed run: %v, %v", recent, err)
	}
}
