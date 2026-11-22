// Package outbox keeps a run's events on disk until the server has stored them (docs/03 §6:
// “runners reconnect and replay buffered events”).
//
// Each run has a folder under the outbox, named by its run id:
//
//	events.jsonl  append-only, one event per line, fsynced before an event counts as written
//	acked         the highest seq the server confirmed
//	closed        the run writes nothing more
//	meta.json     the run's project and when it was made
//
// Once enough acked events pile up the file is rewritten without them, so it holds only what the
// server still lacks. A torn last line (power loss, or a kill, during a write) is dropped when the
// run is loaded. When a run is removed a tombstone stays in `.ended`, so a late or repeated start
// of the same run is refused instead of run again.
package outbox
