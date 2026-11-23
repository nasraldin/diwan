package cli

import (
	"fmt"
	"slices"
	"strings"
)

// CheckParity fails when a schema method has no command, or a method command has no method.
// Offline and packaging commands are outside this set (node-service.md §Command line).
func CheckParity() error {
	return checkParityNames(MethodCommands(), methodCommandNames())
}

func methodCommandNames() []string {
	methods := SchemaMethods()
	out := make([]string, 0, len(methods))
	for _, m := range methods {
		out = append(out, CommandName(m))
	}
	return out
}

func checkParityNames(commands, methods []string) error {
	cmdSet := uniqueSorted(commands)
	methodSet := uniqueSorted(methods)
	var missing, extra []string
	for _, m := range methodSet {
		if !slices.Contains(cmdSet, m) {
			missing = append(missing, m)
		}
	}
	for _, c := range cmdSet {
		if !slices.Contains(methodSet, c) {
			extra = append(extra, c)
		}
	}
	if len(missing) == 0 && len(extra) == 0 {
		if len(cmdSet) == 0 {
			return fmt.Errorf("cli: no schema methods registered")
		}
		return nil
	}
	var b strings.Builder
	b.WriteString("cli: method/command parity failed")
	if len(missing) > 0 {
		b.WriteString("; methods with no command: ")
		b.WriteString(strings.Join(missing, ", "))
	}
	if len(extra) > 0 {
		b.WriteString("; commands with no method: ")
		b.WriteString(strings.Join(extra, ", "))
	}
	return fmt.Errorf("%s", b.String())
}

func uniqueSorted(in []string) []string {
	out := slices.Clone(in)
	slices.Sort(out)
	return slices.Compact(out)
}
