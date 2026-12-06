package e2e

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/runner/home"
)

var (
	buildOnce sync.Once
	builtDir  string
	builtPath string
	buildErr  error
)

const subprocessCoverageDir = "APP_TEST_SUBPROCESS_COVERDIR"

// appnode builds the node's command once and returns its path.
func appnode(t *testing.T) string {
	t.Helper()
	buildOnce.Do(func() {
		builtDir, buildErr = os.MkdirTemp("", "runner-e2e-")
		if buildErr != nil {
			return
		}
		builtPath = filepath.Join(builtDir, "appnode")
		args := []string{"build", "-o", builtPath}
		if os.Getenv(subprocessCoverageDir) != "" {
			args = append(args, "-cover")
		}
		cmd := command(context.Background(), "go", append(args, "./cmd/appnode")...)
		cmd.Dir = "../../.." // the node module's root
		if out, err := cmd.CombinedOutput(); err != nil {
			buildErr = errors.New("go build failed: " + err.Error() + "\n" + string(out))
		}
	})
	if buildErr != nil {
		t.Fatal(buildErr)
	}
	return builtPath
}

func removeBuilt() {
	if builtDir != "" {
		_ = os.RemoveAll(builtDir)
	}
}

// Keep child-process coverage separate from the Go test executable's own counters.
func runnerCLI(ctx context.Context, t *testing.T, args ...string) *exec.Cmd {
	t.Helper()
	cmd := command(ctx, appnode(t), args...)
	if dir := os.Getenv(subprocessCoverageDir); dir != "" {
		cmd.Env = append(cmd.Environ(), "GOCOVERDIR="+dir)
	}
	return cmd
}

// runCLI runs the command and returns its output and exit code.
func runCLI(t *testing.T, args ...string) (stdout, stderr string, code int) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Minute)
	defer cancel()
	var out, errOut bytes.Buffer
	cmd := runnerCLI(ctx, t, args...)
	cmd.Stdout, cmd.Stderr = &out, &errOut
	err := cmd.Run()
	var exit *exec.ExitError
	switch {
	case err == nil:
	case errors.As(err, &exit):
		code = exit.ExitCode()
	default:
		t.Fatal(err)
	}
	return out.String(), errOut.String(), code
}

// Acceptance: "enrolment works from CLI" (DIW-961): the node's own command enrols a machine
// with a real server on a real database, and then keeps it connected.
func TestEnrolmentWorksFromTheCommandLineAndTheMachineThenConnects(t *testing.T) {
	pool, dsn := database(t)
	server := startServer(t, dsn, freePort(t))
	token := mintToken(t, pool)
	folder := filepath.Join(t.TempDir(), "Home")

	stdout, stderr, code := runCLI(t, "runner", "enroll", "--server", server.URL, "--token", token,
		"--home", folder, "--name", "CliBox", "--key-store", "file")
	if code != 0 || !strings.HasPrefix(stdout, "Enrolled CliBox (") {
		t.Fatalf("enrol exited %d: %q %q", code, stdout, stderr)
	}
	if strings.Contains(stdout+stderr, token) {
		t.Error("the enrolment token was printed")
	}
	runnerID := checkEnrolled(t, pool, folder, stdout)

	// The same folder cannot be enrolled twice, and a used token is refused.
	if _, stderr, code := runCLI(t, "runner", "enroll", "--server", server.URL, "--token", mintToken(t, pool), "--home", folder, "--key-store", "file"); code != 1 || !strings.Contains(stderr, "already belongs to runner "+runnerID) {
		t.Errorf("second enrol in the folder: %d %q", code, stderr)
	}
	if _, stderr, code := runCLI(t, "runner", "enroll", "--server", server.URL, "--token", token,
		"--home", filepath.Join(t.TempDir(), "Other"), "--key-store", "file"); code != 1 || !strings.Contains(stderr, "enrollment_invalid") {
		t.Errorf("used token: %d %q", code, stderr)
	}

	startAndStop(t, pool, folder, runnerID, token)
}

// checkEnrolled expects the server to have the runner and the folder its machine.json and one
// private key file, and returns the runner's ID.
func checkEnrolled(t *testing.T, pool *pgxpool.Pool, folder, stdout string) string {
	t.Helper()
	var runnerID, state string
	if err := pool.QueryRow(t.Context(), `SELECT id, state FROM runners WHERE name = 'CliBox'`).Scan(&runnerID, &state); err != nil {
		t.Fatalf("the server has no such runner: %v", err)
	}
	if !strings.Contains(stdout, runnerID) || state != "offline" {
		t.Errorf("runner %s is %s; output %q", runnerID, state, stdout)
	}
	opened, err := home.Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	machine, err := opened.ReadMachine()
	if err != nil || machine == nil || machine.RunnerID != runnerID || machine.KeyStore != "file" {
		t.Fatalf("machine.json = %+v, %v", machine, err)
	}
	keys, _ := filepath.Glob(filepath.Join(opened.KeyFolder(), "*", "*"))
	if len(keys) != 1 {
		t.Fatalf("key files = %v", keys)
	}
	if info, err := os.Stat(keys[0]); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("key file mode = %v, %v", info, err)
	}
	return runnerID
}

// startAndStop runs `runner start`, waits for the server to see the runner online, ends it with
// a stop signal and expects a clean exit and an offline runner.
func startAndStop(t *testing.T, pool *pgxpool.Pool, folder, runnerID, token string) {
	t.Helper()
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	var logs syncWriter
	cmd := runnerCLI(ctx, t, "runner", "start", "--home", folder, "--log-level", "debug")
	cmd.Stderr = &logs
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	exited := make(chan error, 1)
	go func() { exited <- cmd.Wait() }()
	until(t, "the runner online", patience, func() bool { return runnerState(t, pool, runnerID) == "online" })
	checkScanned(t, pool, runnerID)
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-exited:
		if err != nil {
			t.Errorf("runner start ended with %v; log:\n%s", err, logs.String())
		}
	case <-time.After(patience):
		t.Fatalf("runner start did not end after SIGTERM; log:\n%s", logs.String())
	}
	until(t, "the server to see it offline", patience, func() bool { return runnerState(t, pool, runnerID) == "offline" })
	if strings.Contains(logs.String(), token) {
		t.Error("the token is in the runner's log")
	}
}

// checkScanned expects the server to hold the tools the runner's own scan found on this machine:
// every tool in the table, installed or not, and Git among them, since the tests need it.
func checkScanned(t *testing.T, pool *pgxpool.Pool, runnerID string) {
	t.Helper()
	var text string
	if err := pool.QueryRow(t.Context(), `SELECT tools::text FROM runners WHERE id = $1`, runnerID).Scan(&text); err != nil {
		t.Fatal(err)
	}
	var tools []struct{ Name, Status string }
	if err := json.Unmarshal([]byte(text), &tools); err != nil {
		t.Fatalf("the runner's tools are %q: %v", text, err)
	}
	names := map[string]string{}
	for _, tool := range tools {
		names[tool.Name] = tool.Status
	}
	if len(tools) != 12 || names["git"] == "" || names["git"] == "missing" {
		t.Errorf("the runner's tools are %v", tools)
	}
}

func TestStartWithoutAnEnrolmentSaysSoAndFails(t *testing.T) {
	_, stderr, code := runCLI(t, "runner", "start", "--home", filepath.Join(t.TempDir(), "Home"))
	if code != 1 || !strings.Contains(stderr, "no enrolled runner") {
		t.Errorf("exit %d: %q", code, stderr)
	}
}

func TestAnInsecureServerIsRefusedFromTheCommandLineBeforeAnythingIsCreated(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "Home")
	_, stderr, code := runCLI(t, "runner", "enroll", "--server", "http://203.0.113.5:4310",
		"--token", "dwe_"+strings.Repeat("a", 43), "--home", folder, "--key-store", "file")
	if code != 1 || !strings.Contains(stderr, "can’t be used") {
		t.Errorf("exit %d: %q", code, stderr)
	}
	if _, err := os.Stat(folder); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the home folder was created: %v", err)
	}
}

// syncWriter is a log buffer two goroutines may use.
type syncWriter struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (w *syncWriter) Write(p []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.b.Write(p)
}

func (w *syncWriter) String() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.b.String()
}
