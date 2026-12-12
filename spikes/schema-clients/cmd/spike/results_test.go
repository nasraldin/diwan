package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestResultSinkAcceptsOnlyBoundedClientResults(t *testing.T) {
	results := newSink()
	for _, tc := range []struct {
		method, body string
		code         int
	}{
		{http.MethodGet, "", http.StatusMethodNotAllowed},
		{http.MethodPost, "invalid JSON", http.StatusBadRequest},
		{http.MethodPost, "{}", http.StatusBadRequest},
		{http.MethodPost, strings.Repeat("x", 4<<20+1), http.StatusRequestEntityTooLarge},
		{http.MethodPost, "{\"client\":\"go-connect\",\"sequences\":[1,2]}", http.StatusNoContent},
	} {
		replied := httptest.NewRecorder()
		results.ServeHTTP(replied, httptest.NewRequest(tc.method, "/results", strings.NewReader(tc.body)))
		if replied.Code != tc.code {
			t.Errorf("%s: status %d, want %d", tc.method, replied.Code, tc.code)
		}
	}
	got, ok := results.get("go-connect")
	if !ok || len(got.Sequences) != 2 || got.Sequences[1] != 2 {
		t.Fatalf("unexpected stored result: %+v", got)
	}
	if len(results.results) != 1 {
		t.Fatal("the sink stored an invalid result")
	}
}

func TestTheHarnessRejectsGapsDuplicatesAndMissingReconnects(t *testing.T) {
	r := result{Client: "go-connect", Sequences: []uint64{1, 3, 3, 2}}
	r.Stats.Connections = 2
	r.Stats.CaughtUps = 1
	got := check(r, 4)
	if got.Pass || !got.Exercised || got.Gaps != 1 || got.Repeats != 1 || got.OutOfOrder != 2 {
		t.Fatalf("incorrect verdict: %+v", got)
	}
	r.Sequences = []uint64{1, 2, 3, 4}
	r.Stats.Connections = 1
	if got := check(r, 4); got.Pass || got.Exercised {
		t.Fatalf("a stream that never reconnected passed: %+v", got)
	}
}

func TestTheCollectorReportsFailedAndMissingClients(t *testing.T) {
	results := newSink()
	completed := make(chan clientCompletion, 3)
	completed <- clientCompletion{name: "irrelevant"}
	completed <- clientCompletion{name: "firefox", err: errors.New("launcher failed")}
	completed <- clientCompletion{name: "electron"}
	pending := map[string]bool{"firefox": true, "chrome": true, "electron": true}
	reports, err := collect(t.Context(), results, pending, completed, 4, time.Now(), 250*time.Millisecond)
	if err != nil {
		t.Fatal(err)
	}
	if len(reports) != 3 || reports["firefox"].(map[string]any)["error"] != "did not run" ||
		reports["chrome"].(map[string]any)["error"] != "timed out" ||
		reports["electron"].(map[string]any)["error"] != "did not submit a result" {
		t.Fatalf("unexpected summary: %+v", reports)
	}
	if err := verifySummary(reports); err == nil {
		t.Fatal("a failed client passed the harness")
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err := collect(ctx, newSink(), map[string]bool{"client": true}, nil, 4, time.Now(), time.Second); !errors.Is(err, context.Canceled) {
		t.Fatalf("canceled collection returned %v", err)
	}
}
