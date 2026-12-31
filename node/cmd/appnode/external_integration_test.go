package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/jackc/pgx/v5"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"

	authv1 "node/internal/gen/app/auth/v1"
	"node/internal/gen/app/auth/v1/authv1connect"
	workspacesv1 "node/internal/gen/app/workspaces/v1"
	"node/internal/store/pgtest"
)

func TestExternalNodeMigratesAndKeepsItsOwnerAcrossRestart(t *testing.T) {
	// A cold cache requires downloading and unpacking PostgreSQL. Give that setup
	// the same budget as the other pgtest suites, separate from the node restart.
	setup, cancelSetup := context.WithTimeout(t.Context(), 10*time.Minute)
	cluster, err := pgtest.Start(setup)
	cancelSetup()
	if err != nil {
		t.Fatalf("starting the test database: %v", err)
	}
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := cluster.Stop(cleanup); err != nil {
			t.Errorf("stopping the test database: %v", err)
		}
	})

	var key [32]byte
	if _, err := rand.Read(key[:]); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if err := root.WriteFile("key", []byte(base64.StdEncoding.EncodeToString(key[:])), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("DATABASE_URL", cluster.DSN("postgres"))
	t.Setenv("APP_SECRET_KEY_FILE", filepath.Join(dir, "key"))
	t.Setenv("APP_HOST", "127.0.0.1")
	t.Setenv("APP_RP_ID", "localhost")
	t.Setenv("APP_RP_ORIGINS", "http://localhost")
	// Account creation runs the production password hash and uses the test's deadline.
	// Only readiness probes need a short deadline so that polling can retry.
	client := &http.Client{}
	t.Cleanup(client.CloseIdleConnections)

	ctx, cancel := context.WithTimeout(t.Context(), time.Minute)
	defer cancel()
	auth, origin, stop := startExternalTestNode(t, ctx, client)
	assertExternalOwner(t, ctx, auth, false)
	first, err := auth.CreateFirstAccount(ctx, &authv1.CreateFirstAccountRequest{
		FullName: "Test User", PreferredName: "Test", Email: "owner@example.com", Timezone: "UTC",
		Password: "long disposable test passphrase",
		Device:   &authv1.DeviceInfo{Name: "Integration Test", Platform: "cli", Locale: "en"},
	})
	if err != nil || first.GetSignIn().GetTokens().GetAccessToken() == "" {
		t.Fatalf("creating the owner failed: %v", err)
	}
	t.Run("health uses an open database session when PostgreSQL refuses new sessions", func(t *testing.T) {
		checkExternalHealthWithLoginsDisabled(t, ctx, client, origin, cluster)
	})
	t.Run("health returns unavailable while the migration lookup is blocked and recovers after release", func(t *testing.T) {
		checkExternalHealthWithMigrationLocked(t, ctx, client, origin, cluster)
	})
	t.Run("MCP lists the owner's available tools through the running API", func(t *testing.T) {
		t.Setenv("APP_ACCESS_TOKEN", "")
		guest := externalMCPTools(t, origin)
		if !slices.Contains(guest, "system.get-health") || slices.Contains(guest, "workspace.list-workspaces") {
			t.Fatal("the guest should see health but not the owner's workspaces")
		}
		t.Setenv("APP_ACCESS_TOKEN", first.GetSignIn().GetTokens().GetAccessToken())
		owner := externalMCPTools(t, origin)
		if !slices.Contains(owner, "workspace.list-workspaces") {
			t.Fatal("the signed-in owner should see the workspace listing tool")
		}
	})
	token := first.GetSignIn().GetTokens().GetAccessToken()
	t.Setenv("APP_ACCESS_TOKEN", token)
	t.Run("the CLI can call run and machine services on the external node", func(t *testing.T) {
		checkRunServicesThroughCLI(t, origin)
	})
	workspaceID := createWorkspaceThroughMCP(t, origin)
	stop()

	restarted, restartedOrigin, _ := startExternalTestNode(t, ctx, client)
	assertExternalOwner(t, ctx, restarted, true)
	checkWorkspaceThroughMCP(t, restartedOrigin, workspaceID)
	t.Run("the CLI reads the saved workspace only with an active session", func(t *testing.T) {
		checkWorkspaceThroughCLI(t, restartedOrigin, workspaceID)
	})
}

func checkRunServicesThroughCLI(t *testing.T, origin string) {
	t.Helper()
	for _, method := range []string{"run.list-runs", "runner.list-runners", "runner.list-provider-accounts"} {
		var stdout, stderr bytes.Buffer
		if code := run([]string{method, "--addr", origin, "--json"}, &stdout, &stderr); code != 0 || !json.Valid(stdout.Bytes()) {
			t.Errorf("%s did not return JSON (exit %d)", method, code)
		}
	}
}

func checkWorkspaceThroughCLI(t *testing.T, origin, workspaceID string) {
	t.Helper()
	args := []string{"workspace.list-workspaces", "--addr", origin, "--json"}
	var stdout, stderr bytes.Buffer
	if code := run(args, &stdout, &stderr); code != 0 {
		t.Fatalf("the authenticated CLI exited with status %d", code)
	}
	var listed workspacesv1.ListWorkspacesResponse
	if err := protojson.Unmarshal(stdout.Bytes(), &listed); err != nil {
		t.Fatal("the CLI did not return schema JSON")
	}
	items := listed.GetWorkspaces()
	if len(items) != 1 || items[0].GetId() != workspaceID || items[0].GetName() != mcpWorkspaceName {
		t.Fatal("the CLI did not read back the original workspace")
	}

	t.Setenv("APP_ACCESS_TOKEN", "")
	stdout.Reset()
	stderr.Reset()
	if code := run(args, &stdout, &stderr); code != 1 || stdout.Len() != 0 || !strings.Contains(stderr.String(), "unauthenticated") {
		t.Fatalf("the unauthenticated CLI exited with status %d and did not report an authentication failure", code)
	}
}

func checkExternalHealthWithLoginsDisabled(t *testing.T, ctx context.Context, client *http.Client, origin string, cluster *pgtest.Cluster) {
	t.Helper()
	admin, err := pgx.Connect(ctx, cluster.DSN("postgres"))
	if err != nil {
		t.Fatal("opening the database administrator session")
	}
	defer func() { _ = admin.Close(context.WithoutCancel(ctx)) }()
	if _, err := admin.Exec(ctx, "ALTER ROLE tester NOLOGIN"); err != nil {
		t.Fatal("disabling new database logins")
	}
	defer func() {
		if _, err := admin.Exec(context.WithoutCancel(ctx), "ALTER ROLE tester LOGIN"); err != nil {
			t.Error("restoring new database logins")
		}
	}()
	expectExternalHealth(t, ctx, client, origin, http.StatusOK, "ok", "up")
}

func checkExternalHealthWithMigrationLocked(t *testing.T, ctx context.Context, client *http.Client, origin string, cluster *pgtest.Cluster) {
	t.Helper()
	admin, err := pgx.Connect(ctx, cluster.DSN("postgres"))
	if err != nil {
		t.Fatal("opening the database administrator session")
	}
	defer func() { _ = admin.Close(context.WithoutCancel(ctx)) }()
	tx, err := admin.Begin(ctx)
	if err != nil {
		t.Fatal("opening the migration transaction")
	}
	defer func() { _ = tx.Rollback(context.WithoutCancel(ctx)) }()
	if _, err := tx.Exec(ctx, "LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE"); err != nil {
		t.Fatal("locking the migration ledger")
	}
	expectExternalHealth(t, ctx, client, origin, http.StatusServiceUnavailable, "unavailable", "down")
	if err := tx.Rollback(ctx); err != nil {
		t.Fatal("releasing the migration lock")
	}
	expectExternalHealth(t, ctx, client, origin, http.StatusOK, "ok", "up")
}

func expectExternalHealth(t *testing.T, ctx context.Context, client *http.Client, origin string, status int, state, database string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, origin+"/v1/health", nil)
	if err != nil {
		t.Fatal(err)
	}
	response, err := client.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = response.Body.Close() }()
	var health struct{ Status, Database string }
	if err := json.NewDecoder(response.Body).Decode(&health); err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != status || health.Status != state || health.Database != database {
		t.Fatalf("health returned %d with status %q and database %q", response.StatusCode, health.Status, health.Database)
	}
}

const mcpWorkspaceName = "Release planning"

func createWorkspaceThroughMCP(t *testing.T, origin string) string {
	t.Helper()
	request := &workspacesv1.CreateWorkspaceRequest{
		Name: mcpWorkspaceName, Icon: "Board", DefaultPresetId: "balanced",
	}
	message := request.ProtoReflect()
	colour := message.Descriptor().Fields().ByNumber(2)
	message.Set(colour, protoreflect.ValueOfString("tile/teal"))
	var created workspacesv1.CreateWorkspaceResponse
	externalMCPCall(t, origin, "workspace.create-workspace", request, &created)
	item := created.GetWorkspace()
	if item.GetName() != request.GetName() || item.GetColor() != request.GetColor() ||
		item.GetIcon() != request.GetIcon() || item.GetDefaultPresetId() != request.GetDefaultPresetId() ||
		item.GetId() == "" {
		t.Fatal("MCP did not return the saved workspace")
	}
	return item.GetId()
}

func checkWorkspaceThroughMCP(t *testing.T, origin, workspaceID string) {
	t.Helper()
	var listed workspacesv1.ListWorkspacesResponse
	externalMCPCall(t, origin, "workspace.list-workspaces", &workspacesv1.ListWorkspacesRequest{}, &listed)
	items := listed.GetWorkspaces()
	if len(items) != 1 || items[0].GetId() != workspaceID || items[0].GetName() != mcpWorkspaceName ||
		items[0].GetDefaultPresetId() != "balanced" {
		t.Fatal("MCP did not read back the original workspace")
	}
}

func externalMCPCall(t *testing.T, origin, tool string, args, out proto.Message) {
	t.Helper()
	arguments, err := protojson.Marshal(args)
	if err != nil {
		t.Fatal(err)
	}
	request, err := json.Marshal(map[string]any{
		"jsonrpc": "2.0", "id": 1, "method": "tools/call",
		"params": map[string]any{"name": tool, "arguments": json.RawMessage(arguments)},
	})
	if err != nil {
		t.Fatal(err)
	}
	var reply struct {
		Result struct {
			IsError bool
			Content []struct{ Text string }
		}
	}
	externalMCP(t, origin, string(request), &reply)
	if reply.Result.IsError || len(reply.Result.Content) != 1 {
		t.Fatalf("MCP did not return a successful result for %s", tool)
	}
	if err := protojson.Unmarshal([]byte(reply.Result.Content[0].Text), out); err != nil {
		t.Fatalf("MCP returned an invalid result for %s: %v", tool, err)
	}
}

func externalMCP(t *testing.T, origin, request string, response any) {
	t.Helper()
	input, err := os.CreateTemp(t.TempDir(), "mcp-input")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = input.Close() }()
	if _, err := io.WriteString(input, request+"\n"); err != nil {
		t.Fatal(err)
	}
	if _, err := input.Seek(0, io.SeekStart); err != nil {
		t.Fatal(err)
	}
	original := os.Stdin
	os.Stdin = input
	defer func() { os.Stdin = original }()
	var output, stderr bytes.Buffer
	if code := run([]string{"mcp", "--addr", origin}, &output, &stderr); code != 0 || stderr.Len() != 0 {
		t.Fatalf("MCP exited with code %d or wrote unexpected diagnostics", code)
	}
	if err := json.NewDecoder(&output).Decode(response); err != nil {
		t.Fatalf("MCP did not return JSON: %v", err)
	}
}

func externalMCPTools(t *testing.T, origin string) []string {
	t.Helper()
	var response struct {
		Result struct {
			Tools []struct{ Name string }
		}
	}
	externalMCP(t, origin, `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, &response)
	names := make([]string, 0, len(response.Result.Tools))
	for _, tool := range response.Result.Tools {
		names = append(names, tool.Name)
	}
	return names
}

func assertExternalOwner(t *testing.T, ctx context.Context, auth authv1connect.AuthServiceClient, present bool) {
	t.Helper()
	status, err := auth.GetAuthStatus(ctx, &authv1.GetAuthStatusRequest{})
	if err != nil || status.GetHasOwner() != present {
		t.Fatalf("expected owner present=%t: %v", present, err)
	}
}

func externalTestAddress(t *testing.T) string {
	t.Helper()
	listener := listenLoopback(t)
	address := listener.Addr().String()
	if err := listener.Close(); err != nil {
		t.Fatal(err)
	}
	return address
}

func startExternalTestNode(t *testing.T, parent context.Context, client *http.Client) (authv1connect.AuthServiceClient, string, func()) {
	t.Helper()
	address := externalTestAddress(t)
	_, port, err := net.SplitHostPort(address)
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("APP_PORT", port)
	ctx, cancel := context.WithCancel(parent)
	done := make(chan struct{})
	var serveErr error
	go func() {
		defer close(done)
		serveErr = serveCommand(ctx, []string{"--external"}, io.Discard)
	}()
	stop := sync.OnceFunc(func() {
		cancel()
		select {
		case <-done:
			if serveErr != nil {
				t.Errorf("external node stopped with an error: %v", serveErr)
			}
		case <-time.After(15 * time.Second):
			t.Error("external node did not shut down")
		}
	})
	t.Cleanup(stop)
	ticks := time.NewTicker(50 * time.Millisecond)
	defer ticks.Stop()
	for {
		select {
		case <-ticks.C:
			if externalTestHealthy(ctx, client, address) {
				origin := "http://" + address
				return authv1connect.NewAuthServiceClient(connect.NewClient(connecthttp.NewTransport(client, origin))), origin, stop
			}
		case <-done:
			cancel()
			t.Fatalf("external node exited during start: %v", serveErr)
		case <-ctx.Done():
			stop()
			t.Fatal("external node did not become healthy")
		}
	}
}

func externalTestHealthy(ctx context.Context, client *http.Client, address string) bool {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+address+"/v1/health", nil)
	if err != nil {
		return false
	}
	response, err := client.Do(request)
	if err != nil {
		return false
	}
	defer func() { _ = response.Body.Close() }()
	var health struct{ Status, Database string }
	return response.StatusCode == http.StatusOK && json.NewDecoder(response.Body).Decode(&health) == nil &&
		health.Status == "ok" && health.Database == "up"
}
