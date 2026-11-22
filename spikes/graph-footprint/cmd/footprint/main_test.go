package main

import "testing"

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
	got := parseProfiles("xs=512m/256m/128m,s-np=1g/512m/512m/nopretouch,bad=1g")
	if len(got) != 2 || got[0].Limits.Heap != "512m" || got[0].Limits.TxTotal != "128m" || !got[1].Limits.NoPreTouch {
		t.Fatalf("parseProfiles = %+v", got)
	}
}
