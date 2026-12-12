package main

import (
	"encoding/json"
	"io"
	"net/http"
	"sync"
)

// result is what a client posts when it has followed the stream to the target.
type result struct {
	Client    string   `json:"client"`
	Sequences []uint64 `json:"sequences"`
	Stats     struct {
		Connections int `json:"connections"`
		CaughtUps   int `json:"caughtUps"`
		Heartbeats  int `json:"heartbeats"`
		Silences    int `json:"silences"`
		MaxGapMs    int `json:"maxGapMs"`
	} `json:"stats"`
	UserAgent string `json:"userAgent"`
	Error     string `json:"error,omitempty"`
}

// verdict is the harness's own check of a result: every sequence number from 1 to the target,
// once each, in order.
type verdict struct {
	Received   int
	Gaps       int
	Repeats    int
	OutOfOrder int
	// Exercised is true when the client lost the stream at least once and caught up at least
	// once: a run that never broke proves nothing about resuming.
	Exercised bool
	Pass      bool
}

func check(r result, target uint64) verdict {
	v := verdict{Received: len(r.Sequences)}
	if r.Client == "curl" { // a request-response call: no stream to check
		v.Pass = r.Error == ""
		return v
	}
	seen := make(map[uint64]bool, len(r.Sequences))
	var last uint64
	for _, s := range r.Sequences {
		if seen[s] {
			v.Repeats++
		}
		seen[s] = true
		if s <= last {
			v.OutOfOrder++
		}
		last = max(last, s)
	}
	for s := uint64(1); s <= target; s++ {
		if !seen[s] {
			v.Gaps++
		}
	}
	v.Exercised = r.Stats.Connections >= 2 && r.Stats.CaughtUps >= 1
	v.Pass = v.Exercised && r.Error == "" && v.Gaps == 0 && v.Repeats == 0 && v.OutOfOrder == 0 &&
		uint64(len(r.Sequences)) == target
	return v
}

// sink collects results posted to /results.
type sink struct {
	mu      sync.Mutex
	results map[string]result
	changed chan struct{}
}

func newSink() *sink {
	return &sink{results: map[string]result{}, changed: make(chan struct{})}
}

func (s *sink) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4<<20))
	if err != nil {
		http.Error(w, "body too large", http.StatusRequestEntityTooLarge)
		return
	}
	var res result
	if err := json.Unmarshal(body, &res); err != nil || res.Client == "" {
		http.Error(w, "not a result", http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	w.WriteHeader(http.StatusNoContent)
	if err := http.NewResponseController(w).Flush(); err != nil {
		return
	}
	s.results[res.Client] = res
	close(s.changed)
	s.changed = make(chan struct{})
}

func (s *sink) get(client string) (result, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.results[client]
	return r, ok
}

// watches returns the current result state and a notification for the next change.
func (s *sink) watches(client string) (bool, <-chan struct{}) {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, ok := s.results[client]
	return ok, s.changed
}
