package eventlog

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestGenerateIsReproducibleAndExact(t *testing.T) {
	dir := t.TempDir()
	a, b, c := filepath.Join(dir, "a.jsonl"), filepath.Join(dir, "b.jsonl"), filepath.Join(dir, "c.jsonl")
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if err := Generate(a, 5000, 7); err != nil {
		t.Fatal(err)
	}
	if err := Generate(b, 5000, 7); err != nil {
		t.Fatal(err)
	}
	if err := Generate(c, 5000, 8); err != nil {
		t.Fatal(err)
	}
	ra, _ := root.ReadFile("a.jsonl")
	rb, _ := root.ReadFile("b.jsonl")
	rc, _ := root.ReadFile("c.jsonl")
	if !bytes.Equal(ra, rb) {
		t.Fatal("the same seed gave different logs")
	}
	if bytes.Equal(ra, rc) {
		t.Fatal("different seeds gave the same log")
	}
	count, last := 0, 0
	types := map[string]bool{}
	if err := Read(a, func(e Event) error {
		count++
		if e.Seq != last+1 {
			t.Fatalf("event %d has sequence %d", count, e.Seq)
		}
		last = e.Seq
		types[e.Type] = true
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	if count != 5000 {
		t.Fatalf("read %d events, want 5000", count)
	}
	for _, want := range []string{"task.created", "task.assigned", "run.started", "run.touched", "commit.made", "decision.recorded", "doc.linked"} {
		if !types[want] {
			t.Errorf("no %s event in 5000", want)
		}
	}
}
