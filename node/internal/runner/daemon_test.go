package runner

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"golang.org/x/net/websocket"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/runner/home"
	"node/internal/runner/identity"
	"node/internal/runner/keystore"
)

// server is a stand-in for the server's runner channel: challenge, welcome, then a script.
type server struct {
	URL      string
	runnerID string

	mu       sync.Mutex
	received []map[string]any
	// onMessage runs for every message the runner sends.
	onMessage func(ws *websocket.Conn, message map[string]any)
}

func newServer(t *testing.T) *server {
	t.Helper()
	s := &server{runnerID: uuid.NewString()}
	httpServer := httptest.NewServer(websocket.Server{
		Handshake: func(*websocket.Config, *http.Request) error { return nil },
		Handler: func(ws *websocket.Conn) {
			_ = websocket.JSON.Send(ws, map[string]any{"kind": "challenge", "nonce": strings.Repeat("n", 43)})
			for {
				var message map[string]any
				if err := websocket.JSON.Receive(ws, &message); err != nil {
					return
				}
				s.mu.Lock()
				s.received = append(s.received, message)
				s.mu.Unlock()
				if message["kind"] == "auth" {
					_ = websocket.JSON.Send(ws, map[string]any{"kind": "welcome", "runnerId": s.runnerID, "heartbeatSeconds": 15})
				}
				if s.onMessage != nil {
					s.onMessage(ws, message)
				}
			}
		},
	})
	t.Cleanup(httpServer.Close)
	s.URL = httpServer.URL
	return s
}

func (s *server) messages(kind string) []map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []map[string]any
	for _, m := range s.received {
		if m["kind"] == kind {
			out = append(out, m)
		}
	}
	return out
}

// resultCodes maps each command ID to the error code of its result ("" for success).
func resultCodes(s *server) map[string]string {
	codes := map[string]string{}
	for _, result := range s.messages("command.result") {
		code := ""
		if detail, ok := result["error"].(map[string]any); ok {
			code, _ = detail["code"].(string)
		}
		codes[result["commandId"].(string)] = code
	}
	return codes
}

func eventually(t *testing.T, what string, condition func() bool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if condition() {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

// enrolled is an enrolled machine's home folder, as Enroll leaves it, for a server at serverURL.
type enrolled struct {
	folder string
	stores *KeyStores
	keys   identity.KeyPair
	runner string
}

func enrolMachine(t *testing.T, serverURL, runnerID string) enrolled {
	t.Helper()
	folder, err := home.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	e := enrolled{folder: folder.Root, stores: fileStores(t), runner: runnerID}
	if e.keys, err = identity.NewKeyPair(); err != nil {
		t.Fatal(err)
	}
	if err := identity.Store(context.Background(), e.stores.Identity, e.keys.KeyID, e.keys.Private); err != nil {
		t.Fatal(err)
	}
	err = folder.WriteMachine(home.Machine{
		Version: 1, RunnerID: runnerID, Name: "MacBook", ServerURL: serverURL,
		KeyStore: keystore.File, KeyID: e.keys.KeyID, EnrolledAt: "2026-11-23T10:00:00Z",
	})
	if err != nil {
		t.Fatal(err)
	}
	return e
}

func (e enrolled) options() Options {
	return Options{
		AuthorizeRun: func(context.Context, channel.RunSpec) error { return nil }, Version: "1.2.3", Home: e.folder, KeyStores: e.stores, Tailnet: noTailnet,
		MinBackoff: 10 * time.Millisecond, MaxBackoff: 40 * time.Millisecond,
	}
}

func start(t *testing.T, opts Options) *Daemon {
	t.Helper()
	d, err := Start(context.Background(), opts)
	if err != nil {
		t.Fatalf("Start: %v", err)
	}
	t.Cleanup(func() { _ = d.Stop(context.Background()) })
	return d
}

func TestStartRefusesAHomeFolderThatIsNotEnrolled(t *testing.T) {
	_, err := Start(context.Background(), Options{Home: t.TempDir(), KeyStores: fileStores(t), Tailnet: noTailnet})
	if err == nil || !strings.Contains(err.Error(), "no enrolled runner") {
		t.Fatalf("err = %v", err)
	}
}

func TestStartRefusesAMissingKey(t *testing.T) {
	e := enrolMachine(t, "http://127.0.0.1:1", uuid.NewString())
	opts := e.options()
	opts.KeyStores = fileStores(t) // a store that never had the key
	if _, err := Start(context.Background(), opts); err == nil {
		t.Fatal("started without the machine's key")
	}
}

func TestStartChecksTheServerAddressAgainInCaseMachineJSONWasEdited(t *testing.T) {
	e := enrolMachine(t, "http://203.0.113.5:4310", uuid.NewString())
	_, err := Start(context.Background(), e.options())
	if err == nil || !strings.Contains(err.Error(), "can’t be used") {
		t.Fatalf("err = %v", err)
	}
}

func TestStartRefusesAConcurrencyTheServerWouldRefuse(t *testing.T) {
	e := enrolMachine(t, "http://127.0.0.1:1", uuid.NewString())
	for _, n := range []int{-1, 65} {
		opts := e.options()
		opts.MaxConcurrency = n
		if _, err := Start(context.Background(), opts); err == nil {
			t.Errorf("MaxConcurrency %d was accepted", n)
		}
	}
}

func TestADaemonWithNoAdaptersSaysSoAndRefusesWhatItCannotDo(t *testing.T) {
	s := newServer(t)
	runID, startID, stopID, scanID := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	s.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] != "hello" {
			return
		}
		_ = websocket.JSON.Send(ws, map[string]any{"kind": "run.start", "commandId": startID, "spec": map[string]any{
			"runId": runID, "adapter": "claude-code", "providerAccountId": uuid.NewString(),
			"workspace": "acme", "project": "web", "taskKey": "DIW-12", "slug": "fix-it",
			"baseBranch": "main", "prompt": "do it", "secrets": []any{}, "folder": nil,
		}})
		_ = websocket.JSON.Send(ws, map[string]any{"kind": "run.stop", "commandId": stopID, "runId": runID})
		_ = websocket.JSON.Send(ws, map[string]any{"kind": "scan.request", "commandId": scanID})
	}
	e := enrolMachine(t, s.URL, s.runnerID)
	d := start(t, e.options())

	eventually(t, "three results", func() bool { return len(s.messages("command.result")) == 3 })

	// The signature is the machine's: it verifies with the public half of the enrolled key.
	auth := s.messages("auth")[0]
	signature, _ := base64.RawURLEncoding.DecodeString(auth["signature"].(string))
	text := channel.RunnerConnectMessage(s.runnerID, strings.Repeat("n", 43))
	if auth["runnerId"] != s.runnerID || !ed25519.Verify(e.keys.Private.Public().(ed25519.PublicKey), []byte(text), signature) {
		t.Errorf("auth = %v", auth)
	}
	hello := s.messages("hello")[0]
	if hello["name"] != "MacBook" || hello["os"] != CurrentOS() || hello["homeFolder"] != d.Home.Root ||
		hello["maxConcurrency"] != float64(DefaultMaxConcurrency) || hello["runnerVersion"] != "1.2.3" {
		t.Errorf("hello = %v", hello)
	}
	for _, field := range []string{"tools", "adapters", "activeRuns"} {
		if list, ok := hello[field].([]any); !ok || len(list) != 0 {
			t.Errorf("hello.%s = %#v", field, hello[field])
		}
	}
	if codes := resultCodes(s); codes[startID] != "unknown_adapter" || codes[stopID] != "unknown_run" || codes[scanID] != "" {
		t.Errorf("results = %v", codes)
	}
	if len(s.messages("scan")) != 1 {
		t.Errorf("scans sent = %d", len(s.messages("scan")))
	}
}

// runs is a scripted Runs that records what the daemon asked.
type runs struct {
	mu        sync.Mutex
	calls     []string
	env       RunsEnv
	active    []string
	leak      string
	startSpec *channel.RunSpec
}

func (r *runs) note(call string) {
	r.mu.Lock()
	r.calls = append(r.calls, call)
	r.mu.Unlock()
}

func (r *runs) seen() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]string(nil), r.calls...)
}

func (r *runs) Recover(context.Context) error { r.note("recover"); return nil }
func (r *runs) Adapters() []*domainv1.RunnerAdapter {
	return []*domainv1.RunnerAdapter{{Id: "claude-code", Version: "1.0.0"}}
}
func (r *runs) ActiveRuns() []string { return r.active }
func (r *runs) ReserveStart(_ context.Context, spec *channel.RunSpec) channel.PendingCommand {
	return func() (*channel.RunnerCommandError, error) {
		r.note("start")
		r.startSpec = spec
		return &channel.RunnerCommandError{Code: "adapter_failed", Message: "401 for key " + r.leak}, nil
	}
}
func (r *runs) Send(_ context.Context, id, message string) (*channel.RunnerCommandError, error) {
	r.note("send " + id + " " + message)
	return nil, nil
}
func (r *runs) Pause(_ context.Context, id string) (*channel.RunnerCommandError, error) {
	r.note("pause " + id)
	return nil, nil
}
func (r *runs) Stop(_ context.Context, id string) (*channel.RunnerCommandError, error) {
	r.note("stop " + id)
	return nil, errors.New("it broke on " + r.leak)
}
func (r *runs) Discard(_ context.Context, id string) error { r.note("discard " + id); return nil }
func (r *runs) Redact(text string) string                  { return strings.ReplaceAll(text, r.leak, "[redacted]") }
func (r *runs) Shutdown(context.Context) error             { r.note("shutdown"); return nil }

func TestARunManagerIsRecoveredFirstGetsTheCommandsAndIsShutDownOnStop(t *testing.T) {
	s := newServer(t)
	runID := uuid.NewString()
	manager := &runs{leak: "provider-token-leaky-0001", active: []string{runID}}
	s.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] != "hello" {
			return
		}
		_ = websocket.JSON.Send(ws, map[string]any{"kind": "run.send", "commandId": uuid.NewString(), "runId": runID, "message": "hi"})
		_ = websocket.JSON.Send(ws, map[string]any{"kind": "run.pause", "commandId": uuid.NewString(), "runId": runID})
		_ = websocket.JSON.Send(ws, map[string]any{"kind": "run.stop", "commandId": uuid.NewString(), "runId": runID})
	}
	e := enrolMachine(t, s.URL, s.runnerID)
	opts := e.options()
	opts.Runs = func(env RunsEnv) (Runs, error) {
		manager.env = env
		return manager, nil
	}
	opts.Scan = func(context.Context) ([]*domainv1.RunnerTool, error) {
		return []*domainv1.RunnerTool{{Name: "claude-code"}}, nil
	}
	d, err := Start(context.Background(), opts)
	if err != nil {
		t.Fatal(err)
	}

	eventually(t, "three results", func() bool { return len(s.messages("command.result")) == 3 })
	if err := d.Stop(context.Background()); err != nil {
		t.Fatal(err)
	}

	calls := manager.seen()
	if calls[0] != "recover" || calls[len(calls)-1] != "shutdown" {
		t.Errorf("calls = %v", calls)
	}
	for _, want := range []string{"send " + runID + " hi", "pause " + runID, "stop " + runID} {
		if !contains(calls, want) {
			t.Errorf("calls lack %q: %v", want, calls)
		}
	}
	if manager.env.Home.Root != d.Home.Root || manager.env.Outbox == nil || manager.env.Secrets == nil ||
		manager.env.MachineName != "MacBook" || manager.env.MaxConcurrency != DefaultMaxConcurrency {
		t.Errorf("env = %+v", manager.env)
	}
	checkHelloLists(t, s.messages("hello")[0], runID)
	// A run manager's secrets are scrubbed from what leaves, including a failed command.
	all, _ := json.Marshal(s.received)
	if strings.Contains(string(all), manager.leak) {
		t.Errorf("the secret reached the server: %s", all)
	}
}

func TestTheServerRefusingARunHandsItBackToTheRunManager(t *testing.T) {
	s := newServer(t)
	runID := uuid.NewString()
	manager := &runs{leak: "provider-token-other-0003"}
	s.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "hello" {
			_ = websocket.JSON.Send(ws, map[string]any{"kind": "run.refused", "runId": runID})
		}
	}
	e := enrolMachine(t, s.URL, s.runnerID)
	opts := e.options()
	opts.Runs = func(RunsEnv) (Runs, error) { return manager, nil }
	start(t, opts)
	eventually(t, "the run to be discarded", func() bool { return contains(manager.seen(), "discard "+runID) })
}

func TestARunManagerThatCannotBeBuiltStopsTheStartAndReleasesTheOutbox(t *testing.T) {
	e := enrolMachine(t, "http://127.0.0.1:1", uuid.NewString())
	opts := e.options()
	opts.Runs = func(RunsEnv) (Runs, error) { return nil, errors.New("no adapters could be loaded") }
	if _, err := Start(context.Background(), opts); err == nil || !strings.Contains(err.Error(), "no adapters") {
		t.Fatalf("err = %v", err)
	}
	// The outbox is free again: opening it a second time works and holds nothing.
	opts.Runs = nil
	d, err := Start(context.Background(), opts)
	if err != nil {
		t.Fatal(err)
	}
	if err := d.Stop(context.Background()); err != nil {
		t.Error(err)
	}
}

func TestAFailedScanStopsTheStart(t *testing.T) {
	e := enrolMachine(t, "http://127.0.0.1:1", uuid.NewString())
	opts := e.options()
	opts.Scan = func(context.Context) ([]*domainv1.RunnerTool, error) { return nil, errors.New("scan failed") }
	if _, err := Start(context.Background(), opts); err == nil {
		t.Fatal("started although the scan failed")
	}
}

func TestARescanReplacesTheTools(t *testing.T) {
	e := enrolMachine(t, "http://127.0.0.1:1", uuid.NewString())
	var calls atomic.Int32
	opts := e.options()
	opts.Scan = func(context.Context) ([]*domainv1.RunnerTool, error) {
		return []*domainv1.RunnerTool{{Name: fmt.Sprintf("tool-%d", calls.Add(1))}}, nil
	}
	d := start(t, opts)
	if got := d.Tools(); len(got) != 1 || got[0].Name != "tool-1" {
		t.Fatalf("tools = %v", got)
	}
	if _, err := d.Rescan(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := d.Tools(); len(got) != 1 || got[0].Name != "tool-2" {
		t.Errorf("tools after a rescan = %v", got)
	}
}

func TestStopLeavesTheOutboxOnDiskForTheNextStart(t *testing.T) {
	s := newServer(t)
	e := enrolMachine(t, s.URL, s.runnerID)
	d, err := Start(context.Background(), e.options())
	if err != nil {
		t.Fatal(err)
	}
	runID := uuid.NewString()
	run, err := d.outbox.Create(runID, "web")
	if err != nil {
		t.Fatal(err)
	}
	_ = run
	if err := d.Stop(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(d.Home.Outbox() + "/" + runID); err != nil {
		t.Errorf("the run's outbox is gone after Stop: %v", err)
	}
	again := start(t, e.options())
	if again.outbox.Get(runID) == nil {
		t.Error("the next start did not load the run's outbox")
	}
}

// checkHelloLists expects one adapter, one tool and the one active run in hello.
func checkHelloLists(t *testing.T, hello map[string]any, runID string) {
	t.Helper()
	if adapters, _ := hello["adapters"].([]any); len(adapters) != 1 {
		t.Errorf("adapters = %v", hello["adapters"])
	}
	if tools, _ := hello["tools"].([]any); len(tools) != 1 {
		t.Errorf("tools = %v", hello["tools"])
	}
	if active, _ := hello["activeRuns"].([]any); len(active) != 1 || active[0] != runID {
		t.Errorf("activeRuns = %v", hello["activeRuns"])
	}
}

func contains(list []string, want string) bool {
	for _, item := range list {
		if item == want {
			return true
		}
	}
	return false
}
