// Command spike runs the DIW-950 spike: the event service, a fault-injecting proxy in front of
// it, and each client (Go, curl, browsers, Electron, iOS) following the stream through the
// proxy to a target sequence number. It prints one line per client and writes
// results/summary.json. Everything listens on 127.0.0.1 only.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"spikes/schema-clients/internal/chaos"
	"spikes/schema-clients/internal/eventlog"
	"spikes/schema-clients/internal/server"
)

type config struct {
	clients             []string
	seed, events        uint64
	every, burst, quiet time.Duration
	heartbeat, watchdog time.Duration
	minLife, maxLife    time.Duration
	stallRatio          float64
	stallFor, timeout   time.Duration
	serveOnly           bool
	label               string
	tls                 bool
	http1               bool
}

func parse() config {
	var c config
	var clients string
	flag.StringVar(&clients, "clients", "go-connect,go-grpc,curl,chrome,firefox,safari,electron,ios", "clients to run, comma-separated")
	flag.Uint64Var(&c.seed, "seed", 500, "events in the log before any client connects (the replay)")
	flag.Uint64Var(&c.events, "events", 1500, "live events each client must receive after the seed")
	flag.DurationVar(&c.every, "every", 10*time.Millisecond, "time between events in a burst")
	flag.DurationVar(&c.burst, "burst", time.Second, "length of a burst of events")
	flag.DurationVar(&c.quiet, "quiet", 3*time.Second, "silence between bursts (only heartbeats flow)")
	flag.DurationVar(&c.heartbeat, "heartbeat", time.Second, "longest silence before the server sends a heartbeat")
	flag.DurationVar(&c.watchdog, "watchdog", 3*time.Second, "longest silence a client accepts before reconnecting")
	flag.DurationVar(&c.minLife, "min-life", time.Second, "shortest life of a proxied connection")
	flag.DurationVar(&c.maxLife, "max-life", 4*time.Second, "longest life of a proxied connection")
	flag.Float64Var(&c.stallRatio, "stall-ratio", 0.3, "share of broken connections that stall instead of reset")
	flag.DurationVar(&c.stallFor, "stall-for", 20*time.Second, "how long a stalled connection is held open")
	flag.DurationVar(&c.timeout, "timeout", 10*time.Minute, "how long to wait for every client")
	flag.StringVar(&c.label, "label", "summary", "the report's name: results/<label>.json")
	flag.BoolVar(&c.serveOnly, "serve", false, "only run the service and proxy, and print their addresses")
	flag.BoolVar(&c.tls, "tls", false, "serve HTTPS (HTTP/2 and HTTP/1.1) with a certificate made for this run")
	flag.BoolVar(&c.http1, "http1", false, "with -tls: the API offers HTTP/1.1 only, so each stream has its own connection")
	flag.Parse()
	c.clients = strings.Split(clients, ",")
	return c
}

func (c config) wantsIOS() bool {
	return slices.Contains(c.clients, "ios") || slices.Contains(c.clients, "ios-fresh")
}

func loopback(ctx context.Context) (net.Listener, error) {
	var lc net.ListenConfig
	return lc.Listen(ctx, "tcp", "127.0.0.1:0")
}

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))
	c := parse()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := run(ctx, c); err != nil {
		slog.Error("spike failed", "error", err)
		os.Exit(1)
	}
}

// listeners are the three loopback addresses: the API, the proxy in front of it, and the web
// page with the result sink.
type listeners struct{ api, proxy, web net.Listener }

func openListeners(ctx context.Context) (listeners, error) {
	var l listeners
	var err error
	if l.api, err = loopback(ctx); err != nil {
		return l, err
	}
	if l.proxy, err = loopback(ctx); err != nil {
		return l, err
	}
	l.web, err = loopback(ctx)
	return l, err
}

// security is the run's TLS: the certificate (in memory), its PEM file for clients, and the
// public key's hash for Chrome. Without -tls it is plain HTTP.
type security struct {
	scheme         string
	apiTLS, webTLS *server.TLS
	caFile, spki   string
	cleanup        func()
}

func setupTLS(c config) (security, error) {
	sec := security{scheme: "http://"}
	if !c.tls {
		return sec, nil
	}
	cert, pemBytes, err := server.SelfSigned()
	if err != nil {
		return sec, err
	}
	dir, err := os.MkdirTemp("", "spike-ca-")
	if err != nil {
		return sec, err
	}
	sec.cleanup = func() { _ = os.RemoveAll(dir) }
	sec.scheme = "https://"
	sec.apiTLS = &server.TLS{Cert: cert, HTTP1Only: c.http1}
	sec.webTLS = &server.TLS{Cert: cert}
	sec.caFile = filepath.Join(dir, "ca.pem") // the public certificate only
	if err := os.WriteFile(sec.caFile, pemBytes, 0o600); err != nil {
		return sec, err
	}
	sec.spki, err = spkiHash(cert)
	return sec, err
}

// prepareSimulator builds the iOS test and, with -tls, makes a simulator that trusts the run's
// certificate; the host's trust is untouched. It returns the simulator ("" for the default)
// and how to delete it.
func prepareSimulator(ctx context.Context, c config, root, caFile string) (string, func(), error) {
	if !c.wantsIOS() {
		return "", nil, nil
	}
	if err := prepareIOS(ctx, root); err != nil {
		return "", nil, err
	}
	if !c.tls {
		return "", nil, nil
	}
	simulator, err := trustingSimulator(ctx, caFile)
	if err != nil {
		return "", nil, err
	}
	return simulator, func() { deleteSimulator(simulator) }, nil
}

// startServices runs the log and its feed, the API, the proxy, and the web page with the sink.
func startServices(ctx context.Context, c config, l listeners, sec security, root, web string) (*chaos.Proxy, *sink) {
	log := eventlog.New()
	for range c.seed {
		log.Append("seed", nil, time.Now())
	}
	go eventlog.Feed(ctx, log, c.every, c.burst, c.quiet)
	svc := &server.Service{Log: log, Heartbeat: c.heartbeat}
	go func() { _ = server.Serve(ctx, l.api, server.Handler(svc, []string{web}), sec.apiTLS) }()
	proxy := chaos.New(chaos.Config{
		Upstream: l.api.Addr().String(), MinLife: c.minLife, MaxLife: c.maxLife,
		StallRatio: c.stallRatio, StallFor: c.stallFor,
	})
	go func() { _ = proxy.Serve(ctx, l.proxy) }()
	results := newSink()
	mux := http.NewServeMux()
	mux.Handle("/results", results)
	mux.Handle("/", browserPage(filepath.Join(root, "ts", "dist", "web"), sec.scheme+l.proxy.Addr().String()))
	go func() { _ = server.Serve(ctx, l.web, mux, sec.webTLS) }()
	return proxy, results
}

// Serve the browser page with access to its own origin and this run's event proxy.
func browserPage(root, proxyOrigin string) http.Handler {
	page := http.FileServer(http.Dir(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'self'; connect-src 'self' "+proxyOrigin)
		page.ServeHTTP(w, r)
	})
}

func run(ctx context.Context, c config) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	root, err := os.Getwd()
	if err != nil {
		return err
	}
	l, err := openListeners(ctx)
	if err != nil {
		return err
	}
	sec, err := setupTLS(c)
	if sec.cleanup != nil {
		defer sec.cleanup()
	}
	if err != nil {
		return err
	}
	web := sec.scheme + l.web.Addr().String()
	api := sec.scheme + l.api.Addr().String()
	proxied := sec.scheme + l.proxy.Addr().String()
	simulator, deleteSim, err := prepareSimulator(ctx, c, root, sec.caFile)
	if err != nil {
		return err
	}
	if deleteSim != nil {
		defer deleteSim()
	}
	proxy, results := startServices(ctx, c, l, sec, root, web)
	if c.serveOnly {
		fmt.Printf("api %s\nproxy %s\nweb %s\n", api, proxied, web)
		<-ctx.Done()
		return nil
	}
	// Every client must reach the same target: the seed plus the live events, from 1.
	env := clientEnv{
		root: root, api: api, proxied: proxied, web: web, results: web + "/results",
		target: c.seed + c.events, watchdog: c.watchdog, caFile: sec.caFile, spki: sec.spki,
		simulator: simulator, http1: c.http1,
	}
	started := time.Now()
	pending, completed, err := launchAll(ctx, c.clients, env, results)
	if err != nil {
		return err
	}
	summary, err := collect(ctx, results, pending, completed, env.target, started, c.timeout)
	if err != nil {
		return err
	}
	counts := proxy.Counts()
	summary["proxy"] = counts
	summary["target"] = env.target
	fmt.Printf("proxy: %d connections, %d resets, %d stalls; %.0f s\n",
		counts.Connections, counts.Resets, counts.Stalls, time.Since(started).Seconds())
	if err := writeSummary(root, c.label, summary); err != nil {
		return err
	}
	return verifySummary(summary)
}

type clientCompletion struct {
	name string
	err  error
}

// launchAll reports completion after the launcher finishes, including its result submission.
func launchAll(ctx context.Context, clients []string, env clientEnv, results *sink) (map[string]bool, <-chan clientCompletion, error) {
	pending := map[string]bool{}
	completed := make(chan clientCompletion, len(clients))
	for _, name := range clients {
		if _, ok := launchers[name]; !ok {
			return nil, nil, fmt.Errorf("unknown client %q", name)
		}
		pending[name] = true
	}
	for name := range pending {
		launch := launchers[name]
		go func() {
			completed <- clientCompletion{name: name, err: launch(ctx, env, results)}
		}()
	}
	return pending, completed, nil
}

// collect checks each completed client's result before the harness shuts down the servers.
func collect(ctx context.Context, results *sink, pending map[string]bool, completed <-chan clientCompletion, target uint64, started time.Time, timeout time.Duration) (map[string]any, error) {
	summary := map[string]any{}
	deadline := time.After(timeout)
	for len(pending) > 0 {
		select {
		case completion := <-completed:
			if !pending[completion.name] {
				continue
			}
			delete(pending, completion.name)
			summary[completion.name] = report(results, completion, target, started)
		case <-deadline:
			for name := range pending {
				summary[name] = map[string]any{"pass": false, "error": "timed out"}
				fmt.Printf("%-11s FAIL timed out\n", name)
			}
			pending = nil
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	return summary, nil
}

// report checks one client's result and prints its line.
func report(results *sink, completion clientCompletion, target uint64, started time.Time) map[string]any {
	name := completion.name
	if completion.err != nil {
		slog.Error("client failed to run", "client", name, "error", completion.err)
		fmt.Printf("%-11s FAIL did not run\n", name)
		return map[string]any{"pass": false, "error": "did not run"}
	}
	r, ok := results.get(name)
	if !ok {
		fmt.Printf("%-11s FAIL did not submit a result\n", name)
		return map[string]any{"pass": false, "error": "did not submit a result"}
	}
	v := check(r, target)
	status := "PASS"
	if !v.Pass {
		status = "FAIL"
	}
	fmt.Printf("%-11s %s exercised %t received %d/%d gaps %d repeats %d out-of-order %d | connections %d caught-up %d heartbeats %d silences %d longest gap %.1f s %s\n",
		name, status, v.Exercised, v.Received, target, v.Gaps, v.Repeats, v.OutOfOrder,
		r.Stats.Connections, r.Stats.CaughtUps, r.Stats.Heartbeats, r.Stats.Silences,
		float64(r.Stats.MaxGapMs)/1000, r.Error)
	fmt.Printf("%-11s   %s\n", "", r.UserAgent)
	return map[string]any{"verdict": v, "stats": r.Stats, "userAgent": r.UserAgent,
		"error": r.Error, "seconds": time.Since(started).Seconds()}
}

// writeSummary writes results/<label>.json; the label cannot leave the results folder.
func writeSummary(root, label string, summary map[string]any) error {
	dir := filepath.Join(root, "results")
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return err
	}
	data, err := json.MarshalIndent(summary, "", "  ")
	if err != nil {
		return err
	}
	folder, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer func() { _ = folder.Close() }()
	return folder.WriteFile(label+".json", data, 0o600)
}

// verifySummary fails the run unless every client passed.
func verifySummary(summary map[string]any) error {
	for name, s := range summary {
		if m, ok := s.(map[string]any); ok {
			if v, ok := m["verdict"].(verdict); !ok || !v.Pass {
				return fmt.Errorf("client %s did not pass", name)
			}
		}
	}
	return nil
}
