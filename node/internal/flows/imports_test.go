package flows

import (
	"os/exec"
	"strings"
	"testing"
)

// The engine sits behind this package (ADR-0026 point 1): only node/internal/flows/temporal
// may import Temporal's SDK, server or API, in its code or its tests.
func TestOnlyTheTemporalPackageImportsTemporal(t *testing.T) {
	out, err := exec.CommandContext(t.Context(), "go", "list", "-f",
		`{{.ImportPath}}{{range .Imports}} {{.}}{{end}}{{range .TestImports}} {{.}}{{end}}{{range .XTestImports}} {{.}}{{end}}`,
		"node/...").Output()
	if err != nil {
		t.Fatalf("go list: %v", err)
	}
	checked := 0
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		checked++
		pkg := fields[0]
		if pkg == "node/internal/flows/temporal" {
			continue
		}
		for _, imp := range fields[1:] {
			if strings.HasPrefix(imp, "go.temporal.io/") {
				t.Errorf("%s imports %s: only node/internal/flows/temporal may", pkg, imp)
			}
		}
	}
	if checked < 10 {
		t.Fatalf("go list named %d packages; the check cannot be trusted", checked)
	}
}
