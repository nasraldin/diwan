package temporal

import (
	"context"
	"crypto/tls"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"testing"
	"time"

	"go.temporal.io/api/serviceerror"
	sdkclient "go.temporal.io/sdk/client"
	sdklog "go.temporal.io/sdk/log"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"node/internal/flows"
)

// waiting publishes "running" and waits for a signal: a workflow an intruder could try to reach.
var waiting = flows.Definition{Name: "waiting", Run: func(c flows.Context, _ []byte) ([]byte, error) {
	if err := c.SetQuery("state", []byte("running")); err != nil {
		return nil, err
	}
	_, _, err := c.Await("stop", 0)
	return nil, err
}}

func openSecured(t *testing.T) (*Engine, *harness) {
	t.Helper()
	h := newHarness(t)
	e, err := Open(t.Context(), Options{PostgreSQL: h.pg, Ports: h.ports, ReleasePorts: h.releasePorts}, flows.Registry{Definitions: []flows.Definition{waiting}})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = e.Close() })
	return e, h
}

// refused is a connection refused at the TLS handshake, or an authentication or authorisation
// refusal: anything but an answer from the engine. With mutual TLS no connection is set up, so
// the SDK reports Unavailable, carrying the TLS alert.
func refused(err error) bool {
	var unavailable *serviceerror.Unavailable
	var denied *serviceerror.PermissionDenied
	switch {
	case err == nil:
		return false
	case errors.As(err, &unavailable), errors.As(err, &denied), errors.Is(err, context.DeadlineExceeded):
		return true
	}
	switch status.Code(err) {
	case codes.Unavailable, codes.Unauthenticated, codes.PermissionDenied:
		return true
	}
	return false
}

// tryAll attempts start, signal, query and terminate with c; each must be refused.
func tryAll(t *testing.T, c sdkclient.Client) {
	t.Helper()
	attempts := map[string]func(context.Context) error{
		"start": func(ctx context.Context) error {
			_, err := c.ExecuteWorkflow(ctx, sdkclient.StartWorkflowOptions{ID: "intruder", TaskQueue: taskQueue}, "waiting", []byte(nil))
			return err
		},
		"signal": func(ctx context.Context) error { return c.SignalWorkflow(ctx, "kept", "", "stop", nil) },
		"query": func(ctx context.Context) error {
			_, err := c.QueryWorkflow(ctx, "kept", "", "state")
			return err
		},
		"terminate": func(ctx context.Context) error { return c.TerminateWorkflow(ctx, "kept", "", "intruder") },
	}
	for name, attempt := range attempts {
		ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
		err := attempt(ctx)
		cancel()
		if !refused(err) {
			t.Errorf("%s: %v, want a refusal", name, err)
		}
	}
}

// A client without the engine's certificate is refused on start, signal, query and terminate,
// and changes nothing.
func TestOnlyTheEnginesCertificateReachesIt(t *testing.T) {
	e, _ := openSecured(t)
	ctx := t.Context()
	if err := e.Start(ctx, "kept", "waiting", nil); err != nil {
		t.Fatal(err)
	}
	other, err := newKeys(time.Now())
	if err != nil {
		t.Fatal(err)
	}
	clients := map[string]sdkclient.ConnectionOptions{
		"no TLS":                    {},
		"TLS without a certificate": {TLS: &tls.Config{RootCAs: e.keys.pool, ServerName: serverName, MinVersion: tls.VersionTLS13}},
		"a certificate from another CA": {TLS: &tls.Config{
			Certificates: []tls.Certificate{other.client}, RootCAs: e.keys.pool, ServerName: serverName, MinVersion: tls.VersionTLS13,
		}},
	}
	for name, conn := range clients {
		t.Run(name, func(t *testing.T) {
			c, err := sdkclient.NewLazyClient(sdkclient.Options{
				HostPort: e.frontend, Namespace: namespace, ConnectionOptions: conn,
				Logger: sdklog.NewStructuredLogger(slog.New(slog.DiscardHandler)),
			})
			if err != nil {
				t.Fatal(err)
			}
			defer c.Close()
			tryAll(t, c)
		})
	}
	// Nothing changed: the kept workflow still runs, and the intruder's was never started.
	if state, err := e.Query(ctx, "kept", "state"); err != nil || string(state) != "running" {
		t.Fatalf("the kept workflow after the attempts: %q, %v", state, err)
	}
	if _, err := e.Query(ctx, "intruder", "state"); !errors.Is(err, flows.ErrNotFound) {
		t.Fatalf("the intruder's workflow: %v, want ErrNotFound", err)
	}
}

// Every port the server opens (frontend, history, matching, worker) requires a certificate
// from the engine's CA; with the engine's own certificate the handshake completes.
func TestEveryPortRequiresTheEnginesCertificate(t *testing.T) {
	e, h := openSecured(t)
	ports := map[string]int{"frontend": h.ports.Frontend, "history": h.ports.History, "matching": h.ports.Matching, "worker": h.ports.Worker}
	for name, port := range ports {
		addr := net.JoinHostPort(host, strconv.Itoa(port))
		t.Run(name, func(t *testing.T) {
			if err := handshake(t, addr, &tls.Config{RootCAs: e.keys.pool, ServerName: serverName, MinVersion: tls.VersionTLS13, NextProtos: []string{"h2"}}); err == nil {
				t.Fatalf("%s accepted a client with no certificate", name)
			}
			own := e.keys.clientTLS()
			own.NextProtos = []string{"h2"} // gRPC servers refuse a connection that does not offer HTTP/2
			if err := handshake(t, addr, own); err != nil {
				t.Fatalf("%s refused the engine's own certificate: %v", name, err)
			}
		})
	}
}

// handshake completes a TLS handshake and one read: with TLS 1.3 a server that requires a client
// certificate refuses it after the client's side of the handshake has finished.
func handshake(t *testing.T, addr string, cfg *tls.Config) error {
	t.Helper()
	d := tls.Dialer{Config: cfg, NetDialer: &net.Dialer{Timeout: 5 * time.Second}}
	conn, err := d.DialContext(t.Context(), "tcp", addr)
	if err != nil {
		return err
	}
	defer func() { _ = conn.Close() }()
	// The HTTP/2 preface a gRPC client sends; the server answers with its SETTINGS frame.
	if _, err := conn.Write([]byte("PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n")); err != nil {
		return err
	}
	_ = conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	_, err = conn.Read(make([]byte, 9))
	return err
}

// No service serves HTTP: the frontend's HTTP API is off, and a plain HTTP request to its gRPC
// port gets no answer.
func TestNoServiceServesHTTP(t *testing.T) {
	k, err := newKeys(time.Now())
	if err != nil {
		t.Fatal(err)
	}
	cfg := serverConfig(PostgreSQL{}, Ports{Frontend: 1, History: 2, Matching: 3, Worker: 4}, k)
	for name, svc := range cfg.Services {
		if svc.RPC.HTTPPort != 0 {
			t.Errorf("%s serves HTTP on port %d", name, svc.RPC.HTTPPort)
		}
	}
	if addr := cfg.ClusterMetadata.ClusterInformation["active"].HTTPAddress; addr != "" {
		t.Errorf("the cluster records an HTTP address %q", addr)
	}
	e, _ := openSecured(t)
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, "http://"+e.frontend+"/api/v1/namespaces", nil)
	if err != nil {
		t.Fatal(err)
	}
	client := &http.Client{Timeout: 5 * time.Second}
	if resp, err := client.Do(req); err == nil {
		_ = resp.Body.Close()
		t.Fatalf("plain HTTP to the frontend answered %s", resp.Status)
	}
}
