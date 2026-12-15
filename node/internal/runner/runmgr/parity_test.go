package runmgr

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/runner/git/gittest"
	"node/internal/runner/outbox"
)

// Keep producing even after the manager asks for a pause. A blocked adapter
// must not hold up the stop deadline or allow another batch into the outbox.
func TestR8OutboxStopsAnUncooperativeAdapter(t *testing.T) {
	for _, mode := range []string{"ignored", "blocked", "silent"} {
		t.Run(mode, func(t *testing.T) {
			checkCap(t, mode)
		})
	}
}

func TestCheckpointRejectsSettingsChangedDuringGit(t *testing.T) {
	m, _, main := setup(t, script(nil))
	change := "'" + gittest.Real(t) + "' -C '" + main + "' config filter.late.clean cat"
	gittest.PathFirst(t, gittest.BeforeCall(t, "--porcelain=v1", change))
	run := spec()
	mustStart(t, m, run)
	waitRun(t, m, run.RunID)
	events := readEvents(t, m, run.RunID)
	if !eventHasCode(events, "GIT_CHANGED") || events[len(events)-1].payload("outcome") != "failed" {
		t.Fatal("expected a failed run after the settings change")
	}
	for _, e := range events {
		if e.Type == "checkpoint" || (e.payload("code") == "GIT_CHANGED" && e.Payload["retryable"] != false) {
			t.Fatal("unsafe checkpoint or retry")
		}
	}
}

// Use the TypeScript suite's 1,000 and 4,000 event samples and 300 KB limit.
// The adapter waits for each batch to reach disk before acknowledging it.
func TestR16AcknowledgedEventsDoNotAccumulateOnTheHeap(t *testing.T) {
	run := spec()
	var m *Manager
	var before, after runtime.MemStats
	ctx, cancel := context.WithTimeout(t.Context(), 120*time.Second)
	defer cancel()
	adapter := script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			box := m.outbox.Get(run.RunID)
			if !sampleBatches(ctx, box, yield, &before, &after) {
				return
			}
			success(rc)(yield)
		}
	})
	m, _, _ = setup(t, adapter)
	mustStart(t, m, run)
	if err := m.Wait(ctx, run.RunID); err != nil {
		t.Fatal(err)
	}
	events := readEvents(t, m, run.RunID)
	if len(events) == 0 || events[len(events)-1].payload("outcome") != "succeeded" {
		t.Fatal("long run did not finish successfully")
	}
	if before.HeapAlloc == 0 || after.HeapAlloc == 0 || after.HeapAlloc >= before.HeapAlloc+300000 {
		t.Fatalf("heap after 1000 and 4000 events: %d, %d", before.HeapAlloc, after.HeapAlloc)
	}
}

func acknowledgeBatch(ctx context.Context, box *outbox.Run, count int64) error {
	for box.NextSeq() < count {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Millisecond):
		}
	}
	box.Flushed()
	return box.Ack(count - 1)
}

func checkCap(t *testing.T, mode string) {
	t.Helper()
	release := make(chan struct{})
	t.Cleanup(func() { close(release) })
	stopped := make(chan struct{}, 1)
	paused := make(chan struct{}, 1)
	adapter := &fakeAdapter{
		startFn: func(context.Context, adapters.RunSpec, adapters.RunContext) adapters.Stream {
			return func(yield func(adapters.Event, error) bool) {
				for yield(adapters.Activity{Summary: strings.Repeat("x", 1000)}, nil) {
					if mode == "silent" {
						<-release
						return
					}
				}
			}
		},
		pauseFn: func(string) error {
			paused <- struct{}{}
			if mode == "blocked" {
				<-release
			}
			return nil
		},
		stopFn: func(string) error { stopped <- struct{}{}; return nil },
	}
	m, _, _ := setup(t, adapter)
	m.runMax = 900
	m.closeWait = 200 * time.Millisecond
	m.pauseGrace = 200 * time.Millisecond
	run := spec()
	mustStart(t, m, run)
	waitRun(t, m, run.RunID)
	waitUntil(t, func() bool { return len(paused) == 1 && len(stopped) == 1 })
	events := readEvents(t, m, run.RunID)
	if !eventHasCode(events, "OUTBOX_FULL") || events[len(events)-1].payload("outcome") != "failed" {
		t.Fatal("outbox did not fail the run")
	}
	if got := m.outbox.Get(run.RunID).UnackedBytes(); got >= m.runMax+5000 {
		t.Fatalf("unacknowledged bytes = %d", got)
	}
}

func sampleBatches(ctx context.Context, box *outbox.Run, yield func(adapters.Event, error) bool, before, after *runtime.MemStats) bool {
	for batch := 1; batch <= 8; batch++ {
		for range 500 {
			if !yield(adapters.Activity{Summary: "step"}, nil) {
				return false
			}
		}
		if err := acknowledgeBatch(ctx, box, int64(batch*500)); err != nil {
			yield(nil, err)
			return false
		}
		runtime.GC()
		switch batch {
		case 2:
			runtime.ReadMemStats(before)
		case 8:
			runtime.ReadMemStats(after)
		}
	}
	return true
}

// The test owns both temporary repositories. Only the run manager may checkpoint.
func TestCheckpointHonoursSandboxBoundaries(t *testing.T) {
	for _, mode := range []string{"redirect", "filter", "hooks", "environment"} {
		t.Run(mode, func(t *testing.T) { checkSandboxCheckpoint(t, mode) })
	}
}

func checkSandboxCheckpoint(t *testing.T, mode string) {
	t.Helper()
	ready := make(chan string, 1)
	proceed := make(chan struct{})
	release := sync.OnceFunc(func() { close(proceed) })
	t.Cleanup(release)
	m, _, main := setup(t, script(func(rc adapters.RunContext) adapters.Stream {
		return func(yield func(adapters.Event, error) bool) {
			ready <- rc.Workdir
			<-proceed
			success(rc)(yield)
		}
	}))
	dir := t.TempDir()
	marker := filepath.Join(dir, "called")
	probe := filepath.Join(dir, "probe")
	gittest.WriteExecutable(t, probe, "#!/bin/sh\n: > '"+marker+"'\n")
	if mode == "environment" {
		t.Setenv("APP_TEST_RUNNER_ONLY", "test")
		gittest.WriteExecutable(t, filepath.Join(dir, "git"), "#!/bin/sh\nif [ -n \"$APP_TEST_RUNNER_ONLY\" ] || [ \"$GIT_CONFIG_NOSYSTEM\" != 1 ]; then : > '"+marker+"'; fi\nexec '"+gittest.Real(t)+"' \"$@\"\n")
		gittest.PathFirst(t, dir)
	}
	run := spec()
	mustStart(t, m, run)
	var tree string
	select {
	case tree = <-ready:
	case <-time.After(10 * time.Second):
		t.Fatal("adapter did not start")
	}
	want := configureCheckpointFixture(t, mode, main, tree, dir, probe)
	release()
	waitRun(t, m, run.RunID)
	if _, err := os.Stat(marker); !os.IsNotExist(err) {
		t.Fatal("unexpected Git helper invocation or inherited environment")
	}
	events := readEvents(t, m, run.RunID)
	if len(events) == 0 {
		t.Fatal("missing events")
	}
	outcome := events[len(events)-1].payload("outcome")
	if want == "" {
		if len(events) < 2 || outcome != "succeeded" || events[len(events)-2].Type != "checkpoint" {
			t.Fatal("missing safe checkpoint")
		}
		return
	}
	if outcome != "failed" || !eventHasCode(events, want) {
		t.Fatalf("expected %s", want)
	}
	for _, e := range events {
		if e.Type == "checkpoint" {
			t.Fatal("unsafe checkpoint")
		}
	}
}

func configureCheckpointFixture(t *testing.T, mode, main, tree, dir, probe string) string {
	t.Helper()
	switch mode {
	case "redirect":
		gittest.Git(t, dir, "init", "--quiet")
		gittest.Git(t, dir, "config", "core.fsmonitor", probe)
		if err := os.WriteFile(filepath.Join(tree, ".git"), []byte("gitdir: "+filepath.Join(dir, ".git")+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		return "GIT_REFUSED"
	case "filter":
		gittest.Git(t, main, "config", "extensions.worktreeConfig", "true")
		gittest.Git(t, tree, "config", "--worktree", "filter.fixture.clean", probe)
		if err := os.WriteFile(filepath.Join(tree, ".gitattributes"), []byte("HANDOFF.md filter=fixture\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		return "CHECKPOINT_FAILED"
	case "hooks":
		gittest.Git(t, main, "config", "core.hooksPath", dir)
		gittest.Git(t, main, "config", "diff.external", probe)
		gittest.Git(t, main, "config", "diff.fixture.textconv", probe)
		if err := os.WriteFile(filepath.Join(tree, ".gitattributes"), []byte("HANDOFF.md diff=fixture\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		for _, name := range []string{"pre-commit", "prepare-commit-msg", "post-commit", "post-index-change"} {
			gittest.WriteExecutable(t, filepath.Join(dir, name), "#!/bin/sh\nexec '"+probe+"'\n")
		}
	}
	return ""
}
