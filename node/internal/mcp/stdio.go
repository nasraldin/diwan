package mcp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"node/internal/cli"
)

const (
	protocolCurrent = "2025-03-26"
	protocolOlder   = "2024-11-05"
	maxMessageBytes = 1 << 20
	// The protocol spells these the American way; they are not ours to rename.
	rpcInitialize = "initialize"                //nolint:misspell // MCP method name
	rpcReady      = "notifications/initialized" //nolint:misspell // MCP notification name
)

// Serve reads newline-delimited JSON-RPC on in and writes responses on out.
// A notification (no id) gets no response. Tool failures are results with isError,
// not protocol errors. Arguments are not logged.
func (s *Server) Serve(ctx context.Context, in io.Reader, out io.Writer) error {
	sc := bufio.NewScanner(in)
	sc.Buffer(make([]byte, 64*1024), maxMessageBytes)
	enc := json.NewEncoder(out)
	for sc.Scan() {
		if err := ctx.Err(); err != nil {
			return err
		}
		line := bytes.TrimSpace(sc.Bytes())
		if len(line) == 0 {
			continue
		}
		resp := s.handle(ctx, line)
		if resp == nil {
			continue
		}
		if err := enc.Encode(resp); err != nil {
			return err
		}
	}
	if err := sc.Err(); err != nil {
		return fmt.Errorf("mcp: read: %w", err)
	}
	return nil
}

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcErrorBody   `json:"error,omitempty"`
}

type rpcErrorBody struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (s *Server) handle(ctx context.Context, line []byte) any {
	var req rpcRequest
	if err := json.Unmarshal(line, &req); err != nil {
		return rpcError(json.RawMessage("null"), -32700, "parse error")
	}
	if notification(req) {
		return nil
	}
	if req.JSONRPC != "2.0" || req.Method == "" {
		return rpcError(req.ID, -32600, "invalid request")
	}
	return s.dispatch(ctx, req)
}

func notification(req rpcRequest) bool {
	id := bytes.TrimSpace(req.ID)
	return len(id) == 0 || bytes.Equal(id, []byte("null"))
}

func (s *Server) dispatch(ctx context.Context, req rpcRequest) any {
	switch req.Method {
	case rpcInitialize:
		return rpcResult(req.ID, s.handshakeResult(req.Params))
	case "tools/list":
		return rpcResult(req.ID, map[string]any{"tools": s.listed(ctx)})
	case "tools/call":
		return s.callTool(ctx, req)
	default:
		return rpcError(req.ID, -32601, "method not found")
	}
}

func (s *Server) handshakeResult(params json.RawMessage) map[string]any {
	version := s.Version
	if version == "" {
		version = "dev"
	}
	return map[string]any{
		"protocolVersion": protocolVersion(params),
		"capabilities":    map[string]any{"tools": map[string]any{}},
		"serverInfo":      map[string]any{"name": cli.ExecutableName, "version": version},
	}
}

func protocolVersion(params json.RawMessage) string {
	var body struct {
		ProtocolVersion string `json:"protocolVersion"`
	}
	if json.Unmarshal(params, &body) != nil {
		return protocolCurrent
	}
	switch body.ProtocolVersion {
	case protocolCurrent, protocolOlder:
		return body.ProtocolVersion
	default:
		return protocolCurrent
	}
}

func (s *Server) listed(ctx context.Context) []map[string]any {
	tools := s.List(ctx)
	out := make([]map[string]any, 0, len(tools))
	for _, tool := range tools {
		out = append(out, map[string]any{
			"name":        tool.Name,
			"description": tool.Description,
			"inputSchema": tool.InputSchema,
			"annotations": map[string]any{"readOnlyHint": tool.ReadOnly},
		})
	}
	return out
}

func (s *Server) callTool(ctx context.Context, req rpcRequest) any {
	var body struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if json.Unmarshal(req.Params, &body) != nil || body.Name == "" {
		return rpcError(req.ID, -32602, "invalid params")
	}
	args, err := objectOrEmpty(body.Arguments)
	if err != nil {
		return rpcError(req.ID, -32602, "arguments must be an object")
	}
	res, err := s.Call(ctx, body.Name, args)
	if errors.Is(err, errUnknownTool) {
		return rpcError(req.ID, -32602, "unknown tool")
	}
	if err != nil {
		return rpcError(req.ID, -32603, "internal error")
	}
	return rpcResult(req.ID, map[string]any{
		"content": []map[string]string{{"type": "text", "text": res.Content}},
		"isError": res.IsError,
	})
}

func objectOrEmpty(raw json.RawMessage) ([]byte, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return []byte("{}"), nil
	}
	var value any
	if err := json.Unmarshal(trimmed, &value); err != nil {
		return nil, err
	}
	if _, ok := value.(map[string]any); !ok {
		return nil, errors.New("mcp: arguments must be an object")
	}
	return trimmed, nil
}

func rpcResult(id json.RawMessage, result any) *rpcResponse {
	return &rpcResponse{JSONRPC: "2.0", ID: id, Result: result}
}

func rpcError(id json.RawMessage, code int, message string) *rpcResponse {
	return &rpcResponse{JSONRPC: "2.0", ID: id, Error: &rpcErrorBody{Code: code, Message: message}}
}
