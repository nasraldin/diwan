package mcp

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestStdioListsOnlyToolsTheCallerMayUse(t *testing.T) {
	in := strings.NewReader(strings.Join([]string{
		fmt.Sprintf(`{"jsonrpc":"2.0","id":1,"method":%q,"params":{"protocolVersion":"2024-11-05"}}`, rpcInitialize),
		fmt.Sprintf(`{"jsonrpc":"2.0","method":%q}`, rpcReady),
		`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"no.such","arguments":{"password":"s3cret"}}}`,
		`{"jsonrpc":"2.0","id":"four","method":"nope"}`,
		`{`,
	}, "\n"))
	var out strings.Builder
	server := &Server{Version: "test", Now: func() time.Time { return fixedNow() }}
	if err := server.Serve(t.Context(), in, &out); err != nil {
		t.Fatal(err)
	}
	lines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(lines) != 5 {
		t.Fatalf("%d responses\n%s", len(lines), out.String())
	}
	if strings.Contains(out.String(), "s3cret") {
		t.Fatal("response leaked an argument")
	}
	if !strings.Contains(lines[0], `"id":1`) || !strings.Contains(lines[0], `"protocolVersion":"2024-11-05"`) || !strings.Contains(lines[0], `"name":"appnode"`) {
		t.Fatalf("handshake %s", lines[0])
	}
	if !strings.Contains(lines[1], `"id":2`) || !strings.Contains(lines[1], `"system.get-health"`) || strings.Contains(lines[1], `"device.list-devices"`) {
		t.Fatalf("list %s", lines[1])
	}
	if !strings.Contains(lines[2], `"id":3`) || !strings.Contains(lines[2], "unknown tool") {
		t.Fatalf("call %s", lines[2])
	}
	if !strings.Contains(lines[3], `"id":"four"`) || !strings.Contains(lines[3], "method not found") {
		t.Fatalf("unknown method %s", lines[3])
	}
	if !strings.Contains(lines[4], "parse error") {
		t.Fatalf("parse %s", lines[4])
	}
}
