package cli

import (
	"fmt"
	"strings"
	"unicode"

	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	// Register every service file so SchemaMethods sees them (ADR-0025).
	_ "node/internal/gen/app/auth/v1"
	_ "node/internal/gen/app/devices/v1"
	_ "node/internal/gen/app/people/v1"
	_ "node/internal/gen/app/runners/v1"
	_ "node/internal/gen/app/runs/v1"
	_ "node/internal/gen/app/system/v1"
)

// schemaPackage is the prefix of every package of the node's schema (proto/app/...).
const schemaPackage = "app."

// SchemaMethods are every RPC of every service in the node's schema (app.*).
func SchemaMethods() []protoreflect.MethodDescriptor {
	var methods []protoreflect.MethodDescriptor
	protoregistry.GlobalFiles.RangeFiles(func(f protoreflect.FileDescriptor) bool {
		if !strings.HasPrefix(string(f.Package()), schemaPackage) {
			return true
		}
		for i := range f.Services().Len() {
			s := f.Services().Get(i)
			for j := range s.Methods().Len() {
				methods = append(methods, s.Methods().Get(j))
			}
		}
		return true
	})
	return methods
}

// CommandName is the CLI name for a method: "<service>.<method>" in kebab-case
// (SystemService.GetHealth → system.get-health).
func CommandName(m protoreflect.MethodDescriptor) string {
	svc := string(m.Parent().Name())
	svc = strings.TrimSuffix(svc, "Service")
	return kebab(svc) + "." + kebab(string(m.Name()))
}

// MethodByCommand finds the schema method for a command name, or nil.
func MethodByCommand(name string) protoreflect.MethodDescriptor {
	for _, m := range SchemaMethods() {
		if CommandName(m) == name {
			return m
		}
	}
	return nil
}

// MethodCommands are the command names for every schema method, one each.
func MethodCommands() []string {
	methods := SchemaMethods()
	out := make([]string, 0, len(methods))
	seen := make(map[string]protoreflect.FullName, len(methods))
	for _, m := range methods {
		name := CommandName(m)
		if other, ok := seen[name]; ok {
			panic(fmt.Sprintf("cli: command %q maps to both %s and %s", name, other, m.FullName()))
		}
		seen[name] = m.FullName()
		out = append(out, name)
	}
	return out
}

// OfflineCommands are lifecycle commands that need no running node (and are not schema methods).
func OfflineCommands() []string {
	return []string{"status", "start", "stop", "logs", "doctor"}
}

func kebab(s string) string {
	var b strings.Builder
	for i, r := range s {
		if unicode.IsUpper(r) {
			if i > 0 {
				b.WriteByte('-')
			}
			b.WriteRune(unicode.ToLower(r))
			continue
		}
		b.WriteRune(r)
	}
	return b.String()
}
