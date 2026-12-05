package api

import (
	"context"
	"net"
	"strings"
)

// peerKey carries the transport peer of a plain HTTP request. Connect calls use CallInfo.
type peerKey struct{}

func withPeer(ctx context.Context, peer string) context.Context {
	return context.WithValue(ctx, peerKey{}, peer)
}

// localSocketPeer reports a peer that arrived on the node's Unix socket or named pipe.
// An IP address, including loopback, is not one: that path is decided by IsLoopback.
// An empty address is a local socket whose peer has no name (macOS), not a missing Connect peer.
func localSocketPeer(addr string) bool {
	if addr == "" || addr == "@" {
		return true
	}
	if strings.HasPrefix(addr, "/") || strings.HasPrefix(addr, `\`) {
		return true
	}
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return false
	}
	return host == "@" || strings.HasPrefix(host, "/") || strings.HasPrefix(host, `\`)
}

// setupCodeRequired is whether creating the owner from this peer needs the setup code.
// A local socket is this machine. Loopback TCP is too, while the node listens only on loopback.
func (a *AuthServer) setupCodeRequired(peer string) bool {
	if a.RequireSetupCode || !a.LoopbackOnly {
		return true
	}
	if localSocketPeer(peer) {
		return false
	}
	return !IsLoopback(HostName(peer))
}

// requestPeer is the address a plain HTTP request came from. A TCP host is returned without
// its port; a socket path is returned as it is.
func requestPeer(addr string) string {
	host, _, err := net.SplitHostPort(addr)
	if err == nil && net.ParseIP(host) != nil {
		return host
	}
	return addr
}
