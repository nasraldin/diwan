//go:build linux

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"syscall"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	authv1 "node/internal/gen/app/auth/v1"
	"node/internal/gen/app/auth/v1/authv1connect"
	eventsv1 "node/internal/gen/app/events/v1"
	"node/internal/gen/app/events/v1/eventsv1connect"
	ownerv1 "node/internal/gen/app/owner/v1"
	"node/internal/gen/app/owner/v1/ownerv1connect"
	"node/internal/local"
	"node/internal/supervisor"
	"node/internal/supervisor/service"
)

// Exercise installed-node bring-up on Linux, where the node key lives entirely in the isolated data folder.
func TestServeCommandBringsUpAMigratedDesktopNode(t *testing.T) {
	cfg := installedDesktopConfig(t)
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Minute)
	defer cancel()
	done := startDesktopTestNode(t, ctx, func(ctx context.Context) error { return serveCommand(ctx, nil, io.Discard) })
	transport := &http.Transport{DialContext: desktopDial(cfg)}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport, Timeout: 5 * time.Second}
	awaitDesktopHealth(t, ctx, client, done)
	var stdout, stderr bytes.Buffer
	if code := run([]string{"system.get-health", "--json"}, &stdout, &stderr); code != 0 || !json.Valid(stdout.Bytes()) {
		t.Fatalf("CLI could not use the local socket: exit %d, %s", code, stderr.String())
	}

	rpc := connect.NewClient(connecthttp.NewTransport(client, "http://localhost"))
	auth := authv1connect.NewAuthServiceClient(rpc)
	assertExternalOwner(t, ctx, auth, false)
	first, err := auth.CreateFirstAccount(ctx, &authv1.CreateFirstAccountRequest{
		FullName: "Test User", PreferredName: "Test", Email: "owner@example.com", Timezone: "UTC",
		Password: "long disposable test passphrase",
		Device:   &authv1.DeviceInfo{Name: "Integration Test", Platform: "cli", Locale: "en"},
	})
	if err != nil || first.GetSignIn().GetTokens().GetAccessToken() == "" {
		t.Fatalf("create the owner and sign in: %v", err)
	}
	before := awaitDesktopPostmaster(t, ctx, cfg, supervisor.Identity{})
	postmaster, err := os.FindProcess(int(before.PID))
	if err != nil {
		t.Fatal(err)
	}
	// PostgreSQL handles SIGINT as a fast shutdown and closes its active sessions.
	if err := postmaster.Signal(syscall.SIGINT); err != nil {
		t.Fatal(err)
	}
	awaitDesktopPostmaster(t, ctx, cfg, before)
	awaitDesktopHealth(t, ctx, client, done)
	token := first.GetSignIn().GetTokens().GetAccessToken()
	signedIn, info := connect.NewClientContext(ctx)
	info.RequestHeader().Set("Authorization", "Bearer "+token)
	owner := ownerv1connect.NewOwnerServiceClient(rpc)
	profile, err := owner.GetOwner(signedIn, &ownerv1.GetOwnerRequest{})
	if err != nil || profile.GetOwner().GetEmail() != "owner@example.com" {
		t.Fatalf("the pre-existing session could not read the owner after recovery: %v", err)
	}
	checkDesktopEventsAfterRecovery(t, ctx, rpc, token)
}

func checkDesktopEventsAfterRecovery(t *testing.T, ctx context.Context, rpc *connect.Client, token string) {
	t.Helper()
	reader, readInfo := connect.NewClientContext(ctx)
	readInfo.RequestHeader().Set("Authorization", "Bearer "+token)
	events := eventsv1connect.NewEventServiceClient(rpc)
	page, err := events.ListEvents(reader, &eventsv1.ListEventsRequest{})
	if err != nil {
		t.Fatalf("read the event cursor after recovery: %v", err)
	}
	stream, err := events.StreamEvents(reader, &eventsv1.StreamEventsRequest{After: page.GetLastSeq()})
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = stream.Close() }()
	frame, err := stream.Receive()
	if err != nil || frame.GetCaughtUp() == nil || frame.GetCaughtUp().GetLastSeq() != page.GetLastSeq() {
		t.Fatalf("event stream did not catch up to the read cursor: %v", err)
	}
	writer, writeInfo := connect.NewClientContext(ctx)
	writeInfo.RequestHeader().Set("Authorization", "Bearer "+token)
	zone := "Europe/Paris"
	if _, err := ownerv1connect.NewOwnerServiceClient(rpc).UpdateOwner(writer, &ownerv1.UpdateOwnerRequest{Timezone: &zone}); err != nil {
		t.Fatalf("update the owner after recovery: %v", err)
	}
	frame, err = stream.Receive()
	event := frame.GetEvent()
	if err != nil || event.GetType() != "owner.updated" || int64(event.GetSeq()) != page.GetLastSeq()+1 ||
		event.GetPayload().GetFields()["timezone"].GetStringValue() != zone {
		t.Fatalf("event stream did not deliver the owner change after recovery: %v", err)
	}
}

func awaitDesktopPostmaster(t *testing.T, ctx context.Context, cfg service.Config, previous supervisor.Identity) supervisor.Identity {
	t.Helper()
	runDir := supervisor.NewLayout(cfg.Data).RunDir
	ticks := time.NewTicker(50 * time.Millisecond)
	defer ticks.Stop()
	for {
		for _, path := range supervisor.RecordFiles(runDir, "postgres") {
			r, ok := supervisor.ReadRecord(path)
			if ok && (r.PID != previous.PID || r.StartedAt != previous.StartedAt) && supervisor.SameProcess(ctx, r.Identity) {
				return r.Identity
			}
		}
		select {
		case <-ctx.Done():
			t.Fatal("the supervisor did not record a running PostgreSQL process")
		case <-ticks.C:
		}
	}
}

func installedDesktopConfig(t *testing.T) service.Config {
	t.Helper()
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	in, err := service.Here()
	if err != nil {
		t.Fatal(err)
	}
	prepareDesktopPostgres(t, in.Paths.Data)
	cfg := service.Config{DesktopVersion: service.DesktopVersion, Data: in.Paths.Data, Local: local.Default(in.Paths.Data).Path, RPID: "localhost", Origins: []string{"http://localhost"}}
	raw, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(in.Paths.Program, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(in.Paths.ConfigFile(), raw, 0o600); err != nil {
		t.Fatal(err)
	}
	return cfg
}
