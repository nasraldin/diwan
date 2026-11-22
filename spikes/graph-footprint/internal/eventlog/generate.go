// Package eventlog writes and reads the spike's sample event log: a synthetic software project
// shaped like what the knowledge graph is built from (tasks, people, runs, files, commits,
// decisions, documents). The same seed and size always give the same log.
package eventlog

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
)

// Event is one line of the log.
type Event struct {
	Seq  int            `json:"seq"`
	Type string         `json:"type"`
	Data map[string]any `json:"data"`
}

// Generate writes exactly n events to path.
func Generate(path string, n int, seed uint64) error {
	f, err := inFolder(path, func(root *os.Root, name string) (*os.File, error) { return root.Create(name) })
	if err != nil {
		return err
	}
	w := bufio.NewWriterSize(f, 1<<20)
	enc := json.NewEncoder(w)
	g := &gen{rng: &splitmix{state: seed}, enc: enc, n: n}
	for g.seq < n {
		g.task()
	}
	if err := w.Flush(); err != nil {
		_ = f.Close()
		return err
	}
	return f.Close()
}

type gen struct {
	rng                         *splitmix
	enc                         *json.Encoder
	seq, n                      int
	tasks, runs, files, commits int
	decisions, docs             int
	err                         error
}

func (g *gen) emit(t string, data map[string]any) {
	if g.seq >= g.n || g.err != nil {
		return
	}
	g.seq++
	g.err = g.enc.Encode(Event{Seq: g.seq, Type: t, Data: data})
}

func (g *gen) file() string {
	// Most work touches recent files; some touches old ones.
	if g.files == 0 || g.rng.IntN(4) == 0 {
		g.files++
		return fmt.Sprintf("src/pkg%03d/file%06d.go", g.files%300, g.files)
	}
	back := min(g.files, 1+g.rng.IntN(2000))
	i := g.files - g.rng.IntN(back)
	return fmt.Sprintf("src/pkg%03d/file%06d.go", i%300, i)
}

// task writes one task's life: created, assigned, dependencies, runs with files and commits,
// and now and then a decision or a document.
func (g *gen) task() {
	g.tasks++
	key := fmt.Sprintf("T-%07d", g.tasks)
	g.emit("task.created", map[string]any{"task": key, "title": "Task " + key, "at": g.seq})
	g.emit("task.assigned", map[string]any{"task": key, "person": fmt.Sprintf("person-%02d", g.rng.IntN(25))})
	for range g.rng.IntN(3) {
		if g.tasks > 1 {
			dep := 1 + g.rng.IntN(g.tasks-1)
			g.emit("task.depends", map[string]any{"task": key, "on": fmt.Sprintf("T-%07d", dep)})
		}
	}
	for range 1 + g.rng.IntN(4) {
		g.runs++
		run := fmt.Sprintf("R-%08d", g.runs)
		g.emit("run.started", map[string]any{"run": run, "task": key, "agent": []string{"claude-code", "codex"}[g.rng.IntN(2)]})
		touched := make([]string, 0, 16)
		for range 3 + g.rng.IntN(12) {
			path := g.file()
			touched = append(touched, path)
			g.emit("run.touched", map[string]any{"run": run, "file": path})
		}
		for range 1 + g.rng.IntN(2) {
			g.commits++
			n := 1 + g.rng.IntN(len(touched))
			g.emit("commit.made", map[string]any{"commit": fmt.Sprintf("%040x", g.commits), "run": run, "files": touched[:n]})
		}
	}
	if g.tasks%40 == 0 {
		g.decisions++
		var governs []string
		for range 3 + g.rng.IntN(8) {
			governs = append(governs, fmt.Sprintf("T-%07d", 1+g.rng.IntN(g.tasks)))
		}
		g.emit("decision.recorded", map[string]any{"decision": fmt.Sprintf("ADR-%04d", g.decisions), "tasks": governs})
	}
	if g.tasks%10 == 0 {
		g.docs++
		g.emit("doc.linked", map[string]any{"doc": fmt.Sprintf("docs/page%05d.md", g.docs), "file": g.file()})
	}
}

// Read calls fn for each event in the log, in order.
func Read(path string, fn func(Event) error) error {
	f, err := inFolder(path, func(root *os.Root, name string) (*os.File, error) { return root.Open(name) })
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	dec := json.NewDecoder(bufio.NewReaderSize(f, 1<<20))
	for {
		var e Event
		if err := dec.Decode(&e); err == io.EOF {
			return nil
		} else if err != nil {
			return err
		}
		if err := fn(e); err != nil {
			return err
		}
	}
}

// splitmix is SplitMix64: a small deterministic generator, so the same seed gives the same
// sample on every machine. It is for sample data only, never for anything secret.
type splitmix struct{ state uint64 }

func (s *splitmix) next() uint64 {
	s.state += 0x9e3779b97f4a7c15
	z := s.state
	z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9
	z = (z ^ (z >> 27)) * 0x94d049bb133111eb
	return z ^ (z >> 31)
}

// IntN returns a number in [0, n); n must be at least 1 (and is, for every caller).
func (s *splitmix) IntN(n int) int {
	if n < 1 {
		return 0
	}
	v := s.next() % uint64(n)
	if v > math.MaxInt {
		return 0 // cannot happen: v < n
	}
	return int(v)
}

// inFolder opens the file at path through an os.Root on its folder, so the name cannot lead
// anywhere else.
func inFolder(path string, open func(*os.Root, string) (*os.File, error)) (*os.File, error) {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return open(root, filepath.Base(path))
}
