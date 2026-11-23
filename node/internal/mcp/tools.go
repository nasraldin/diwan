package mcp

import (
	"strings"

	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"

	"node/internal/cli"

	// Register every service file so the tool list sees the whole schema (ADR-0025).
	_ "node/internal/gen/app/auth/v1"
	_ "node/internal/gen/app/devices/v1"
	_ "node/internal/gen/app/events/v1"
	_ "node/internal/gen/app/owner/v1"
	_ "node/internal/gen/app/people/v1"
	_ "node/internal/gen/app/system/v1"
	_ "node/internal/gen/app/usage/v1"
	_ "node/internal/gen/app/workspaces/v1"
)

// Tool is one schema method offered to an agent.
type Tool struct {
	Name        string
	Description string
	InputSchema map[string]any
	ReadOnly    bool
	method      protoreflect.MethodDescriptor
}

func unaryMethods() []protoreflect.MethodDescriptor {
	var out []protoreflect.MethodDescriptor
	for _, method := range cli.SchemaMethods() {
		if method.IsStreamingClient() || method.IsStreamingServer() {
			continue
		}
		out = append(out, method)
	}
	return out
}

func toolFor(method protoreflect.MethodDescriptor) Tool {
	return Tool{
		Name:        cli.CommandName(method),
		Description: methodDescription(method),
		InputSchema: inputSchema(method.Input()),
		ReadOnly:    readOnly(method),
		method:      method,
	}
}

func readOnly(method protoreflect.MethodDescriptor) bool {
	opts, ok := method.Options().(*descriptorpb.MethodOptions)
	if !ok || opts == nil {
		return false
	}
	return opts.GetIdempotencyLevel() == descriptorpb.MethodOptions_NO_SIDE_EFFECTS
}

func methodDescription(method protoreflect.MethodDescriptor) string {
	text := strings.TrimSpace(method.ParentFile().SourceLocations().ByDescriptor(method).LeadingComments)
	if text == "" {
		return string(method.FullName())
	}
	return strings.Join(strings.Fields(text), " ")
}

func procedureOf(method protoreflect.MethodDescriptor) string {
	return "/" + string(method.Parent().FullName()) + "/" + string(method.Name())
}
