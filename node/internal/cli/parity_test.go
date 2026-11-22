package cli

import (
	"slices"
	"strings"
	"testing"
)

func TestEveryMethodHasACommandAndEveryCommandHasAMethod(t *testing.T) {
	if err := CheckParity(); err != nil {
		t.Fatal(err)
	}
	commands := MethodCommands()
	if len(commands) < 13 {
		t.Fatalf("only %d method commands: schema services are not linked", len(commands))
	}
	for _, name := range commands {
		if MethodByCommand(name) == nil {
			t.Errorf("command %q has no method", name)
		}
		if strings.ContainsAny(name, " /") || !strings.Contains(name, ".") {
			t.Errorf("command %q is not service.method kebab form", name)
		}
	}
}

func TestParityFailsWhenAMethodHasNoCommand(t *testing.T) {
	methods := methodCommandNames()
	if len(methods) == 0 {
		t.Fatal("no methods")
	}
	incomplete := slices.Clone(methods[: len(methods)-1])
	err := checkParityNames(incomplete, methods)
	if err == nil || !strings.Contains(err.Error(), "methods with no command") {
		t.Fatalf("want a missing-method failure, got %v", err)
	}
}

func TestParityFailsWhenACommandHasNoMethod(t *testing.T) {
	methods := methodCommandNames()
	err := checkParityNames(append(slices.Clone(methods), "invented.no-such-method"), methods)
	if err == nil || !strings.Contains(err.Error(), "commands with no method") {
		t.Fatalf("want an extra-command failure, got %v", err)
	}
}

func TestCommandNamesAreStableForKnownMethods(t *testing.T) {
	want := map[string]bool{
		"system.get-health":                 true,
		"auth.sign-in-with-recovery-code":   true,
		"auth.sign-in-with-password":        true,
		"device.list-devices":               true,
		"people.invite":                     true,
	}
	for _, name := range MethodCommands() {
		delete(want, name)
	}
	for name := range want {
		t.Errorf("missing expected command %q", name)
	}
}
