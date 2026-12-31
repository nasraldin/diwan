//go:build darwin

package service

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLaunchdStartsStopsAndRestartsAnIsolatedAgent(t *testing.T) {
	root := t.TempDir()
	t.Setenv("DIWAN_NODE_ROOT", root)
	// launchd throttles a service restarted shortly after it initially starts.
	ctx, cancel := context.WithTimeout(t.Context(), 45*time.Second)
	defer cancel()
	installation, err := Here()
	if err != nil {
		t.Fatal(err)
	}
	manager := installation.manager
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := manager.uninstall(ctx); err != nil && !errors.Is(err, errNotInstalled) {
			t.Errorf("remove isolated agent: %v", err)
		}
	})
	if err := manager.start(ctx); !errors.Is(err, errNotInstalled) {
		t.Fatalf("start before installation: %v", err)
	}

	files := openAgentTestFiles(t, root)
	starts := filepath.Join(root, "starts")
	const agent = `trap 'exit 0' TERM
printf '%s\n' "$$" >> "$1"
while :; do sleep 0.1; done`
	if err := files.WriteFile("agent.sh", []byte(agent), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := manager.install(ctx, Definition{
		Executable: "/bin/sh",
		Args:       []string{filepath.Join(root, "agent.sh"), starts},
		OutputLog:  filepath.Join(root, "agent.log"),
	}); err != nil {
		t.Fatal(err)
	}
	if err := waitState(ctx, manager, StateRunning); err != nil {
		t.Fatal(err)
	}
	waitForAgentStarts(t, ctx, files, 1)

	if err := manager.stop(ctx); err != nil {
		t.Fatal(err)
	}
	expectAgentState(t, ctx, manager, StateStopped)
	if err := manager.start(ctx); err != nil {
		t.Fatal(err)
	}
	observed := waitForAgentStarts(t, ctx, files, 2)
	if observed[0] == observed[1] {
		t.Fatal("launchd did not start a new process")
	}
	if err := manager.stop(ctx); err != nil {
		t.Fatal(err)
	}
	if err := manager.uninstall(ctx); err != nil {
		t.Fatal(err)
	}
	expectAgentState(t, ctx, manager, StateNotInstalled)
}

func openAgentTestFiles(t *testing.T, root string) *os.Root {
	t.Helper()
	files, err := os.OpenRoot(root)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = files.Close() })
	t.Cleanup(func() {
		if t.Failed() {
			output, _ := files.ReadFile("agent.log")
			t.Logf("isolated launchd process output: %s", output)
		}
	})
	return files
}

func expectAgentState(t *testing.T, ctx context.Context, manager manager, want State) {
	t.Helper()
	if state, err := manager.state(ctx); err != nil || state != want {
		t.Fatalf("state %q, want %q: %v", state, want, err)
	}
}

func waitForAgentStarts(t *testing.T, ctx context.Context, files *os.Root, count int) []string {
	t.Helper()
	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()
	for {
		data, err := files.ReadFile("starts")
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			t.Fatal(err)
		}
		starts := strings.Fields(string(data))
		if len(starts) == count {
			return starts
		}
		if len(starts) > count {
			t.Fatalf("launchd started the agent %d times, want %d", len(starts), count)
		}
		select {
		case <-ctx.Done():
			t.Fatalf("launchd started the agent %d times, want %d: %v", len(starts), count, ctx.Err())
		case <-ticker.C:
		}
	}
}

// Simulate a stopped job whose label is still reserved after bootout returns.
// An unexpected lookup error must never count as proof of removal.
func TestLaunchdUninstallChecksRegistration(t *testing.T) {
	const script = `#!/bin/sh
case "$1 $2" in
	"print gui/"*/*)
		[ -f "$PLIST" ] || exit 1
		[ "$CASE" = absent ] && exit 113
		[ -f "$PLIST.bootout" ] || exit 0
		[ "$CASE" = denied ] && exit 0
		[ "$CASE" = unknown ] && exit 1
		[ -f "$PLIST.pending" ] && exit 113
		: > "$PLIST.pending"
		;;
	"print gui/"*) exit 0 ;;
	"bootout "*)
		[ ! -f "$PLIST.bootout" ] || exit 1
		: > "$PLIST.bootout"
		[ "$CASE" != absent ] || exit 3
		[ "$CASE" != denied ] || exit 5
		;;
	*) exit 1 ;;
esac
`
	for _, tc := range []struct {
		scenario    string
		wantFailure bool
	}{
		{"pending", false},
		{"denied", true},
		{"absent", false},
		{"unknown", true},
	} {
		t.Run(tc.scenario, func(t *testing.T) {
			root := t.TempDir()
			t.Setenv("DIWAN_NODE_ROOT", root)
			t.Setenv("PATH", root)
			t.Setenv("CASE", tc.scenario)
			agent := &launchd{plist: filepath.Join(root, "agent.plist")}
			t.Setenv("PLIST", agent.plist)
			if err := writeFile(filepath.Join(root, "launchctl"), []byte(script), 0o700); err != nil {
				t.Fatal(err)
			}
			if err := writeFile(agent.plist, []byte("test"), 0o600); err != nil {
				t.Fatal(err)
			}
			ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
			defer cancel()
			err := agent.uninstall(ctx)
			if (err != nil) != tc.wantFailure || exists(agent.plist) != tc.wantFailure {
				t.Fatalf("uninstall returned %v, plist retained %v", err, exists(agent.plist))
			}
			if tc.scenario == "pending" && !exists(agent.plist+".pending") {
				t.Fatal("uninstall did not wait for launchd to release the label")
			}
		})
	}
}
