// Package transport decides where a runner may reach its server (docs/14 §3c, ADR-0015). The
// channel carries run events and commands, and enrolment carries a one-time token, so the path
// must be encrypted.
package transport

import (
	"context"
	"fmt"
	"net"
	"net/netip"
	"net/url"
	"strings"
)

// InsecureURLError means the server URL would send the runner channel, or the enrolment token,
// over an open network.
type InsecureURLError struct {
	URL    string
	Reason string
}

func (e *InsecureURLError) Error() string {
	return fmt.Sprintf("%s can’t be used: %s Use https, or the server's Tailscale address or MagicDNS name while Tailscale is running on this machine.", e.URL, e.Reason)
}

// Verified says how a server URL was accepted.
type Verified string

const (
	// Secure is https, or a plain-http address on this machine.
	Secure Verified = "secure"
	// Tailnet is plain http to a node tailscaled confirmed.
	Tailnet Verified = "tailnet"
)

// Resolved is an accepted server URL.
type Resolved struct {
	// URL is where to connect, without a trailing slash: for a MagicDNS name, the verified
	// peer's address instead.
	URL      string
	Verified Verified
}

// Resolve checks raw against the rules and returns where to connect:
//   - https anywhere;
//   - plain http to this machine (loopback: the node's own server);
//   - plain http to a Tailscale address or MagicDNS name only when the local tailscaled is
//     running and lists it as this node or a peer: WireGuard then encrypts it end to end. An
//     address in 100.64.0.0/10 or a `*.ts.net` spelling alone proves nothing (ISPs and other
//     VPNs use that range too). A MagicDNS name is replaced by the peer's verified address, so
//     the connection goes exactly where tailscaled said, with no second DNS lookup.
//
// Everything else is refused. tailnet asks the local tailscaled; nil means Tailscale is not
// installed or does not answer.
func Resolve(ctx context.Context, raw string, tailnet func(context.Context) *TailnetStatus) (Resolved, error) {
	refuse := func(reason string) (Resolved, error) {
		return Resolved{}, &InsecureURLError{URL: raw, Reason: reason}
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return refuse("it is not a URL.")
	}
	switch u.Scheme {
	case "https":
		return Resolved{URL: trimmed(u), Verified: Secure}, nil
	case "http":
	default:
		return refuse("only https, or http over Tailscale, is allowed.")
	}
	host := strings.ToLower(u.Hostname())
	if isLoopback(host) {
		return Resolved{URL: trimmed(u), Verified: Secure}, nil
	}
	status := tailnet(ctx)
	if status == nil || !status.Running {
		return refuse("it is plain http and Tailscale is not running here.")
	}
	if !status.TUN {
		// Userspace networking: our connection would not go through WireGuard.
		return refuse("it is plain http and Tailscale runs in userspace mode here, so the connection would not be encrypted.")
	}
	nodes := append([]Node{status.Self}, status.Peers...)
	if addr, err := netip.ParseAddr(host); err == nil {
		if !hasAddress(nodes, addr) {
			return refuse("it is plain http and that address is not in your tailnet.")
		}
		return Resolved{URL: trimmed(u), Verified: Tailnet}, nil
	}
	address, ok := peerAddress(nodes, host)
	if !ok {
		return refuse("it is plain http and that name is not in your tailnet.")
	}
	if port := u.Port(); port != "" {
		u.Host = net.JoinHostPort(address.String(), port)
	} else if address.Is6() {
		u.Host = "[" + address.String() + "]"
	} else {
		u.Host = address.String()
	}
	return Resolved{URL: trimmed(u), Verified: Tailnet}, nil
}

func trimmed(u *url.URL) string { return strings.TrimSuffix(u.String(), "/") }

func isLoopback(host string) bool {
	if host == "localhost" || strings.HasSuffix(host, ".localhost") {
		return true
	}
	addr, err := netip.ParseAddr(host)
	return err == nil && addr.IsLoopback()
}

// hasAddress reports whether one of nodes has addr, however either is spelt.
func hasAddress(nodes []Node, addr netip.Addr) bool {
	for _, n := range nodes {
		for _, ip := range n.IPs {
			if other, err := netip.ParseAddr(ip); err == nil && other == addr {
				return true
			}
		}
	}
	return false
}

// peerAddress is the address of the node named host: its IPv4 address, else its first one.
func peerAddress(nodes []Node, host string) (netip.Addr, bool) {
	for _, n := range nodes {
		if n.DNSName == "" || n.DNSName != host {
			continue
		}
		var first netip.Addr
		for _, ip := range n.IPs {
			addr, err := netip.ParseAddr(ip)
			if err != nil {
				continue
			}
			if addr.Is4() {
				return addr, true
			}
			if !first.IsValid() {
				first = addr
			}
		}
		return first, first.IsValid()
	}
	return netip.Addr{}, false
}
