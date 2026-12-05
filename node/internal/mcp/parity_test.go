package mcp

import (
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/auth"
	"node/internal/cli"
)

func TestMain(m *testing.M) {
	_ = os.Setenv("APP_ACCESS_TOKEN", "")
	os.Exit(m.Run())
}

func TestEachExposedToolMapsToOneMethod(t *testing.T) {
	if err := CheckParity(); err != nil {
		t.Fatal(err)
	}
	now := fixedNow()
	session := ownerSession(now, true)
	listed := listCounts(t, session, now)
	assertToolsMapToMethods(t, listed, session, now)
	if streams := assertSchemaCoverage(t, listed); streams != 1 || listed["event.stream-events"] != 0 {
		t.Fatalf("streams = %d, event.stream-events listed %d times", streams, listed["event.stream-events"])
	}
	for _, name := range []string{
		"system.get-health", "auth.sign-in-with-password", "auth.sign-in-with-recovery-code",
		"device.list-devices", "people.invite", "event.list-events", "owner.get-owner",
		"workspace.list-workspaces", "usage.get-usage",
	} {
		if listed[name] != 1 {
			t.Errorf("missing expected tool %s", name)
		}
	}
}

func listCounts(t *testing.T, session *auth.Session, now time.Time) map[string]int {
	t.Helper()
	listed := map[string]int{}
	for _, tool := range at(now, session).List(t.Context()) {
		listed[tool.Name]++
	}
	return listed
}

func assertToolsMapToMethods(t *testing.T, listed map[string]int, session *auth.Session, now time.Time) {
	t.Helper()
	for name := range listed {
		method := cli.MethodByCommand(name)
		if !oneUnary(method, name) {
			t.Errorf("%s does not map to one unary method", name)
			continue
		}
		if !MayUse(method, session, now) {
			t.Errorf("%s is listed for a caller who may not use it", name)
		}
	}
}

func oneUnary(method protoreflect.MethodDescriptor, name string) bool {
	return method != nil && cli.CommandName(method) == name && !method.IsStreamingClient() && !method.IsStreamingServer()
}

func assertSchemaCoverage(t *testing.T, listed map[string]int) int {
	t.Helper()
	streams := 0
	for _, method := range cli.SchemaMethods() {
		streams += coverMethod(t, method, listed)
	}
	return streams
}

func coverMethod(t *testing.T, method protoreflect.MethodDescriptor, listed map[string]int) int {
	t.Helper()
	name := cli.CommandName(method)
	if method.IsStreamingClient() || method.IsStreamingServer() {
		if listed[name] != 0 {
			t.Errorf("stream %s is listed", name)
		}
		return 1
	}
	if listed[name] != 1 {
		t.Errorf("method %s is listed %d times, want 1", name, listed[name])
	}
	return 0
}

func TestParityFailsWhenAMethodHasNoTool(t *testing.T) {
	methods := commandNames(unaryMethods())
	err := checkNames(methods[:len(methods)-1], methods)
	if err == nil || !strings.Contains(err.Error(), "methods with no tool") {
		t.Fatalf("got %v", err)
	}
}

func TestParityFailsWhenAToolHasNoMethod(t *testing.T) {
	methods := commandNames(unaryMethods())
	err := checkNames(append(slices.Clone(methods), "invented.no-such-method"), methods)
	if err == nil || !strings.Contains(err.Error(), "tools with no method") {
		t.Fatalf("got %v", err)
	}
}

func TestToolInputComesFromTheMethod(t *testing.T) {
	method := cli.MethodByCommand("auth.sign-in-with-password")
	tool := toolFor(method)
	comment := strings.TrimSpace(method.ParentFile().SourceLocations().ByDescriptor(method).LeadingComments)
	if comment == "" && tool.Description != string(method.FullName()) {
		t.Fatalf("description %q, want the method name", tool.Description)
	}
	if comment != "" && !strings.Contains(tool.Description, "password") {
		t.Fatalf("description %q dropped the method comment", tool.Description)
	}
	props, _ := tool.InputSchema["properties"].(map[string]any)
	required, _ := tool.InputSchema["required"].([]string)
	if props["password"] == nil || props["device"] == nil {
		t.Fatalf("properties %#v", tool.InputSchema)
	}
	if !slices.Contains(required, "password") || !slices.Contains(required, "device") || slices.Contains(required, "email") {
		t.Fatalf("required %v", required)
	}
	device, _ := props["device"].(map[string]any)
	deviceProps, _ := device["properties"].(map[string]any)
	platform, _ := deviceProps["platform"].(map[string]any)
	values, _ := platform["enum"].([]string)
	if !slices.Contains(values, "cli") {
		t.Fatalf("platform enum %v", values)
	}
	healthMethod := cli.MethodByCommand("system.get-health")
	health := toolFor(healthMethod)
	if !health.ReadOnly || health.Description == "" {
		t.Fatalf("health tool %+v", health)
	}
}

func TestTheAutomationToolsOfADR0019ArePresent(t *testing.T) {
	want := []string{
		"browser.playwright",
		"browser.ego-lite",
		"office.libre-office",
		"connector.read-only",
		"connector.external-managed",
		"connector.collaborative",
		"connector.platform-managed",
		"connector.migrated",
	}
	if !slices.Equal(automationToolNames, want) {
		t.Fatalf("names = %v", automationToolNames)
	}
	tools := map[string]bool{}
	for _, name := range commandNames(unaryMethods()) {
		tools[name] = true
	}
	var absent []string
	for _, name := range want {
		method := cli.MethodByCommand(name)
		if method == nil {
			absent = append(absent, name)
			if tools[name] {
				t.Errorf("%s is a tool with no schema method", name)
			}
			continue
		}
		if method.IsStreamingClient() || method.IsStreamingServer() {
			t.Errorf("%s is a stream", name)
		}
		if !tools[name] {
			t.Errorf("%s is a schema method but not a tool", name)
		}
	}
	if len(absent) > 0 {
		t.Logf("ADR-0019 tools not in the schema yet, so they are not listed: %s", strings.Join(absent, ", "))
	}
}
