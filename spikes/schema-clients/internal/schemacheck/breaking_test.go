// Package schemacheck holds the test that the breaking-change check refuses a breaking edit to
// the schema and accepts the schema as it is.
package schemacheck

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

const schemaFile = "proto/spike/events/v1/events.proto"

// moduleRoot is the spike's folder: the one with buf.yaml, two levels up from this package.
func moduleRoot(t *testing.T) string {
	t.Helper()
	root, err := filepath.Abs(filepath.Join("..", ".."))
	if err != nil {
		t.Fatal(err)
	}
	return root
}

// check is one `buf breaking` run: the module in dir against the recorded baseline.
type check struct{ dir, baseline string }

// run runs it from the spike's folder, where go.mod declares the buf tool.
func (c check) run(t *testing.T) (string, error) {
	t.Helper()
	argv := []string{"tool", "buf", "breaking"}
	argv = append(argv, c.dir, "--against", c.baseline)
	cmd := exec.CommandContext(t.Context(), "go", argv...)
	cmd.Dir = moduleRoot(t)
	out, err := cmd.CombinedOutput()
	return string(out), err
}

// copyModule copies buf.yaml and the schema into a temporary module, with edit applied to the
// schema's text.
func copyModule(t *testing.T, edit func(string) string) string {
	t.Helper()
	// Both sides are opened as roots, so no name can reach outside them.
	from, err := os.OpenRoot(moduleRoot(t))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = from.Close() }()
	dir := t.TempDir()
	to, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = to.Close() }()
	for _, name := range []string{"buf.yaml", schemaFile} {
		data, err := from.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		text := string(data)
		if name == schemaFile {
			text = edit(text)
		}
		if err := to.MkdirAll(filepath.Dir(name), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := to.WriteFile(name, []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func TestBreakingCheck(t *testing.T) {
	baseline := filepath.Join(moduleRoot(t), "baseline", "events.binpb")
	cases := []struct {
		name     string
		edit     func(string) string
		breaking bool
		mentions string
	}{
		{"unchanged", func(s string) string { return s }, false, ""},
		{"adding a field is compatible", func(s string) string {
			return strings.Replace(s, "  bytes payload = 4;\n", "  bytes payload = 4;\n  string source = 5;\n", 1)
		}, false, ""},
		{"renumbering a field", func(s string) string {
			return strings.Replace(s, "uint64 after_sequence = 1;", "uint64 after_sequence = 2;", 1)
		}, true, "after_sequence"},
		{"removing a field", func(s string) string {
			return strings.Replace(s, "  bytes payload = 4;\n", "", 1)
		}, true, "payload"},
		{"changing a field's type", func(s string) string {
			return strings.Replace(s, "uint64 latest_sequence = 1;", "string latest_sequence = 1;", 1)
		}, true, "latest_sequence"},
		{"removing a method", func(s string) string {
			start := strings.Index(s, "  // The log's state")
			end := strings.Index(s, "  // Every event after")
			return s[:start] + s[end:]
		}, true, "GetStatus"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			out, err := check{dir: copyModule(t, tc.edit), baseline: baseline}.run(t)
			if tc.breaking && err == nil {
				t.Fatalf("buf breaking accepted a breaking change:\n%s", out)
			}
			if !tc.breaking && err != nil {
				t.Fatalf("buf breaking refused a compatible schema: %v\n%s", err, out)
			}
			if !strings.Contains(out, tc.mentions) {
				t.Fatalf("buf breaking output does not name %q:\n%s", tc.mentions, out)
			}
		})
	}
}
