package mcp

import (
	"fmt"
	"slices"
	"strings"

	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/cli"
)

// CheckParity fails when a unary schema method has no tool, or a tool has no method.
// Streaming methods are not tools. Names come from the descriptors, as the command line's do.
func CheckParity() error {
	var unary, streams []string
	for _, method := range cli.SchemaMethods() {
		name := cli.CommandName(method)
		if method.IsStreamingClient() || method.IsStreamingServer() {
			streams = append(streams, name)
			continue
		}
		unary = append(unary, name)
	}
	tools := commandNames(unaryMethods())
	for _, name := range streams {
		if slices.Contains(tools, name) {
			return fmt.Errorf("mcp: stream %s is a tool", name)
		}
	}
	return checkNames(tools, unary)
}

func commandNames(methods []protoreflect.MethodDescriptor) []string {
	out := make([]string, len(methods))
	for i, method := range methods {
		out[i] = cli.CommandName(method)
	}
	return out
}

func checkNames(tools, methods []string) error {
	if len(methods) == 0 {
		return fmt.Errorf("mcp: no schema methods registered")
	}
	toolSet := uniqueSorted(tools)
	methodSet := uniqueSorted(methods)
	if len(toolSet) != len(tools) {
		return fmt.Errorf("mcp: duplicate tool names")
	}
	var missing, extra []string
	for _, method := range methodSet {
		if !slices.Contains(toolSet, method) {
			missing = append(missing, method)
		}
	}
	for _, tool := range toolSet {
		if !slices.Contains(methodSet, tool) {
			extra = append(extra, tool)
		}
	}
	if len(missing) == 0 && len(extra) == 0 {
		return nil
	}
	return fmt.Errorf("mcp: methods with no tool: %s; tools with no method: %s",
		strings.Join(missing, ", "), strings.Join(extra, ", "))
}

func uniqueSorted(in []string) []string {
	out := slices.Clone(in)
	slices.Sort(out)
	return slices.Compact(out)
}
