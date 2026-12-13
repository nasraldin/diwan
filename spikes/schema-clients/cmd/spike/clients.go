package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	eventsv1 "spikes/schema-clients/gen/go/spike/events/v1"
	"spikes/schema-clients/gen/go/spike/events/v1/eventsv1connect"
	"spikes/schema-clients/internal/client"
)

// clientEnv is what every client is told: where the API is, through the proxy and directly,
// where to post its result, and the sequence number to follow the stream to.
type clientEnv struct {
	root, api, proxied, web, results string
	target                           uint64
	watchdog                         time.Duration
	// With -tls: the run's certificate (PEM file), its public key's SHA-256 for Chrome, and the
	// simulator that trusts it.
	caFile, spki, simulator string
	http1                   bool // with TLS: the API offers HTTP/1.1 only
}

func (e clientEnv) tls() bool { return e.caFile != "" }

// tlsConfig trusts the run's certificate only.
func (e clientEnv) tlsConfig() (*tls.Config, error) {
	pemBytes, err := os.ReadFile(e.caFile)
	if err != nil {
		return nil, err
	}
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(pemBytes) {
		return nil, errors.New("no certificate in " + e.caFile)
	}
	return &tls.Config{RootCAs: pool, MinVersion: tls.VersionTLS12}, nil
}

type launcher func(ctx context.Context, env clientEnv, results *sink) error

// The browsers the harness runs, at their install paths on macOS.
const (
	chromePath  = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
	firefoxPath = "/Applications/Firefox.app/Contents/MacOS/firefox"
)

var launchers = map[string]launcher{
	"go-connect": goClient("go-connect", false),
	"go-grpc":    goClient("go-grpc", true),
	"curl":       curl,
	"chrome":     chrome,
	"firefox":    firefox,
	"safari":     safari,
	"electron":   electron,
	"ios":        ios(false),
	"ios-fresh":  ios(true),
}

// goClient follows the stream in this process, over the Connect protocol on HTTP/1.1 or over
// gRPC on cleartext HTTP/2 (with connection pings, which a stalled HTTP/2 connection needs).
func goClient(name string, grpc bool) launcher {
	return func(ctx context.Context, env clientEnv, results *sink) error {
		var events eventsv1connect.EventServiceClient
		var tlsConfig *tls.Config
		if env.tls() {
			var err error
			if tlsConfig, err = env.tlsConfig(); err != nil {
				return err
			}
		}
		if grpc {
			// HTTP/2 only (cleartext without -tls), with connection pings: a stalled HTTP/2
			// connection is otherwise reused for every new stream.
			h2 := http.DefaultTransport.(*http.Transport).Clone()
			h2.TLSClientConfig = tlsConfig
			h2.Protocols = new(http.Protocols)
			if env.tls() {
				h2.Protocols.SetHTTP2(true)
			} else {
				h2.Protocols.SetUnencryptedHTTP2(true)
			}
			h2.HTTP2 = &http.HTTP2Config{SendPingTimeout: env.watchdog / 2, PingTimeout: env.watchdog / 2}
			events = eventsv1connect.NewEventServiceClient(connect.NewClient(connecthttp.NewTransport(&http.Client{Transport: h2}, env.proxied, connecthttp.WithGRPC())))
		} else {
			// The standard library's defaults: HTTP/1.1 in cleartext, HTTP/2 over TLS, no pings.
			transport := http.DefaultTransport.(*http.Transport).Clone()
			transport.TLSClientConfig = tlsConfig
			events = eventsv1connect.NewEventServiceClient(connect.NewClient(connecthttp.NewTransport(&http.Client{Transport: transport}, env.proxied)))
		}
		r := result{Client: name}
		stats, err := client.Follow(ctx, events, 0, env.watchdog, 100*time.Millisecond,
			func(e *eventsv1.Event) bool {
				r.Sequences = append(r.Sequences, e.GetSequence())
				return e.GetSequence() < env.target
			})
		r.UserAgent = "connect-go, " + map[bool]string{false: "Connect protocol, net/http defaults", true: "gRPC on HTTP/2 with pings"}[grpc]
		r.Stats.Connections, r.Stats.CaughtUps = stats.Connections, stats.CaughtUps
		r.Stats.Heartbeats, r.Stats.Silences = stats.Heartbeats, stats.Silences
		r.Stats.MaxGapMs = int(stats.MaxGap.Milliseconds())
		if err != nil {
			r.Error = err.Error()
		}
		return env.post(ctx, r)
	}
}

// curl calls the request-response method with plain JSON, as a script would.
func curl(ctx context.Context, env clientEnv, _ *sink) error {
	args := []string{"-sS", "--fail-with-body", "-H", "Content-Type: application/json", "-d", "{}"}
	if env.tls() {
		args = append(args, "--cacert", env.caFile)
	}
	args = append(args, env.api+"/spike.events.v1.EventService/GetStatus")
	out, err := exec.CommandContext(ctx, "curl", args...).CombinedOutput()
	r := result{Client: "curl", UserAgent: "curl, Connect JSON on HTTP/1.1: " + string(out)}
	var status struct {
		LatestSequence string `json:"latestSequence"`
	}
	switch {
	case err != nil:
		r.Error = fmt.Sprintf("curl: %v: %s", err, out)
	case json.Unmarshal(out, &status) != nil:
		r.Error = "not JSON: " + string(out)
	default:
		if n, perr := strconv.ParseUint(status.LatestSequence, 10, 64); perr != nil || n == 0 {
			r.Error = "no latestSequence in " + string(out)
		}
	}
	return env.post(ctx, r)
}

// pageURL is the browser page with the API (through the proxy) and the target in its query.
func pageURL(env clientEnv, name string) string {
	q := url.Values{
		"api": {env.proxied}, "target": {strconv.FormatUint(env.target, 10)},
		"client": {name}, "watchdog": {strconv.FormatInt(env.watchdog.Milliseconds(), 10)},
	}
	return env.web + "/?" + q.Encode()
}

// Every program the harness starts has a fixed path or name; its arguments are a fixed list
// with the run's values appended.

// chrome runs headless Chrome with a throwaway profile until its page has posted a result.
func chrome(ctx context.Context, env clientEnv, results *sink) error {
	return withProfile("chrome", func(profile string) error {
		argv := []string{"--headless=new", "--no-first-run"}
		if env.tls() {
			// Trust only this run's key, in this throwaway profile.
			argv = append(argv, "--ignore-certificate-errors-spki-list="+env.spki)
		}
		argv = append(argv, "--user-data-dir="+profile, pageURL(env, "chrome"))
		return untilResult(ctx, exec.CommandContext(ctx, chromePath, argv...), results, "chrome")
	})
}

// firefox runs headless Firefox with a throwaway profile until its page has posted a result.
func firefox(ctx context.Context, env clientEnv, results *sink) error {
	if env.tls() {
		return errors.New("firefox would need the run's certificate trusted on this Mac; not run with -tls")
	}
	return withProfile("firefox", func(profile string) error {
		argv := []string{"--headless", "--no-remote", "--profile"}
		argv = append(argv, profile, pageURL(env, "firefox"))
		return untilResult(ctx, exec.CommandContext(ctx, firefoxPath, argv...), results, "firefox")
	})
}

// withProfile gives fn a new empty folder and removes it afterwards.
func withProfile(name string, fn func(profile string) error) error {
	profile, err := os.MkdirTemp("", "spike-"+name+"-")
	if err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(profile) }()
	return fn(profile)
}

// untilResult starts cmd and stops it once the client's result has arrived.
func untilResult(ctx context.Context, cmd *exec.Cmd, results *sink, name string) error {
	if err := cmd.Start(); err != nil {
		return err
	}
	exited := make(chan error, 1)
	go func() {
		exited <- cmd.Wait()
		close(exited)
	}()
	defer func() {
		_ = cmd.Process.Kill()
		<-exited
	}()
	return waitFor(ctx, results, name, exited)
}

// safari opens the page in Safari, which has no headless mode, then closes that tab.
func safari(ctx context.Context, env clientEnv, results *sink) error {
	if env.tls() {
		return errors.New("safari would need the run's certificate trusted on this Mac; not run with -tls")
	}
	argv := []string{"-a", "Safari"}
	argv = append(argv, pageURL(env, "safari"))
	if err := exec.CommandContext(ctx, "open", argv...).Run(); err != nil {
		return err
	}
	resultErr := waitFor(ctx, results, "safari", nil)
	// Safari has no "whose" filter over every tab of every window: close this run's tabs one by
	// one, and only them (the user's own tabs stay).
	script := []string{"-e"}
	script = append(script, fmt.Sprintf(`tell application "Safari"
repeat with w in windows
repeat with i from (count of tabs of w) to 1 by -1
if (URL of tab i of w) starts with %q then close tab i of w
end repeat
end repeat
end tell`, env.web))
	_ = exec.CommandContext(ctx, "osascript", script...).Run()
	return resultErr
}

// electron runs the Electron app: the stream in the main process, the events checked in a
// sandboxed page.
func electron(ctx context.Context, env clientEnv, _ *sink) error {
	dir := filepath.Join(env.root, "ts")
	locate := exec.CommandContext(ctx, "node", "--print", "require('electron')")
	locate.Dir = dir
	path, err := locate.Output()
	if err != nil {
		return fmt.Errorf("locate the Electron executable: %w", err)
	}
	// Run the executable itself so canceling the harness also stops Electron.
	executable := strings.TrimSpace(string(path))
	return withProfile("electron", func(profile string) error {
		// Relative to the ts folder, which is the program's working folder.
		argv := []string{"dist/electron/main.mjs"}
		argv = append(argv,
			"--user-data-dir="+profile, "--api="+env.proxied, "--target="+strconv.FormatUint(env.target, 10),
			"--results="+env.results, "--watchdog="+strconv.FormatInt(env.watchdog.Milliseconds(), 10),
			"--ca="+env.caFile, "--http1="+map[bool]string{true: "1", false: "0"}[env.http1])
		cmd := exec.CommandContext(ctx, executable, argv...)
		cmd.Dir = dir
		if env.tls() {
			// For the main process's fetch of /results; the stream's transport is given --ca.
			cmd.Env = append(os.Environ(), "NODE_EXTRA_CA_CERTS="+env.caFile)
		}
		out, err := cmd.CombinedOutput()
		if err != nil {
			return fmt.Errorf("electron: %w: %s", err, tail(out, 2000))
		}
		return nil
	})
}

// prepareIOS builds the iOS test before the log starts moving, so the test's start is not
// delayed by a build (which would let the whole target be written before it connects).
func prepareIOS(ctx context.Context, root string) error {
	cmd := exec.CommandContext(ctx, "xcodebuild", "build-for-testing", "-quiet",
		"-scheme", "EventClient", "-destination", "generic/platform=iOS Simulator")
	cmd.Dir = filepath.Join(root, "swift")
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("xcodebuild build-for-testing: %w: %s", err, tail(out, 2000))
	}
	return nil
}

// ios runs the Swift package's test on an iOS simulator; the test posts its own result. With
// fresh, the client opens a new URLSession after each silence.
func ios(fresh bool) launcher {
	return func(ctx context.Context, env clientEnv, _ *sink) error {
		return runIOS(ctx, env, fresh)
	}
}

func runIOS(ctx context.Context, env clientEnv, fresh bool) error {
	// The simulator: the run's own (with -tls), or an iPhone 17.
	argv := []string{"test-without-building", "-quiet", "-scheme", "EventClient",
		"-only-testing:EventClientTests/FollowTests", "-destination"}
	if env.simulator != "" {
		argv = append(argv, "platform=iOS Simulator,id="+env.simulator)
	} else {
		argv = append(argv, "platform=iOS Simulator,name=iPhone 17")
	}
	cmd := exec.CommandContext(ctx, "xcodebuild", argv...)
	cmd.Dir = filepath.Join(env.root, "swift")
	cmd.Env = append(os.Environ(),
		"TEST_RUNNER_SPIKE_API="+env.proxied,
		"TEST_RUNNER_SPIKE_RESULTS="+env.results,
		"TEST_RUNNER_SPIKE_TARGET="+strconv.FormatUint(env.target, 10),
		"TEST_RUNNER_SPIKE_WATCHDOG_MS="+strconv.FormatInt(env.watchdog.Milliseconds(), 10),
		"TEST_RUNNER_SPIKE_FRESH_SESSION="+map[bool]string{true: "1", false: "0"}[fresh])
	out, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("xcodebuild: %w: %s", err, tail(out, 2000))
	}
	return nil
}

func waitFor(ctx context.Context, results *sink, name string, exited <-chan error) error {
	for {
		ready, changed := results.watches(name)
		if ready {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case err := <-exited:
			if _, ok := results.get(name); ok {
				return nil
			}
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if err != nil {
				return fmt.Errorf("%s exited before posting its result: %w", name, err)
			}
			return fmt.Errorf("%s exited before posting its result", name)
		case <-changed:
		}
	}
}

// post sends a result to the harness, trusting the run's certificate with -tls.
func (e clientEnv) post(ctx context.Context, r result) error {
	body, err := json.Marshal(r)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, e.results, bytes.NewReader(body))
	if err != nil {
		return err
	}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	if e.tls() {
		if transport.TLSClientConfig, err = e.tlsConfig(); err != nil {
			return err
		}
	}
	resp, err := (&http.Client{Transport: transport}).Do(req)
	if err != nil {
		return err
	}
	closeErr := resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		return fmt.Errorf("result submission returned HTTP %d", resp.StatusCode)
	}
	return closeErr
}

// tail is the last n bytes of a command's output, enough to say why it failed.
func tail(out []byte, n int) []byte {
	if len(out) > n {
		return out[len(out)-n:]
	}
	return out
}

// spkiHash is the base64 SHA-256 of the certificate's public key, as Chrome's
// --ignore-certificate-errors-spki-list takes it.
func spkiHash(cert tls.Certificate) (string, error) {
	parsed, err := x509.ParseCertificate(cert.Certificate[0])
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(parsed.RawSubjectPublicKeyInfo)
	return base64.StdEncoding.EncodeToString(sum[:]), nil
}

// trustingSimulator creates and boots an iPhone simulator for this run and adds the run's
// certificate to its trust store. It returns the simulator's id.
func trustingSimulator(ctx context.Context, caFile string) (string, error) {
	out, err := exec.CommandContext(ctx, "xcrun", "simctl", "create", "schema-clients-spike",
		"com.apple.CoreSimulator.SimDeviceType.iPhone-17").Output()
	if err != nil {
		return "", fmt.Errorf("simctl create: %w", err)
	}
	id := strings.TrimSpace(string(out))
	for _, step := range []string{"boot", "bootstatus", "keychain"} {
		argv := []string{"simctl"}
		argv = append(argv, step, id)
		if step == "keychain" {
			argv = append(argv, "add-root-cert", caFile)
		}
		if out, err := exec.CommandContext(ctx, "xcrun", argv...).CombinedOutput(); err != nil {
			deleteSimulator(id)
			return "", fmt.Errorf("simctl %s: %w: %s", step, err, out)
		}
	}
	return id, nil
}

// deleteSimulator shuts the run's simulator down and deletes it; it runs as the run ends, so it
// has its own context.
func deleteSimulator(id string) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	for _, step := range []string{"shutdown", "delete"} {
		argv := []string{"simctl"}
		argv = append(argv, step, id)
		_ = exec.CommandContext(ctx, "xcrun", argv...).Run()
	}
}
