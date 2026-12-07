package runmgr

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"syscall"
	"unicode/utf8"

	"google.golang.org/protobuf/types/known/structpb"

	"node/internal/adapters"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/outbox"
	"node/internal/runner/redact"
)

func redactFor(values []string) *redact.Redactor { return redact.NewRedactor(values) }

// emit stores one event. Seq is taken under the run's lock, so a cap notice and the stream
// cannot take the same seq. Secrets are removed before the text is shortened.
func (m *Manager) emit(box *outbox.Run, redactor *redact.Redactor, run *active, event adapters.Event) error {
	event = countable(event, m.log)
	raw, err := json.Marshal(event)
	if err != nil {
		return err
	}
	var payload any
	if err := json.Unmarshal(raw, &payload); err != nil {
		return err
	}
	payload = scrub(payload, func(text string) string { return shorten(redactor.Text(text)) })
	fields, _ := payload.(map[string]any)
	if fields == nil {
		fields = map[string]any{}
	}
	body, err := structpb.NewStruct(fields)
	if err != nil {
		return err
	}
	run.emitMu.Lock()
	defer run.emitMu.Unlock()
	ev := &domainv1.RunEvent{
		RunId: box.ID(), Seq: float64(box.NextSeq()), At: m.now().UTC().Format(stamp),
		Type: event.EventType(), Payload: body,
	}
	return box.Append(ev)
}

func countable(event adapters.Event, log interface{ Warn(string, ...any) }) adapters.Event {
	usage, ok := event.(adapters.Usage)
	if !ok {
		return event
	}
	if usageOK(usage) {
		return event
	}
	reported, _ := json.Marshal(usage)
	log.Warn("agent reported usage outside the bounds; not counted", "code", "USAGE_OUT_OF_RANGE", "reported", string(reported))
	return adapters.AgentError{Message: usageRejected, Retryable: false, Code: strPtr("USAGE_OUT_OF_RANGE")}
}

func usageOK(usage adapters.Usage) bool {
	if usage.InputTokens < 0 || usage.InputTokens > 1_000_000_000 ||
		usage.OutputTokens < 0 || usage.OutputTokens > 1_000_000_000 ||
		usage.CacheTokens < 0 || usage.CacheTokens > 1_000_000_000 {
		return false
	}
	if usage.CostUSD == nil {
		return true
	}
	cost := *usage.CostUSD
	return cost >= 0 && cost <= 100_000
}

func shorten(text string) string {
	if utf8.RuneCountInString(text) <= textMax {
		return text
	}
	return string([]rune(text)[:textMax-1]) + "…"
}

func scrub(value any, edit func(string) string) any {
	switch item := value.(type) {
	case string:
		return edit(item)
	case []any:
		for i := range item {
			item[i] = scrub(item[i], edit)
		}
		return item
	case map[string]any:
		for key, child := range item {
			if child == nil {
				delete(item, key)
				continue
			}
			item[key] = scrub(child, edit)
		}
		return item
	default:
		return value
	}
}

// runLog is one run's log file. A write error fails that run, not the runner.
type runLog struct {
	path   string
	file   *os.File
	max    int64
	n      int64
	full   bool
	broken error
	failed error
	mu     sync.Mutex
	onFail func(error)
}

func openLog(path string, byteLimit int64, onFail func(error)) (*runLog, error) {
	dir := filepath.Clean(filepath.Dir(path))
	name := filepath.Base(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	file, err := root.OpenFile(name, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		// A folder where the file should be (the run's id used as a directory) cannot be
		// written. The run still starts: the first line fails it, not the runner.
		if errors.Is(err, syscall.EISDIR) {
			return &runLog{path: path, max: byteLimit, onFail: onFail, broken: err}, nil
		}
		return nil, err
	}
	return &runLog{path: path, file: file, max: byteLimit, onFail: onFail}, nil
}

func (l *runLog) write(line string) {
	l.mu.Lock()
	if l.broken != nil {
		err := l.broken
		l.mu.Unlock()
		l.fail(err)
		return
	}
	if l.failed != nil || l.full {
		l.mu.Unlock()
		return
	}
	if l.n+int64(len(line)) > l.max {
		l.full = true
		_, _ = fmt.Fprintf(l.file, "[Diwan: this run's log reached its limit of %d bytes; later output is not kept here]\n", l.max)
		l.mu.Unlock()
		return
	}
	_, err := l.file.WriteString(line)
	if err != nil {
		l.mu.Unlock()
		l.fail(err)
		return
	}
	l.n += int64(len(line))
	l.mu.Unlock()
}

func (l *runLog) fail(err error) {
	l.mu.Lock()
	if l.failed != nil {
		l.mu.Unlock()
		return
	}
	l.failed = err
	l.mu.Unlock()
	if l.onFail != nil {
		l.onFail(err)
	}
}

func (l *runLog) end() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.file == nil {
		return nil
	}
	err := l.file.Close()
	l.file = nil
	return err
}

func (l *runLog) failure() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.failed
}
