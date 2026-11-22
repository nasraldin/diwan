package cli

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"buf.build/go/protovalidate"
	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/dynamicpb"

	"node/internal/schema"
)

// CallOptions are how a method command reaches the node.
type CallOptions struct {
	// BaseURL is the node's HTTP origin (http://127.0.0.1:port). Empty reads the installation.
	BaseURL string
	// Token is the access token; empty reads APP_ACCESS_TOKEN.
	Token string
	// Input is the request JSON; empty means {}.
	Input []byte
	// HTTP is the client; nil uses a short timeout.
	HTTP *http.Client
}

// Call invokes a schema method with JSON input and returns JSON that validates against the
// response message's schema rules.
func Call(ctx context.Context, method protoreflect.MethodDescriptor, opts CallOptions) ([]byte, error) {
	if method.IsStreamingClient() || method.IsStreamingServer() {
		return nil, fmt.Errorf("cli: %s is a stream; the command line covers unary methods only", method.FullName())
	}
	base := strings.TrimRight(opts.BaseURL, "/")
	if base == "" {
		return nil, fmt.Errorf("cli: no node address (pass --addr or install the node)")
	}
	input := opts.Input
	if len(input) == 0 {
		input = []byte("{}")
	}
	req := dynamicpb.NewMessage(method.Input())
	if err := schema.UnmarshalJSON(input, req); err != nil {
		return nil, fmt.Errorf("cli: request JSON: %w", err)
	}
	res := dynamicpb.NewMessage(method.Output())
	client := opts.HTTP
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Second}
	}
	c := connect.NewClient(connecthttp.NewTransport(client, base))
	token := strings.TrimSpace(opts.Token)
	if token == "" {
		token = strings.TrimSpace(os.Getenv("APP_ACCESS_TOKEN"))
	}
	if token != "" {
		var info *connect.CallInfo
		ctx, info = connect.NewClientContext(ctx)
		info.RequestHeader().Set("Authorization", "Bearer "+token)
	}
	spec := connect.Spec{
		Procedure:  "/" + string(method.Parent().FullName()) + "/" + string(method.Name()),
		StreamType: connect.StreamTypeUnary,
		Schema:     method,
	}
	if err := c.CallUnary(ctx, spec, req, res); err != nil {
		return nil, err
	}
	raw, err := schema.MarshalJSON(res)
	if err != nil {
		return nil, fmt.Errorf("cli: response JSON: %w", err)
	}
	if err := validateJSON(method.Output(), raw); err != nil {
		return nil, err
	}
	return raw, nil
}

// validateJSON checks that raw is a valid encoding of the message type and passes the schema's
// field rules (acceptance: --json output validates against the schema).
func validateJSON(desc protoreflect.MessageDescriptor, raw []byte) error {
	msg := dynamicpb.NewMessage(desc)
	if err := schema.UnmarshalJSON(raw, msg); err != nil {
		return fmt.Errorf("cli: --json output is not valid for %s: %w", desc.FullName(), err)
	}
	v, err := protovalidate.New()
	if err != nil {
		return err
	}
	if err := v.Validate(msg); err != nil {
		return fmt.Errorf("cli: --json output fails schema rules for %s: %w", desc.FullName(), err)
	}
	return nil
}
