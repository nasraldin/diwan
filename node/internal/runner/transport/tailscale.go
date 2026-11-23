package transport

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"node/internal/runner/program"
)

// TailnetStatus is what the local tailscaled says about the tailnet (`tailscale status --json`).
type TailnetStatus struct {
	// Running is BackendState "Running".
	Running bool
	// TUN means tailscaled routes the tailnet through the system (kernel or NetworkExtension). In
	// userspace mode ordinary connections do not go through WireGuard, so it proves nothing.
	TUN   bool
	Self  Node
	Peers []Node
}

// Node is one machine in the tailnet.
type Node struct {
	// DNSName is the machine's MagicDNS name, lower case, without the trailing dot.
	DNSName string
	IPs     []string
}

// CLIPaths are where Tailscale installs its command-line tool (the macOS app; Homebrew on Apple
// silicon and Intel; Linux packages). Only these absolute paths are asked, never whatever
// `tailscale` is on PATH.
var CLIPaths = []string{
	"/Applications/Tailscale.app/Contents/MacOS/Tailscale",
	"/opt/homebrew/bin/tailscale",
	"/usr/local/bin/tailscale",
	"/usr/bin/tailscale",
}

// peer is one node in `tailscale status --json`; field names follow Tailscale's
// `ipnstate.PeerStatus`.
type peer struct {
	DNSName      string
	TailscaleIPs []string
}

func (p peer) node() Node {
	return Node{DNSName: strings.ToLower(strings.TrimSuffix(p.DNSName, ".")), IPs: p.TailscaleIPs}
}

// StatusAt asks the first command in paths that answers for the tailnet. Nil when Tailscale is
// not installed or does not answer.
func StatusAt(ctx context.Context, paths []string) *TailnetStatus {
	for _, command := range paths {
		result := program.Run(ctx, command, []string{"status", "--json"}, program.Options{Timeout: 5 * time.Second})
		if result.Missing || result.Code != 0 {
			continue
		}
		var status struct {
			BackendState string
			TUN          bool
			Self         peer
			Peer         map[string]peer
		}
		if json.Unmarshal([]byte(result.Stdout), &status) != nil {
			return nil
		}
		out := &TailnetStatus{Running: status.BackendState == "Running", TUN: status.TUN, Self: status.Self.node()}
		for _, p := range status.Peer {
			out.Peers = append(out.Peers, p.node())
		}
		return out
	}
	return nil
}

// Status asks the tailscaled of this machine, through the command-line tool at CLIPaths.
func Status(ctx context.Context) *TailnetStatus { return StatusAt(ctx, CLIPaths) }
