package api

import "testing"

func TestLocalSocketPeerNeedsNoSetupCode(t *testing.T) {
	loopback := &AuthServer{LoopbackOnly: true}
	for _, peer := range []string{"", "@", "/tmp/diwan-node.sock", `\\.\pipe\diwan-node`, `\\.\pipe\diwan-node`} {
		if loopback.setupCodeRequired(peer) {
			t.Errorf("%q required a setup code on a loopback-only node", peer)
		}
	}
	if loopback.setupCodeRequired("192.0.2.10") != true {
		t.Fatal("a remote address was treated as this machine")
	}
	if loopback.setupCodeRequired("127.0.0.1") {
		t.Fatal("loopback TCP required a setup code")
	}
	beyond := &AuthServer{LoopbackOnly: false}
	if !beyond.setupCodeRequired("/tmp/diwan-node.sock") || !beyond.setupCodeRequired("127.0.0.1") {
		t.Fatal("a node that listens beyond loopback must ask every peer for the code")
	}
	forced := &AuthServer{LoopbackOnly: true, RequireSetupCode: true}
	if !forced.setupCodeRequired("@") {
		t.Fatal("RequireSetupCode was ignored")
	}
}

func TestCodeNeededWithoutAPeerStillAsks(t *testing.T) {
	a := &AuthServer{LoopbackOnly: true}
	if !a.codeNeeded(t.Context()) {
		t.Fatal("a call with no peer was treated as local")
	}
}
