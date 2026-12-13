package main

import (
	"errors"
	"flag"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func TestFootprintRejectsInvalidMeasurementsBeforeInstalling(t *testing.T) {
	// Execute the actual CLI in a subprocess because invalid arguments call os.Exit.
	if len(os.Args) > 2 && os.Args[2] == "--" {
		os.Args = append(os.Args[:1], os.Args[3:]...)
		flag.CommandLine = flag.NewFlagSet(os.Args[0], flag.ExitOnError)
		main()
		return
	}
	for _, tc := range []struct {
		name, option, value, message string
	}{
		{"malformed entry", "--sizes", "100,banana", "--sizes requires positive event counts"},
		{"no event counts", "--sizes", "", "--sizes requires positive event counts"},
		{"negative event count", "--sizes", "-10", "--sizes requires positive event counts"},
		{"zero events", "--sizes", "0", "--sizes requires positive event counts"},
		{"zero batch", "--batch", "0", "--batch must be positive"},
		{"incomplete profile", "--profiles", "small=512m/256m", "--profiles requires"},
		{"unknown profile option", "--profiles", "small=512m/256m/256m/preload", "--profiles requires"},
		{"duplicate profile", "--profiles", "small=512m/256m/256m,small=1g/512m/512m", "duplicate profile"},
		{"unknown memory unit", "--profiles", "small=512m/256m/256q", "--profiles requires"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			work := t.TempDir()
			cache := filepath.Join(work, "cache")
			// A plain file in place of the cache also prevents downloads if validation regresses.
			if err := os.WriteFile(cache, nil, 0o600); err != nil {
				t.Fatal(err)
			}
			command := exec.CommandContext(t.Context(), os.Args[0],
				"-test.run=^TestFootprintRejectsInvalidMeasurementsBeforeInstalling$", "--",
				"--work", work, "--cache", cache, tc.option, tc.value)
			output, err := command.CombinedOutput()
			var exit *exec.ExitError
			if !errors.As(err, &exit) || exit.ExitCode() != 2 || !strings.Contains(string(output), tc.message) {
				t.Fatalf("expected a CLI usage error for %s %q, got %v: %s", tc.option, tc.value, err, output)
			}
		})
	}
}

func TestNeo4jCodeFindsTheStatusInAWrappedError(t *testing.T) {
	cases := map[string]string{
		"TransactionExecutionLimit: timeout after 5 attempts, last error: Neo4jError: Neo.TransientError.General.MemoryPoolOutOfMemoryError (The allocation…)": "Neo.TransientError.General.MemoryPoolOutOfMemoryError",
		"Neo.ClientError.Statement.SyntaxError": "Neo.ClientError.Statement.SyntaxError",
		"connection refused":                    "",
	}
	for msg, want := range cases {
		if got := neo4jCode(msg); got != want {
			t.Errorf("neo4jCode(%q) = %q, want %q", msg, got, want)
		}
	}
}

func TestParseProfiles(t *testing.T) {
	got, err := parseProfiles("xs=512m/256m/128m,s-np=1g/512MiB/512m/nopretouch")
	if err != nil || len(got) != 2 || got[0].Name != "xs" || got[0].Limits.Heap != "512m" || got[0].Limits.TxTotal != "128m" || got[0].Limits.NoPreTouch || got[1].Limits.PageCache != "512MiB" || !got[1].Limits.NoPreTouch {
		t.Fatalf("parseProfiles = %+v, %v", got, err)
	}
}

func TestParseSizesKeepsRequestedOrder(t *testing.T) {
	got, err := parseSizes(" 10000, 1000")
	if err != nil || !slices.Equal(got, []int{10_000, 1_000}) {
		t.Fatalf("got %v, %v; wanted event counts in caller order", got, err)
	}
}
