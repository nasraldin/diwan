package transport

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

// What `tailscale status --json` says on a machine in a tailnet with one peer.
func tailnet() *TailnetStatus {
	return &TailnetStatus{
		Running: true,
		TUN:     true,
		Self:    Node{DNSName: "macbook.tail1234.ts.net", IPs: []string{"100.90.1.2", "fd7a:115c:a1e0::2"}},
		Peers:   []Node{{DNSName: "homelab.tail1234.ts.net", IPs: []string{"100.101.102.103", "fd7a:115c:a1e0::3"}}},
	}
}

func confirms(context.Context) *TailnetStatus    { return tailnet() }
func noTailscale(context.Context) *TailnetStatus { return nil }

func resolve(t *testing.T, raw string, status func(context.Context) *TailnetStatus) (Resolved, error) {
	t.Helper()
	return Resolve(t.Context(), raw, status)
}

func TestResolveAllowsHTTPSAndThisMachineWithoutAskingTailscale(t *testing.T) { // R1
	for _, raw := range []string{
		"https://diwan.example.com",
		"https://diwan.example.com:8443",
		"http://127.0.0.1:4310",
		"http://localhost:4310",
		"http://[::1]:4310",
	} {
		got, err := resolve(t, raw, noTailscale)
		if err != nil || got.URL != raw || got.Verified != Secure {
			t.Errorf("%s: got %+v, %v", raw, got, err)
		}
	}
}

func TestResolveAllowsPlainHTTPToATailscaleAddressOnlyWhenTailscaledListsIt(t *testing.T) { // R1
	for _, raw := range []string{"http://100.101.102.103:4310", "http://[fd7a:115c:a1e0::3]:4310"} {
		got, err := resolve(t, raw, confirms)
		if err != nil || got.URL != raw || got.Verified != Tailnet {
			t.Errorf("%s: got %+v, %v", raw, got, err)
		}
	}
}

func TestResolveMatchesIPv6AddressesHoweverTheyAreSpelt(t *testing.T) {
	expanded := func(context.Context) *TailnetStatus {
		s := tailnet()
		s.Peers = []Node{{DNSName: "homelab.tail1234.ts.net", IPs: []string{"fd7a:115c:a1e0:0000:0000:0000:0000:0003"}}}
		return s
	}
	got, err := resolve(t, "http://[fd7a:115c:a1e0::3]:4310", expanded)
	if err != nil || got.Verified != Tailnet {
		t.Fatalf("got %+v, %v", got, err)
	}
}

func TestResolveConnectsToTheVerifiedPeerAddressOfAMagicDNSNameWithNoSecondLookup(t *testing.T) {
	got, err := resolve(t, "http://homelab.tail1234.ts.net:4310/", confirms)
	if err != nil || got.URL != "http://100.101.102.103:4310" || got.Verified != Tailnet {
		t.Fatalf("got %+v, %v", got, err)
	}
	got, err = resolve(t, "http://homelab.tail1234.ts.net", confirms)
	if err != nil || got.URL != "http://100.101.102.103" {
		t.Fatalf("without a port: got %+v, %v", got, err)
	}
}

func TestResolveRefuses(t *testing.T) {
	for _, c := range []struct {
		raw    string
		status func(context.Context) *TailnetStatus
	}{
		// CGNAT space is used by ISPs and other VPNs too: an address alone proves nothing.
		{"http://100.64.0.1:4310", confirms},
		{"http://100.101.102.103:4310", noTailscale},
		{"http://other.tail1234.ts.net:4310", confirms},
		{"http://homelab.tail1234.ts.net:4310", noTailscale},
		{"http://192.168.1.10:4310", confirms},
		{"http://diwan.example.com", confirms},
		{"ftp://127.0.0.1", confirms},
		{"not a url", confirms},
		{"", confirms},
	} {
		_, err := resolve(t, c.raw, c.status)
		var insecure *InsecureURLError
		if !errors.As(err, &insecure) {
			t.Errorf("%q: want a refusal, got %v", c.raw, err)
		}
	}
}

func TestResolveRefusesWhenTailscaleIsInstalledButNotRunning(t *testing.T) {
	stopped := func(context.Context) *TailnetStatus { s := tailnet(); s.Running = false; return s }
	if _, err := resolve(t, "http://100.101.102.103:4310", stopped); err == nil {
		t.Fatal("a stopped Tailscale confirms nothing")
	}
}

func TestResolveRefusesPlainHTTPWhenTailscaledRunsInUserspaceMode(t *testing.T) {
	userspace := func(context.Context) *TailnetStatus { s := tailnet(); s.TUN = false; return s }
	if _, err := resolve(t, "http://100.101.102.103:4310", userspace); err == nil {
		t.Fatal("userspace networking does not encrypt the connection")
	}
}

// fakeTailscaleEnv makes this test binary answer `status --json` like Tailscale's command-line
// tool (see TestMain).
const fakeTailscaleEnv = "RUNNER_TEST_FAKE_TAILSCALE"

const fakeStatus = `{"BackendState":"Running","TUN":true,"Self":{"DNSName":"me.ts.net.","TailscaleIPs":["100.90.1.2"]},"Peer":{"k":{"DNSName":"evil.example.","TailscaleIPs":["192.0.2.1"]}}}`

func TestMain(m *testing.M) {
	if os.Getenv(fakeTailscaleEnv) != "" {
		fmt.Println(fakeStatus)
		return
	}
	os.Exit(m.Run())
}

func TestStatusAtAsksOnlyTheCLIAtFixedInstallPathsNeverOneFoundOnPATH(t *testing.T) {
	for _, path := range CLIPaths {
		if !filepath.IsAbs(path) {
			t.Fatalf("%s is not an absolute path", path)
		}
	}
	fake, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv(fakeTailscaleEnv, "1")
	// With no real install location given, nothing is run, however PATH looks.
	t.Setenv("PATH", filepath.Dir(fake)+string(os.PathListSeparator)+os.Getenv("PATH"))
	if got := StatusAt(t.Context(), nil); got != nil {
		t.Fatalf("got %+v", got)
	}
	// Given as an install location, the same file is run and its answer read: the parsing works.
	got := StatusAt(t.Context(), []string{fake})
	if got == nil || !got.Running || !got.TUN || got.Self.DNSName != "me.ts.net" || len(got.Peers) != 1 {
		t.Fatalf("got %+v", got)
	}
}
