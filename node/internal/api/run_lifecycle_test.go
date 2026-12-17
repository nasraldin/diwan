package api

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/google/uuid"

	"node/internal/adapters"
	"node/internal/runner"
	"node/internal/runner/git/gittest"
	"node/internal/runner/keystore"
	"node/internal/runner/runmgr"
	"node/internal/runs"
)

// Only the provider is scripted. The HTTP client, channel, Go runner, outbox,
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

func enrollGoRunner(t *testing.T, c desktopClient) (runner.Options, string) {
	t.Helper()
	token, _ := c.request(t, "POST", "/v1/runners/enrollments", nil, 201).body["token"].(string)
	root := t.TempDir()
	keys := &runner.KeyStores{Identity: keystore.NewFileStore(filepath.Join(root, "identity")), Secrets: keystore.NewFileStore(filepath.Join(root, "secrets"))}
	home := filepath.Join(root, "Home")
	enrolled, err := runner.Enroll(t.Context(), runner.EnrollOptions{ServerURL: c.base, Token: token, Home: home, Name: "Fixture", KeyStores: keys})
	if err != nil {
		t.Fatal(err)
	}
	return runner.Options{Version: "1.0.0", Home: home, KeyStores: keys, Runs: func(env runner.RunsEnv) (runner.Runs, error) {
		return runmgr.New(runmgr.Config{Env: env, Adapters: []adapters.Adapter{&checkpointAgent{pause: make(chan string, 1)}}})
	}}, enrolled.Runner.Id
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

func TestGoRunnerPausesAndContinuesFromItsCheckpoint(t *testing.T) {
	n := newNode(t)
	c := desktopClient{base: n.url, token: n.signUpOwner(t).GetTokens().GetAccessToken()}
	opts, id := enrollGoRunner(t, c)
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, id, "claude-code", "claude", "local:claude-code@Fixture")
	if err != nil {
		t.Fatal(err)
	}
	store := &runs.Store{DB: n.pool}
	lost := createRunnerTestRun(t, store, id, account.GetId())
	startGoRunner(t, n, opts, id)
	waitFor(t, func() bool {
		r, err := store.Get(t.Context(), nil, lost, false)
		return err == nil && r != nil && r.Progress.PauseReason == "machine_lost" && r.Progress.MachineDone
	}, "missing run was not reconciled")
	folder := t.TempDir()
	gittest.Git(t, folder, "init", "--quiet")
	gittest.Git(t, folder, "commit", "--allow-empty", "-m", "Initial")
	head := gittest.Git(t, folder, "rev-parse", "HEAD")
	first := c.request(t, "POST", "/v1/runs", map[string]string{"runnerId": id, "providerAccountId": account.GetId(), "folder": folder, "title": "Checkpoint", "prompt": "Continue the task"}, 201)
	runID, _ := first.body["id"].(string)
	waitFor(t, func() bool {
		r, err := store.Get(t.Context(), nil, runID, false)
		return err == nil && r != nil && r.Run.State == "running"
	}, "run did not start")
	path := "/v1/runs/" + runID
	if c.request(t, "POST", path+"/resume", nil, 409).code() != CodeRunNotPaused {
		t.Fatal("resuming an active run did not report run_not_paused")
	}
	c.request(t, "POST", path+"/pause", nil, 200)
	waitFor(t, func() bool {
		r, err := store.Get(t.Context(), nil, runID, false)
		return err == nil && r != nil && r.Run.State == "paused" && r.Progress.MachineDone
	}, "run did not pause")
	next := c.request(t, "POST", path+"/resume", nil, 201)
	successor, _ := next.body["id"].(string)
	if successor == "" || successor == runID || next.body["handoffFrom"] != runID || next.body["branch"] != first.body["branch"] {
		t.Fatal("resume lost the original branch or parent")
	}
	waitFor(t, func() bool {
		r, err := store.Get(t.Context(), nil, successor, false)
		return err == nil && r != nil && r.Run.State == "succeeded"
	}, "successor did not finish from the checkpoint")
	for _, action := range []string{"pause", "resume", "stop"} {
		if c.request(t, "POST", "/v1/runs/"+successor+"/"+action, nil, 409).code() != CodeRunNotActive {
			t.Fatalf("%s on a completed run did not report run_not_active", action)
		}
	}
	if gittest.Git(t, folder, "rev-parse", "HEAD") != head {
		t.Fatal("original checkout moved")
	}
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

func TestHTTPRunStartChecksFolderAndAccountBeforeDispatch(t *testing.T) {
	n := newNode(t)
	c := desktopClient{base: n.url, token: n.signUpOwner(t).GetTokens().GetAccessToken()}
	opts, id := enrollGoRunner(t, c)
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, id, "claude-code", "claude", "local:claude-code@Fixture")
	if err != nil {
		t.Fatal(err)
	}
	body := map[string]string{"runnerId": id, "providerAccountId": account.GetId(), "folder": "Projects/App", "title": "Review", "prompt": "Check"}
	const path = "/v1/runs"
	desktopClient{base: n.url}.request(t, "POST", path, body, 401)
	relative := c.request(t, "POST", path, body, 400)
	checkRunIssue(t, relative, "body", "folder", "validation.absolutePath")
	body["folder"] = t.TempDir()
	other, _ := enrollRunnerIdentity(t, n, c.token)
	body["runnerId"] = other
	c.request(t, "POST", path, body, 404)
	body["runnerId"] = id
	body["providerAccountId"] = uuid.NewString()
	c.request(t, "POST", path, body, 404)
	body["providerAccountId"] = account.GetId()
	for _, key := range []string{"runnerId", "providerAccountId", "title", "prompt"} {
		previous := body[key]
		body[key] = " "
		c.request(t, "POST", path, body, 400)
		body[key] = previous
	}
	if rows := c.request(t, "GET", path+"?scope=recent", nil, 200).body["runs"]; !reflect.DeepEqual(rows, []any{}) {
		t.Fatal("invalid request created a run")
	}
	c.request(t, "POST", path, body, 502)
	startGoRunner(t, n, opts, id)
	refused := c.request(t, "POST", path, body, 409)
	if refused.code() != "run_refused" {
		t.Fatal("wrong refusal code")
	}
	checkRunIssue(t, refused, "runner", "worktree_failed", "validation.runRefusedWorktreeFailed")
	rows, _ := c.request(t, "GET", path+"?scope=recent", nil, 200).body["runs"].([]any)
	if len(rows) != 2 {
		t.Fatal("expected both failed runs")
	}
	for _, row := range rows {
		run, _ := row.(map[string]any)
		if run["state"] != "failed" {
			t.Fatal("unreachable or refused run left active")
		}
	}
}

func checkRunIssue(t *testing.T, reply jsonReply, source, field, key string) {
	t.Helper()
	want := []any{map[string]any{"path": []any{source, field}, "message": key}}
	if !reflect.DeepEqual(reply.body["issues"], want) {
		t.Fatalf("expected only the safe %s issue", key)
	}
}
