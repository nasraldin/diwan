package runmgr

import (
	"context"
	"encoding/json"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"node/internal/adapters"
	"node/internal/adapters/process"
	"node/internal/runner"
	"node/internal/runner/channel"
	"node/internal/runner/git/gittest"
	"node/internal/runner/home"
	"node/internal/runner/keystore"
	"node/internal/runner/outbox"
)

// The cases are the ones in apps/runner/src/runs.test.ts, carried by name. Git and shell
// tests need a Unix machine, as the home-folder tests do.

func TestRunsAnAgentInItsSandboxStampsSeqCheckpointsAndFinishes(t *testing.T) {
	m, folder, main := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1.0.0"}, nil) {
				return
			}
			if !yield(adapters.Activity{Summary: "Writing refund rules"}, nil) {
				return
			}
			_ = os.WriteFile(filepath.Join(rc.Workdir, "refund.ts"), []byte("export {};\n"), 0o600)
			_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nDone\n"), 0o600)
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	before := gittest.Git(t, main, "rev-parse", "HEAD")
	spec := spec()
	if err, fail := m.ReserveStart(t.Context(), spec)(); err != nil || fail != nil {
		t.Fatalf("start %v %v", err, fail)
	}
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	if events[0].Seq != 0 || events[len(events)-1].Type != "finished" {
		t.Fatalf("events = %+v", events)
	}
	for i, event := range events {
		if int(event.Seq) != i {
			t.Fatalf("seqs = %+v", events)
		}
	}
	sandbox := folder.WorktreePath("ajrly", "AJR-142", "refund-rules")
	if gittest.Git(t, sandbox, "log", "-1", "--format=%s") != "chore(AJR-142): checkpoint" {
		t.Fatal("checkpoint subject")
	}
	if gittest.Git(t, main, "rev-parse", "HEAD") != before {
		t.Fatal("the main clone moved")
	}
}

func TestCheckpointAuthorForNonLatinMachineName(t *testing.T) {
	m, folder, main := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			if err := os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nDone.\n"), 0o600); err != nil {
				yield(nil, err)
				return
			}
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	m.machine = "جهاز الاختبار"
	gittest.Git(t, main, "config", "--local", "user.email", "")
	run := spec()
	if err, failure := m.ReserveStart(t.Context(), run)(); err != nil || failure != nil {
		t.Fatalf("start: %v %v", err, failure)
	}
	waitRun(t, m, run.RunID)
	worktree := folder.WorktreePath("ajrly", run.TaskKey, run.Slug)
	if email := gittest.Git(t, worktree, "log", "-1", "--format=%ae"); email != "runner@machine.diwan.invalid" {
		t.Fatalf("checkpoint author email = %q, want the default machine address", email)
	}
}

func TestCheckpointCombinesRepositoryAndOwnerIdentity(t *testing.T) {
	settings := filepath.Join(t.TempDir(), "gitconfig")
	if err := os.WriteFile(settings, []byte("[user]\nname = Test Owner\nemail = owner@example.test\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("GIT_CONFIG_GLOBAL", settings)
	for _, tc := range []struct {
		field, value string
		want         string
	}{
		{"user.name", "Project Author", "Project Author <owner@example.test>"},
		{"user.email", "project@example.test", "Test Owner <project@example.test>"},
	} {
		t.Run(tc.field, func(t *testing.T) {
			m, folder, main := setup(t, script(success))
			gittest.Git(t, main, "config", "--local", tc.field, tc.value)
			run := spec()
			mustStart(t, m, run)
			waitRun(t, m, run.RunID)
			events := readEvents(t, m, run.RunID)
			if last := events[len(events)-1]; last.Type != "finished" || last.payload("outcome") != "succeeded" {
				t.Fatalf("checkpoint did not finish successfully: %+v", events)
			}
			worktree := folder.WorktreePath(run.Project, run.TaskKey, run.Slug)
			if author := gittest.Git(t, worktree, "log", "-1", "--format=%an <%ae>"); author != tc.want {
				t.Fatalf("checkpoint author = %q, want %q", author, tc.want)
			}
		})
	}
}

func TestFailsARunThatDidNotUpdateHandoffMd(t *testing.T) {
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil)
			_ = os.WriteFile(filepath.Join(rc.Workdir, "refund.ts"), []byte("x"), 0o600)
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	last := readEvents(t, m, spec.RunID)
	if last[len(last)-1].payload("outcome") != "failed" {
		t.Fatalf("events = %+v", last)
	}
	if !eventHasCode(last, "HANDOFF_MISSING") {
		t.Fatal("missing handoff was not reported")
	}
}

func TestRateLimitedRunCheckpointsBeforeItCanBeResumed(t *testing.T) {
	resetAt := "2026-12-12T00:00:00.000Z"
	handoff := "# Handoff\n\nRefund calculation saved. Re-run settlement tests.\n"
	m, folder, main := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil) {
				return
			}
			if err := os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte(handoff), 0o600); err != nil {
				yield(nil, err)
				return
			}
			yield(adapters.RateLimited{ResetAt: &resetAt}, nil)
		}
	}))
	base := gittest.Git(t, main, "rev-parse", "HEAD")
	run := spec()
	mustStart(t, m, run)
	waitRun(t, m, run.RunID)

	worktree := folder.WorktreePath("ajrly", run.TaskKey, run.Slug)
	checkpoint := gittest.Git(t, worktree, "rev-parse", "HEAD")
	if checkpoint == base || gittest.Git(t, main, "rev-parse", "HEAD") != base {
		t.Fatal("the checkpoint must advance only the sandbox branch")
	}
	if got := gittest.Git(t, worktree, "show", checkpoint+":HANDOFF.md"); got != strings.TrimSpace(handoff) {
		t.Fatalf("committed handoff = %q", got)
	}
	events := readEvents(t, m, run.RunID)
	if len(events) != 4 ||
		events[0].Type != "started" ||
		events[1].Type != "rate_limited" || events[1].payload("resetAt") != resetAt ||
		events[2].Type != "checkpoint" || events[2].payload("sha") != checkpoint ||
		events[3].Type != "paused" || events[3].payload("reason") != "rate_limited" {
		t.Fatalf("events = %+v", events)
	}
}

func TestRunFailsWhenTheCheckpointHasAnEmptyHandoff(t *testing.T) {
	checkInvalidHandoff(t, func(path string) error { return os.WriteFile(path, nil, 0o600) }, "0")
}

func TestR10DeletingTheHandoffFailsTheRun(t *testing.T) {
	checkInvalidHandoff(t, os.Remove, "")
}

func checkInvalidHandoff(t *testing.T, change func(string) error, size string) {
	t.Helper()
	m, folder, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			if err := change(filepath.Join(rc.Workdir, "HANDOFF.md")); err != nil {
				yield(nil, err)
				return
			}
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	run := spec()
	mustStart(t, m, run)
	waitRun(t, m, run.RunID)

	worktree := folder.WorktreePath("ajrly", run.TaskKey, run.Slug)
	head := gittest.Git(t, worktree, "rev-parse", "HEAD")
	if got := gittest.Git(t, worktree, "ls-tree", "--format=%(objectsize)", head, "--", "HANDOFF.md"); got != size {
		t.Fatalf("committed handoff size = %q, want %q", got, size)
	}
	events := readEvents(t, m, run.RunID)
	if len(events) != 3 ||
		events[0].Type != "checkpoint" || events[0].payload("sha") != head ||
		!eventHasCode(events, "HANDOFF_MISSING") ||
		events[2].Type != "finished" || events[2].payload("outcome") != "failed" {
		t.Fatalf("events = %+v", events)
	}
}

func TestStopCancelsTheAgentProcessEndsAndTheRunFinishesCancelled(t *testing.T) {
	release := make(chan struct{})
	m, _, _ := setup(t, &fakeAdapter{startFn: func(ctx context.Context, _ adapters.RunSpec, _ adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil) {
				return
			}
			select {
			case <-ctx.Done():
				yield(adapters.Finished{Outcome: "cancelled"}, nil)
			case <-release:
			}
		}
	}})
	spec := spec()
	mustStart(t, m, spec)
	if err, fail := m.Stop(t.Context(), spec.RunID); err != nil || fail != nil {
		t.Fatal(err, fail)
	}
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	if events[len(events)-1].payload("outcome") != "cancelled" {
		t.Fatalf("events = %+v", events)
	}
}

func TestPauseStopsAtASafePointCheckpointThenPausedRequestedAndNoFinished(t *testing.T) {
	paused := make(chan struct{})
	var once sync.Once
	m, folder, _ := setup(t, &fakeAdapter{
		startFn: func(ctx context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
			return func(yield func(adapters.Event, error) bool) {
				if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil) {
					return
				}
				select {
				case <-paused:
					_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nLater\n"), 0o600)
				case <-ctx.Done():
					yield(adapters.Finished{Outcome: "cancelled"}, nil)
				}
			}
		},
		pauseFn: func(string) error {
			once.Do(func() { close(paused) })
			return nil
		},
	})
	spec := spec()
	mustStart(t, m, spec)
	if err, fail := m.Pause(t.Context(), spec.RunID); err != nil || fail != nil {
		t.Fatal(err, fail)
	}
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	if events[len(events)-1].Type != "paused" || events[len(events)-1].payload("reason") != "requested" {
		t.Fatalf("events = %+v", events)
	}
	for _, event := range events {
		if event.Type == "finished" {
			t.Fatal("a pause finished the run")
		}
	}
	if gittest.Git(t, folder.WorktreePath("ajrly", "AJR-142", "refund-rules"), "log", "-1", "--format=%s") != "chore(AJR-142): checkpoint" {
		t.Fatal("no checkpoint")
	}
}

func TestFillsSecretsFromTheKeychainAndRedactsThem(t *testing.T) {
	const secret = "sk-test-0123456789abcdef"
	m, folder, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			yield(adapters.Activity{Summary: "key " + rc.Env["PROVIDER_KEY"]}, nil)
			if err := rc.Output(process.Stdout, "logged "+rc.Env["PROVIDER_KEY"]); err != nil {
				yield(nil, err)
				return
			}
			_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\n"+secret+"\n"), 0o600)
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	if err := m.secrets.Set(t.Context(), "claude-api", secret); err != nil {
		t.Fatal(err)
	}
	spec := spec()
	spec.Secrets = []channel.RunSecret{{Env: "PROVIDER_KEY", Ref: "claude-api"}}
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	raw, _ := json.Marshal(events)
	if strings.Contains(string(raw), secret) {
		t.Fatal("an event held the secret")
	}
	log, err := os.ReadFile(folder.LogFile("ajrly", spec.RunID))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(log), secret) || !strings.Contains(string(log), "[redacted]") {
		t.Fatalf("log = %s", log)
	}
}

func TestGivesTheAgentOnlyAllowListedVariables(t *testing.T) {
	t.Setenv("APP_RUNNER_ONLY", "secret")
	t.Setenv("APP_FAKE_ALLOWED", "visible")
	seen := map[string]string{}
	m, _, _ := setup(t, &fakeAdapter{
		allow: []string{"APP_FAKE_ALLOWED"},
		startFn: func(_ context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
			seen = rc.Env
			return func(yield func(adapters.Event, error) bool) {
				yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil)
				yield(adapters.Finished{Outcome: "cancelled"}, nil)
			}
		},
	})
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	if _, ok := seen["APP_RUNNER_ONLY"]; ok {
		t.Fatal("the runner's own variable was passed to the agent")
	}
	if seen["APP_FAKE_ALLOWED"] != "visible" || seen["PATH"] == "" {
		t.Fatalf("env = %v", seen)
	}
}

func TestShortensTextPastTheEventLimit(t *testing.T) {
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			yield(adapters.Activity{Summary: strings.Repeat("a", textMax+20)}, nil)
			_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nDone\n"), 0o600)
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	summary, _ := events[0].Payload["summary"].(string)
	if !strings.HasSuffix(summary, "…") || len([]rune(summary)) != textMax {
		t.Fatalf("summary length %d", len([]rune(summary)))
	}
}

func TestCountsUsageAtTheBoundsAndReportsUsagePastThemAsUsageOutOfRange(t *testing.T) {
	var logs strings.Builder
	m, _, _ := setupWithLogger(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			yield(adapters.Usage{InputTokens: 1_000_000_000, OutputTokens: 7, CacheTokens: 0, CostUSD: floatPtr(1), Exact: true}, nil)
			yield(adapters.Usage{InputTokens: -1, OutputTokens: 0, CacheTokens: 0, CostUSD: floatPtr(1), Exact: true}, nil)
			_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nDone\n"), 0o600)
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}), slog.New(slog.NewTextHandler(&logs, nil)))
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	if !eventHasCode(events, "USAGE_OUT_OF_RANGE") {
		t.Fatalf("events = %+v", events)
	}
	if !strings.Contains(logs.String(), "-1") {
		t.Fatalf("log did not keep the raw figure: %s", logs.String())
	}
	for _, event := range events {
		if event.Type == "error" && strings.Contains(event.payload("message"), "-1") {
			t.Fatal("the timeline held the raw figure")
		}
	}
}

// The second lookup fails with a message quoting the first injected value.
type failingLookup struct {
	keystore.Store
	value string
}

func (f failingLookup) Get(_ context.Context, ref string) (string, bool, error) {
	if ref == "first" {
		return f.value, true, nil
	}
	return "", false, errStream("keychain answered: " + f.value)
}

func TestR11RunnerLogAndRefusalRedactAnEarlierLookup(t *testing.T) {
	var logs strings.Builder
	m, _, _ := setupWithLogger(t, script(nil), slog.New(slog.NewTextHandler(&logs, nil)))
	const marker = "synthetic-value-for-redaction"
	m.secrets = failingLookup{Store: m.secrets, value: marker}
	run := spec()
	run.Secrets = []channel.RunSecret{{Env: "FIRST_KEY", Ref: "first"}, {Env: "SECOND_KEY", Ref: "second"}}
	got, err := m.ReserveStart(t.Context(), run)()
	if err != nil || got == nil || got.Code != "runner_failed" {
		t.Fatal("expected a runner_failed refusal")
	}
	if !strings.Contains(logs.String(), "run could not start") {
		t.Fatal("missing startup failure log")
	}
	if strings.Contains(logs.String(), marker) || strings.Contains(got.Message, marker) {
		t.Fatal("the log or refusal included an injected value")
	}
}

func TestAnswersAKeychainFailureAsATypedRefusal(t *testing.T) {
	m, _, _ := setup(t, script(nil))
	spec := spec()
	spec.Secrets = []channel.RunSecret{{Env: "PROVIDER_KEY", Ref: "missing-key"}}
	refusal, err := m.ReserveStart(t.Context(), spec)()
	if err != nil || refusal == nil || refusal.Code != "secret_missing" {
		t.Fatalf("start %v %v", refusal, err)
	}
	if len(m.ActiveRuns()) != 0 {
		t.Fatal("the slot was kept")
	}
}

func TestRefusesToStartAgainARunThisMachineAlreadyFinished(t *testing.T) {
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return success(rc)
	}))
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	run := m.outbox.Get(spec.RunID)
	if err := run.Ack(run.NextSeq() - 1); err != nil {
		t.Fatal(err)
	}
	if err := m.outbox.Remove(spec.RunID); err != nil {
		t.Fatal(err)
	}
	refusal, err := m.ReserveStart(t.Context(), spec)()
	if err != nil || refusal == nil || refusal.Code != "invalid_run" {
		t.Fatalf("restart %v %v", refusal, err)
	}
}

func TestRefusesUnknownAdaptersRunsOverCapacityAndAMissingMainCopyRepeatsAreNoOps(t *testing.T) {
	m, _, _ := setup(t, &fakeAdapter{startFn: func(ctx context.Context, _ adapters.RunSpec, _ adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil)
			<-ctx.Done()
		}
	}})
	m.max = 1
	other := spec()
	other.Adapter = "codex"
	if refusal, _ := m.ReserveStart(t.Context(), other)(); refusal == nil || refusal.Code != "unknown_adapter" {
		t.Fatalf("adapter %v", refusal)
	}
	missing := spec()
	missing.Project = "auvra"
	missing.RunID = uuid.NewString()
	if refusal, _ := m.ReserveStart(t.Context(), missing)(); refusal == nil || refusal.Code != "worktree_failed" {
		t.Fatalf("missing %v", refusal)
	}
	running := spec()
	mustStart(t, m, running)
	if refusal, err := m.ReserveStart(t.Context(), running)(); refusal != nil || err != nil {
		t.Fatalf("repeat %v %v", refusal, err)
	}
	if got := m.ActiveRuns(); len(got) != 1 || got[0] != running.RunID {
		t.Fatalf("active %v", got)
	}
	extra := *running
	extra.RunID = uuid.NewString()
	extra.TaskKey = "AJR-143"
	extra.Slug = "other"
	if refusal, _ := m.ReserveStart(t.Context(), &extra)(); refusal == nil || refusal.Code != "at_capacity" {
		t.Fatalf("capacity %v", refusal)
	}
	if refusal, _ := m.Stop(t.Context(), uuid.NewString()); refusal == nil || refusal.Code != "unknown_run" {
		t.Fatalf("unknown %v", refusal)
	}
	_, _ = m.Stop(t.Context(), running.RunID)
	waitRun(t, m, running.RunID)
}

func TestRefusesWithGitUnsupportedBeforeAnythingIsCreatedWhenGitIs2409(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the fake git is a shell script")
	}
	fake := gittest.NewFake(t, "2.40.9")
	gittest.PathFirst(t, fake.Dir)
	m, folder, main := setup(t, script(nil))
	before := gittest.Git(t, main, "worktree", "list", "--porcelain")
	spec := spec()
	refusal, err := m.ReserveStart(t.Context(), spec)()
	if err != nil || refusal == nil || refusal.Code != "git_unsupported" {
		t.Fatalf("start %v %v", refusal, err)
	}
	if gittest.Git(t, main, "worktree", "list", "--porcelain") != before {
		t.Fatal("a worktree was created")
	}
	if _, err := os.Stat(folder.LogFile("ajrly", spec.RunID)); !os.IsNotExist(err) {
		t.Fatal("a log was created")
	}
}

func TestClosesRunsAPreviousRunnerProcessLeftOpenAsFailedAndRetryable(t *testing.T) {
	m, _, _ := setup(t, script(nil))
	run, err := m.outbox.Create(uuid.NewString(), "ajrly")
	if err != nil {
		t.Fatal(err)
	}
	if err := m.emit(run, redactFor(nil), &active{box: run}, adapters.Started{Adapter: "fake", AdapterVersion: "1"}); err != nil {
		t.Fatal(err)
	}
	if err := m.Recover(t.Context()); err != nil {
		t.Fatal(err)
	}
	events := pending(t, run)
	if events[len(events)-1].payload("outcome") != "failed" || !eventHasCode(events, "RUNNER_RESTARTED") {
		t.Fatalf("events = %+v", events)
	}
}

func TestR5TwoStartsOfTheSameRunGiveOneRunAndOneSequence(t *testing.T) {
	checkStartingRun(t, func(m *Manager, run *channel.RunSpec) {
		mustStart(t, m, run)
	})
}

func TestR13SendingWhileStartingRefusesTheMessageWithoutAborting(t *testing.T) {
	checkStartingRun(t, func(m *Manager, run *channel.RunSpec) {
		got, err := m.Send(t.Context(), run.RunID, "continue")
		if err != nil || got == nil || got.Code != "run_not_ready" {
			t.Fatalf("send while starting: %v %v", got, err)
		}
	})
}

func checkStartingRun(t *testing.T, action func(*Manager, *channel.RunSpec)) {
	t.Helper()
	var starts atomic.Int32
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		starts.Add(1)
		return success(rc)
	}))
	run, finish := startBehindGate(t, m)
	action(m, run)
	if got := finish(); got != nil {
		t.Fatal(got)
	}
	waitRun(t, m, run.RunID)
	events := readEvents(t, m, run.RunID)
	if starts.Load() != 1 || len(events) == 0 || events[len(events)-1].payload("outcome") != "succeeded" {
		t.Fatalf("starts = %d, events = %+v", starts.Load(), events)
	}
	for i, event := range events {
		if int(event.Seq) != i {
			t.Fatalf("seqs = %+v", events)
		}
	}
}

func startBehindGate(t *testing.T, m *Manager) (*channel.RunSpec, func() *channel.RunnerCommandError) {
	t.Helper()
	release := make(chan struct{})
	unblock := sync.OnceFunc(func() { close(release) })
	t.Cleanup(unblock)
	m.secrets = blockingStore{release: release, value: "sk-test-0123456789abcdef"}
	spec := spec()
	spec.Secrets = []channel.RunSecret{{Env: "PROVIDER_KEY", Ref: "claude-api"}}
	done := make(chan *channel.RunnerCommandError, 1)
	go func() {
		refusal, err := m.ReserveStart(context.Background(), spec)()
		if err != nil {
			t.Errorf("start %v", err)
		}
		done <- refusal
	}()
	waitUntil(t, func() bool { return len(m.ActiveRuns()) == 1 })
	return spec, func() *channel.RunnerCommandError {
		unblock()
		return <-done
	}
}

func TestR6AStopWhileTheRunIsStillStartingLandsAndTheAgentNeverStarts(t *testing.T) {
	checkCancelledStart(t, false)
}

func TestR6ShutdownStopsRunsThatAreStillStarting(t *testing.T) {
	checkCancelledStart(t, true)
}

func checkCancelledStart(t *testing.T, shutdown bool) {
	t.Helper()
	var starts atomic.Int32
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		starts.Add(1)
		return success(rc)
	}))
	run, finish := startBehindGate(t, m)
	if shutdown {
		res := m.get(run.RunID)
		done := make(chan error, 1)
		go func() { done <- m.Shutdown(t.Context()) }()
		waitUntil(t, func() bool { return res.ctx.Err() != nil })
		defer func() {
			if err := <-done; err != nil {
				t.Error(err)
			}
		}()
	} else if refusal, err := m.Stop(t.Context(), run.RunID); refusal != nil || err != nil {
		t.Fatal(refusal, err)
	}
	got := finish()
	if shutdown && (got == nil || got.Code != "invalid_run") {
		t.Fatalf("shutdown result %v", got)
	}
	if !shutdown {
		events := readEvents(t, m, run.RunID)
		if got != nil || len(events) != 1 || events[0].payload("outcome") != "cancelled" {
			t.Fatalf("stop result %v, events %v", got, events)
		}
	}
	if got := starts.Load(); got != 0 {
		t.Fatalf("adapter starts = %d", got)
	}
}

func TestR1ShutdownPausesARunningRunAndSaysSoWithPausedRunnerStopping(t *testing.T) {
	paused := make(chan struct{})
	var once sync.Once
	m, _, _ := setup(t, &fakeAdapter{
		startFn: func(ctx context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
			return func(yield func(adapters.Event, error) bool) {
				if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil) {
					return
				}
				select {
				case <-paused:
					_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nLater\n"), 0o600)
				case <-ctx.Done():
					yield(adapters.Finished{Outcome: "cancelled"}, nil)
				}
			}
		},
		pauseFn: func(string) error {
			once.Do(func() { close(paused) })
			return nil
		},
	})
	spec := spec()
	mustStart(t, m, spec)
	waitUntil(t, func() bool {
		events := readEvents(t, m, spec.RunID)
		return len(events) > 0 && events[0].Type == "started"
	})
	if err := m.Shutdown(t.Context()); err != nil {
		t.Fatal(err)
	}
	events := readEvents(t, m, spec.RunID)
	if events[len(events)-1].Type != "paused" || events[len(events)-1].payload("reason") != "runner_stopping" {
		t.Fatalf("events = %+v", events)
	}
}

func TestR15CleanupFailureOverridesSuccess(t *testing.T) {
	groupError := &process.GroupError{PID: 4242}
	checkCleanupFailure(t, &fakeProc{err: groupError}, nil, "PROCESS_GROUP", groupError.Error())
}

func TestR15StalledCleanupTerminatesTheRegisteredAgent(t *testing.T) {
	release := make(chan struct{})
	t.Cleanup(func() { close(release) })
	if runtime.GOOS == "windows" {
		t.Skip("the fixture uses a Unix sleep process")
	}
	proc, err := process.Start("/bin/sleep", []string{"120"}, process.Options{Dir: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = proc.Terminate(time.Second) })
	checkCleanupFailure(t, proc, release, "CLEANUP_TIMEOUT", cleanupTimeout)
	select {
	case <-proc.Exited():
	default:
		t.Fatal("the registered agent was never stopped")
	}
}

func checkCleanupFailure(t *testing.T, proc adapters.Stoppable, release <-chan struct{}, code, message string) {
	t.Helper()
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		rc.Register(proc)
		return func(yield func(adapters.Event, error) bool) {
			success(rc)(yield)
			if release != nil {
				<-release
			}
		}
	}))
	if release != nil {
		m.closeWait = 200 * time.Millisecond
	}
	run := spec()
	mustStart(t, m, run)
	waitRun(t, m, run.RunID)
	events := readEvents(t, m, run.RunID)
	if len(events) == 0 || events[len(events)-1].payload("outcome") != "failed" {
		t.Fatal("cleanup failure did not fail the run")
	}
	for _, e := range events {
		if e.Type == "error" && e.payload("code") == code && e.payload("message") == message {
			return
		}
	}
	t.Fatalf("missing cleanup error %s", code)
}

func TestR19AnAdapterWhoseStreamCannotEvenOpenStillHasItsAgentEnded(t *testing.T) {
	var ended int
	proc := &fakeProc{on: func() { ended++ }}
	m, _, _ := setup(t, &fakeAdapter{startFn: func(context.Context, adapters.RunSpec, adapters.RunContext) adapters.Stream {
		return func(func(adapters.Event, error) bool) {}
	}})
	// Register during the stream, then fail it: the runner still ends the process.
	m.adapters["fake"] = &fakeAdapter{startFn: func(_ context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			rc.Register(proc)
			yield(nil, errStream("stream refused to open"))
		}
	}}
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	if ended != 1 {
		t.Fatalf("terminations = %d", ended)
	}
	events := readEvents(t, m, spec.RunID)
	if events[len(events)-1].payload("outcome") != "failed" || !eventHasCode(events, "ADAPTER_FAILED") {
		t.Fatalf("events = %+v", events)
	}
}

func TestR8ARunWhoseEventsPileUpUnackedIsPausedWithAReasonWithinTheCap(t *testing.T) {
	m, _, _ := setup(t, &fakeAdapter{startFn: func(context.Context, adapters.RunSpec, adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil) {
				return
			}
			for step := 0; ; step++ {
				if !yield(adapters.Activity{Summary: "step " + strings.Repeat("x", 1000)}, nil) {
					return
				}
			}
		}
	}})
	m.runMax = 200_000
	m.totalMax = 10_000_000
	m.pauseGrace = 200 * time.Millisecond
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	if !eventHasCode(events, "OUTBOX_FULL_PAUSED") || events[len(events)-1].payload("outcome") != "failed" {
		t.Fatalf("events = %+v", events)
	}
	if m.outbox.Get(spec.RunID).UnackedBytes() >= 200_000+5_000 {
		t.Fatalf("unacked = %d", m.outbox.Get(spec.RunID).UnackedBytes())
	}
}

func TestR8TheRunLogStopsGrowingAtItsCap(t *testing.T) {
	m, folder, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil)
			for i := range 20000 {
				if err := rc.Output(process.Stdout, "line "+strings.Repeat("y", 200)); err != nil {
					t.Errorf("output %d: %v", i, err)
					return
				}
			}
			_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nDone\n"), 0o600)
			yield(adapters.Finished{Outcome: "succeeded"}, nil)
		}
	}))
	m.logMax = 100_000
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	info, err := os.Stat(folder.LogFile("ajrly", spec.RunID))
	if err != nil {
		t.Fatal(err)
	}
	if info.Size() >= 110_000 {
		t.Fatalf("log size %d", info.Size())
	}
	body, err := os.ReadFile(folder.LogFile("ajrly", spec.RunID))
	if err != nil || !strings.Contains(string(body), "log reached its limit") {
		t.Fatalf("log = %s %v", body, err)
	}
}

func TestR20APausedRunWithoutItsHandoffStaysPaused(t *testing.T) {
	paused := make(chan struct{})
	var once sync.Once
	m, _, _ := setup(t, &fakeAdapter{
		startFn: func(ctx context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
			return func(yield func(adapters.Event, error) bool) {
				if !yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil) {
					return
				}
				select {
				case <-paused:
					_ = os.WriteFile(filepath.Join(rc.Workdir, "work.ts"), []byte(""), 0o600)
				case <-ctx.Done():
				}
			}
		},
		pauseFn: func(string) error {
			once.Do(func() { close(paused) })
			return nil
		},
	})
	spec := spec()
	mustStart(t, m, spec)
	if _, err := m.Pause(t.Context(), spec.RunID); err != nil {
		t.Fatal(err)
	}
	waitRun(t, m, spec.RunID)
	events := readEvents(t, m, spec.RunID)
	if events[len(events)-1].Type != "paused" || !eventHasCode(events, "HANDOFF_MISSING") {
		t.Fatalf("events = %+v", events)
	}
	for _, event := range events {
		if event.Type == "error" && event.payload("code") == "HANDOFF_MISSING" && event.Payload["retryable"] != true {
			t.Fatal("the missing handoff was not retryable")
		}
	}
}

func TestR18AGroupRegisteredWhileAnotherIsStoppedIsEndedToo(t *testing.T) {
	var mu sync.Mutex
	var ended []int
	second := &fakeProc{on: func() {
		mu.Lock()
		ended = append(ended, 2)
		mu.Unlock()
	}}
	var register func(adapters.Stoppable)
	first := &fakeProc{on: func() {
		mu.Lock()
		ended = append(ended, 1)
		mu.Unlock()
		register(second)
	}}
	m, _, _ := setup(t, &fakeAdapter{startFn: func(_ context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
		register = rc.Register
		return func(yield func(adapters.Event, error) bool) {
			rc.Register(first)
			yield(nil, errStream("cleanup"))
		}
	}})
	spec := spec()
	mustStart(t, m, spec)
	waitRun(t, m, spec.RunID)
	if len(ended) != 2 {
		t.Fatalf("ended = %v", ended)
	}
}

type eventView struct {
	Type    string
	Seq     float64
	Payload map[string]any
}

func (e eventView) payload(key string) string {
	value, _ := e.Payload[key].(string)
	return value
}

type fakeAdapter struct {
	allow   []string
	startFn func(context.Context, adapters.RunSpec, adapters.RunContext) adapters.Stream
	sendFn  func(string, string) error
	pauseFn func(string) error
	stopFn  func(string) error
}

func (a *fakeAdapter) ID() string             { return "fake" }
func (a *fakeAdapter) Version() string        { return "1.0.0" }
func (a *fakeAdapter) EnvAllowlist() []string { return a.allow }
func (a *fakeAdapter) Detect(context.Context) adapters.Info {
	return adapters.Info{ID: "fake", Installed: true, Version: "1", SignedIn: true}
}
func (a *fakeAdapter) Start(ctx context.Context, spec adapters.RunSpec, rc adapters.RunContext) (adapters.Stream, error) {
	if a.startFn == nil {
		return nil, nil
	}
	return a.startFn(ctx, spec, rc), nil
}
func (a *fakeAdapter) Send(id, message string) error {
	if a.sendFn != nil {
		return a.sendFn(id, message)
	}
	return nil
}
func (a *fakeAdapter) Pause(id string) error {
	if a.pauseFn != nil {
		return a.pauseFn(id)
	}
	return nil
}
func (a *fakeAdapter) Stop(id string) error {
	if a.stopFn != nil {
		return a.stopFn(id)
	}
	return nil
}

type fakeProc struct {
	on  func()
	err error
}

func (p *fakeProc) Terminate(time.Duration) (process.ExitStatus, error) {
	if p.on != nil {
		p.on()
	}
	return process.ExitStatus{}, p.err
}

type streamError struct{ message string }

func (e streamError) Error() string { return e.message }

func errStream(message string) error { return streamError{message: message} }

type blockingStore struct {
	release <-chan struct{}
	value   string
}

func (blockingStore) Kind() keystore.Kind { return keystore.File }
func (b blockingStore) Get(context.Context, string) (string, bool, error) {
	<-b.release
	return b.value, true, nil
}
func (blockingStore) Set(context.Context, string, string) error { return nil }
func (blockingStore) Delete(context.Context, string) error      { return nil }

func script(fn func(adapters.RunContext) adapters.Stream) *fakeAdapter {
	return &fakeAdapter{startFn: func(_ context.Context, _ adapters.RunSpec, rc adapters.RunContext) adapters.Stream {
		if fn == nil {
			return success(rc)
		}
		return fn(rc)
	}}
}

func success(rc adapters.RunContext) adapters.Stream {
	return func(yield func(adapters.Event, error) bool) {
		yield(adapters.Started{Adapter: "fake", AdapterVersion: "1"}, nil)
		_ = os.WriteFile(filepath.Join(rc.Workdir, "HANDOFF.md"), []byte("# Handoff\n\nDone\n"), 0o600)
		yield(adapters.Finished{Outcome: "succeeded"}, nil)
	}
}

func setup(t *testing.T, adapter *fakeAdapter) (*Manager, *home.Folder, string) {
	t.Helper()
	return setupWithLogger(t, adapter, slog.New(slog.DiscardHandler))
}

func setupWithLogger(t *testing.T, adapter *fakeAdapter, logger *slog.Logger) (*Manager, *home.Folder, string) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("sandbox tests use a Unix shell and links")
	}
	root := t.TempDir()
	folder, err := home.Open(filepath.Join(root, "Diwan"))
	if err != nil {
		t.Fatal(err)
	}
	main := folder.MainClone("home", "ajrly")
	if err := os.MkdirAll(main, 0o750); err != nil {
		t.Fatal(err)
	}
	gittest.Git(t, main, "init", "--quiet")
	if err := os.WriteFile(filepath.Join(main, "README.md"), []byte("# Ajrly\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(main, "HANDOFF.md"), []byte("# Handoff\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	gittest.Git(t, main, "add", "--all")
	gittest.Git(t, main, "commit", "--quiet", "-m", "Initial commit")
	box, err := outbox.Open(folder.Outbox())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = box.Release() })
	mgr, err := New(Config{
		Env: runner.RunsEnv{
			Home: folder, Outbox: box, Secrets: keystore.NewFileStore(folder.KeyFolder()),
			Logger: logger, MachineName: "Test Machine", MaxConcurrency: 2,
			AuthorizeRun: func(context.Context, channel.RunSpec) error { return nil },
		},
		Adapters: []adapters.Adapter{adapter},
	})
	if err != nil {
		t.Fatal(err)
	}
	return mgr, folder, main
}

func spec() *channel.RunSpec {
	yes := true
	return &channel.RunSpec{
		RunID: uuid.NewString(), Adapter: "fake", ProviderAccountID: uuid.NewString(),
		Workspace: "home", Project: "ajrly", TaskKey: "AJR-142", Slug: "refund-rules",
		BaseBranch: "main", Prompt: "Add the refund rules.", Secrets: []channel.RunSecret{}, NewBranch: &yes,
	}
}

func mustStart(t *testing.T, m *Manager, spec *channel.RunSpec) {
	t.Helper()
	refusal, err := m.ReserveStart(t.Context(), spec)()
	if err != nil || refusal != nil {
		t.Fatalf("start %v %v", refusal, err)
	}
}

func waitRun(t *testing.T, m *Manager, id string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	if err := m.Wait(ctx, id); err != nil {
		t.Fatal(err)
	}
}

func waitUntil(t *testing.T, ready func() bool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if ready() {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("timed out waiting")
}

func readEvents(t *testing.T, m *Manager, id string) []eventView {
	t.Helper()
	run := m.outbox.Get(id)
	if run == nil {
		t.Fatal("no outbox")
	}
	return pending(t, run)
}

func pending(t *testing.T, run *outbox.Run) []eventView {
	t.Helper()
	var out []eventView
	for _, entry := range run.Pending(1000) {
		var body struct {
			Type    string         `json:"type"`
			Seq     float64        `json:"seq"`
			Payload map[string]any `json:"payload"`
		}
		if err := json.Unmarshal(entry.JSON, &body); err != nil {
			t.Fatal(err)
		}
		out = append(out, eventView{Type: body.Type, Seq: body.Seq, Payload: body.Payload})
	}
	return out
}

func eventHasCode(events []eventView, code string) bool {
	for _, event := range events {
		if event.Type == "error" && event.payload("code") == code {
			return true
		}
	}
	return false
}

func floatPtr(v float64) *float64 { return &v }

func TestDiscardWaitsUntilTheAgentStops(t *testing.T) {
	invoked, stopped := make(chan struct{}), make(chan struct{})
	m, _, _ := setup(t, &fakeAdapter{
		startFn: func(ctx context.Context, _ adapters.RunSpec, _ adapters.RunContext) adapters.Stream {
			return func(yield func(adapters.Event, error) bool) {
				close(invoked)
				defer close(stopped)
				<-ctx.Done()
				yield(adapters.Finished{Outcome: "cancelled"}, nil)
			}
		},
	})
	request := spec()
	mustStart(t, m, request)
	select {
	case <-invoked:
	case <-time.After(20 * time.Second):
		t.Fatal("agent never started")
	}
	done := make(chan error, 1)
	go func() { done <- m.Discard(t.Context(), request.RunID) }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(20 * time.Second):
		t.Fatal("Discard did not stop the agent")
	}
	select {
	case <-stopped:
	default:
		t.Fatal("Discard returned before the agent stopped")
	}
	if err := m.Discard(t.Context(), request.RunID); err != nil {
		t.Fatalf("discarding an ended run again: %v", err)
	}
}

func TestUsageOutboxPreservesUnknownEstimatedAndExactZero(t *testing.T) {
	m, _, _ := setup(t, script(nil))
	run := spec()
	box, err := m.outbox.Create(run.RunID, run.Project)
	if err != nil {
		t.Fatal(err)
	}
	holder := &active{box: box}
	for _, usage := range []adapters.Usage{{InputTokens: 2}, {CostUSD: floatPtr(0)}, {CostUSD: floatPtr(0), Exact: true}} {
		if err := m.emit(box, redactFor(nil), holder, usage); err != nil {
			t.Fatal(err)
		}
	}
	if err := box.Close(); err != nil {
		t.Fatal(err)
	}
	events := pending(t, box)
	if len(events) != 3 {
		t.Fatalf("expected three usage events, got %+v", events)
	}
	for i, want := range []any{nil, float64(0), float64(0)} {
		payload := events[i].Payload
		if price, exists := payload["costUsd"]; !exists || price != want || payload["exact"] != (i == 2) {
			t.Fatalf("event %d lost price or accuracy: %v", i, payload)
		}
	}
}

func TestStopBeforeAuthorizationDoesNotLaunchOrAskForConsent(t *testing.T) {
	m, _, _ := setup(t, script(nil))
	m.authorize = func(context.Context, channel.RunSpec) error {
		t.Fatal("cancelled attempt asked for consent")
		return nil
	}
	run := spec()
	work := m.ReserveStart(t.Context(), run)
	if detail, err := m.Stop(t.Context(), run.RunID); detail != nil || err != nil {
		t.Fatalf("Stop before authorization: %v, %v", detail, err)
	}
	if detail, err := work(); detail != nil || err != nil {
		t.Fatalf("cancelled start: %v, %v", detail, err)
	}
	events := readEvents(t, m, run.RunID)
	if len(events) != 1 || events[0].Type != "finished" || events[0].payload("outcome") != "cancelled" {
		t.Fatalf("expected only a cancellation, got %+v", events)
	}
}

func TestControlWhileAuthorizing(t *testing.T) {
	for _, action := range []string{"stop", "pause"} {
		t.Run(action, func(t *testing.T) {
			checkPendingConsent(t, action)
		})
	}
}

func checkPendingConsent(t *testing.T, action string) {
	t.Helper()
	var launches atomic.Int32
	m, _, _ := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		launches.Add(1)
		return success(rc)
	}))
	entered := make(chan struct{})
	release := make(chan struct{})
	unblock := sync.OnceFunc(func() { close(release) })
	t.Cleanup(unblock)
	m.authorize = func(context.Context, channel.RunSpec) error {
		close(entered)
		<-release
		return nil // A delayed Yes cannot overrule a later Stop or Pause.
	}
	run := spec()
	work := m.ReserveStart(t.Context(), run)
	done := make(chan struct{})
	go func() {
		defer close(done)
		if detail, err := work(); detail != nil || err != nil {
			t.Errorf("start result: %v %v", detail, err)
		}
	}()
	select {
	case <-entered:
	case <-time.After(5 * time.Second):
		t.Fatal("authorization did not begin")
	}
	control, kind, field, want := m.Stop, "finished", "outcome", "cancelled"
	if action == "pause" {
		control, kind, field, want = m.Pause, "paused", "reason", "requested"
	}
	if detail, err := control(t.Context(), run.RunID); detail != nil || err != nil {
		t.Fatalf("%s while authorizing: %v %v", action, detail, err)
	}
	unblock()
	<-done
	events := readEvents(t, m, run.RunID)
	if launches.Load() != 0 || len(events) != 1 || events[0].Type != kind || events[0].payload(field) != want {
		t.Fatalf("%d launches, events %+v", launches.Load(), events)
	}
	if action == "pause" {
		resumeBeforeCheckout(t, m, run)
	}
}

func resumeBeforeCheckout(t *testing.T, m *Manager, prior *channel.RunSpec) {
	t.Helper()
	next := *prior
	next.RunID = uuid.NewString()
	create := true
	next.NewBranch = &create
	var checked atomic.Bool
	m.authorize = func(_ context.Context, s channel.RunSpec) error {
		checked.Store(s.RunID == next.RunID)
		return nil
	}
	mustStart(t, m, &next)
	waitRun(t, m, next.RunID)
	events := readEvents(t, m, next.RunID)
	if !checked.Load() || len(events) < 2 || events[len(events)-1].payload("outcome") != "succeeded" {
		t.Fatalf("attempt missing new consent or checkout: %v", events)
	}
}

func TestMissingDeviceAuthorizationCannotReachAnAdapter(t *testing.T) {
	m, _, _ := setup(t, script(nil))
	m.authorize = nil
	run := spec()
	detail, err := m.ReserveStart(t.Context(), run)()
	if err != nil || detail == nil || detail.Code != "authorization_required" || m.outbox.Get(run.RunID) != nil {
		t.Fatalf("missing consent accepted: %v, %v", detail, err)
	}
}

func TestAuthorizationRejectsAChangedDestination(t *testing.T) {
	m, _, repo := setup(t, script(nil))
	link := filepath.Join(t.TempDir(), "selected")
	if err := os.Symlink(repo, link); err != nil {
		t.Fatal(err)
	}
	canonical, err := filepath.EvalSymlinks(repo)
	if err != nil {
		t.Fatal(err)
	}
	m.authorize = func(_ context.Context, request channel.RunSpec) error {
		if request.Folder == nil || *request.Folder != canonical {
			t.Fatalf("authorizer did not see canonical folder: %+v", request.Folder)
		}
		if err := os.Remove(link); err != nil {
			t.Fatal(err)
		}
		return os.Symlink(t.TempDir(), link)
	}
	run := spec()
	run.Folder = &link
	detail, err := m.ReserveStart(t.Context(), run)()
	if err != nil || detail == nil || detail.Code != "authorization_required" || m.outbox.Get(run.RunID) != nil {
		t.Fatalf("changed folder was not denied: %v, %v", detail, err)
	}
}
