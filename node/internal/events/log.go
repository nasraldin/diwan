package events

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"

	"buf.build/go/protovalidate"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"
	"google.golang.org/protobuf/types/known/structpb"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
)

// Channel is the PostgreSQL channel an append notifies, with the log's new head, when it commits.
// Every copy of the node listens on it (Notifier), so a stream sees an event whichever copy wrote
// it. The TypeScript server's channel carries the product's name; this one does not (ADR-0022).
const Channel = "events_appended"

// Executor runs statements: a pool, a connection or a transaction (auth.Executor's methods).
type Executor interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Beginner starts transactions.
type Beginner interface {
	Executor
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Event is one event to append: its type (a DomainEvent variant: "device.updated", "run.event",
// …) and its payload, the variant's payload message. The log assigns seq and at.
type Event struct {
	Type    string
	Payload proto.Message
}

// ErrInvalidEvent is an event that does not match its contract (packages/contracts DomainEvent):
// an unknown type, a payload of another message, or one that breaks the schema's rules. Nothing
// of the append is written.
var ErrInvalidEvent = errors.New("events: the event does not match its contract")

// StoredEventError is a stored event that no longer matches its contract (a contract change
// without a data migration). Readers stop at it rather than skip it: the stream promises every
// event, in order.
type StoredEventError struct {
	Seq int64
	Err error
}

func (e *StoredEventError) Error() string {
	return fmt.Sprintf("events: stored event %d does not match DomainEvent; migrate its payload: %v", e.Seq, e.Err)
}

func (e *StoredEventError) Unwrap() error { return e.Err }

// Page is a page of the log, oldest first (packages/contracts EventPage).
type Page struct {
	Events []*domainv1.DomainEvent
	// LastSeq is the seq of the last event in the page, or `after` when it is empty.
	LastSeq int64
	HasMore bool
}

// Log is the append-only event log (docs/03 §4): apps/server/src/events/log.ts. Every published
// state change goes through Append, in the transaction that makes the change; clients read it
// back with List and the stream (Follow).
type Log struct {
	DB Beginner
}

// validator applies the schema's rules; made once.
var validator = sync.OnceValues(func() (protovalidate.Validator, error) { return protovalidate.New() })

// Append validates events and appends them in order, in tx (nil: a transaction of its own), and
// returns them as stored, in input order. Append last in a caller's transaction: it locks the
// log's head until the transaction commits, which is what hands seqs out gapless and in commit
// order, so every other writer waits for it.
//
// A run event already in the log (the same runId and seq, replayed by a reconnecting runner) is
// not written again: the stored one is returned in its place.
func (l *Log) Append(ctx context.Context, tx Executor, events ...Event) ([]*domainv1.DomainEvent, error) {
	if len(events) == 0 {
		return nil, nil
	}
	in := make([]input, len(events))
	for i, e := range events {
		p, err := prepare(e)
		if err != nil {
			return nil, err
		}
		in[i] = p
	}
	if tx != nil {
		return write(ctx, tx, in)
	}
	own, err := l.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = own.Rollback(ctx) }()
	out, err := write(ctx, own, in)
	if err != nil {
		return nil, err
	}
	return out, own.Commit(ctx)
}

// input is an event checked and ready to write.
type input struct {
	typ     string
	payload []byte
	// runID and runSeq name a run event (its payload's runId and seq).
	runID  string
	runSeq int64
}

func (in input) runKey() string { return in.runID + "#" + strconv.FormatInt(in.runSeq, 10) }

// prepare checks e against its typed variant and writes its payload as packages/contracts would.
func prepare(e Event) (input, error) {
	if e.Payload == nil {
		return input{}, fmt.Errorf("%w: %s has no payload", ErrInvalidEvent, e.Type)
	}
	payload, err := schema.MarshalJSON(e.Payload)
	if err != nil {
		return input{}, err
	}
	in := input{typ: e.Type, payload: payload}
	// The published shape, with the placeholders the log overwrites (log.ts PENDING).
	if err := check(0, "1970-01-01T00:00:00Z", e.Type, payload); err != nil {
		return input{}, errors.Join(ErrInvalidEvent, err)
	}
	if e.Type == "run.event" {
		var ref struct {
			RunID string `json:"runId"`
			Seq   int64  `json:"seq"`
		}
		if err := json.Unmarshal(payload, &ref); err != nil {
			return input{}, errors.Join(ErrInvalidEvent, err)
		}
		in.runID, in.runSeq = ref.RunID, ref.Seq
	}
	return in, nil
}

// check reads the event into the typed variant of its type and applies the schema's rules.
func check(seq int64, at, typ string, payload []byte) error {
	variant, err := protoregistry.GlobalTypes.FindMessageByName(protoreflect.FullName("app.domain.v1.DomainEvent" + pascal(typ)))
	if err != nil {
		return fmt.Errorf("unknown event type %q", typ)
	}
	envelope, err := json.Marshal(map[string]any{"seq": seq, "at": at, "type": typ, "payload": json.RawMessage(payload)})
	if err != nil {
		return err
	}
	m := variant.New().Interface()
	if err := schema.UnmarshalJSON(envelope, m); err != nil {
		return err
	}
	v, err := validator()
	if err != nil {
		return err
	}
	return v.Validate(m)
}

// pascal is a type's variant name: "device.updated" is DeviceUpdated, "provider_account.updated"
// ProviderAccountUpdated.
func pascal(typ string) string {
	var b strings.Builder
	for _, part := range strings.FieldsFunc(typ, func(r rune) bool { return r == '.' || r == '_' || r == '-' }) {
		b.WriteString(strings.ToUpper(part[:1]) + part[1:])
	}
	return b.String()
}

func write(ctx context.Context, tx Executor, in []input) ([]*domainv1.DomainEvent, error) {
	// The head lock first: from here until commit no other append runs, so the duplicate check
	// below cannot race and seqs are handed out in commit order.
	if _, err := tx.Exec(ctx, `INSERT INTO event_log_head (id, seq) VALUES (1, 0) ON CONFLICT (id) DO UPDATE SET seq = event_log_head.seq`); err != nil {
		return nil, err
	}
	existing, err := storedRunEvents(ctx, tx, in)
	if err != nil {
		return nil, err
	}
	written, err := insert(ctx, tx, freshOf(in, existing))
	if err != nil {
		return nil, err
	}
	return inInputOrder(in, existing, written), nil
}

// freshOf is what in adds to the log: every event but a run event stored already or earlier in
// in (log.ts freshEvents).
func freshOf(in []input, existing map[string]*domainv1.DomainEvent) []input {
	planned := map[string]bool{}
	var fresh []input
	for _, e := range in {
		if e.runID == "" {
			fresh = append(fresh, e)
			continue
		}
		if existing[e.runKey()] == nil && !planned[e.runKey()] {
			planned[e.runKey()] = true
			fresh = append(fresh, e)
		}
	}
	return fresh
}

// inInputOrder answers in the order of in (log.ts orderWritten): new events in the order
// written, run events by their key, duplicates as stored.
func inInputOrder(in []input, existing map[string]*domainv1.DomainEvent, written []stored) []*domainv1.DomainEvent {
	byKey := existing
	var queue []*domainv1.DomainEvent
	for _, w := range written {
		if w.runKey != "" {
			byKey[w.runKey] = w.event
		} else {
			queue = append(queue, w.event)
		}
	}
	out := make([]*domainv1.DomainEvent, 0, len(in))
	for _, e := range in {
		if e.runID != "" {
			out = append(out, byKey[e.runKey()])
			continue
		}
		out = append(out, queue[0])
		queue = queue[1:]
	}
	return out
}

// stored is an event just written, with its run key when it is a run event.
type stored struct {
	event  *domainv1.DomainEvent
	runKey string
}

// storedRunEvents are the run events of in already in the log, by run key.
func storedRunEvents(ctx context.Context, tx Executor, in []input) (map[string]*domainv1.DomainEvent, error) {
	var ids []string
	var seqs []int64
	for _, e := range in {
		if e.runID != "" {
			ids, seqs = append(ids, e.runID), append(seqs, e.runSeq)
		}
	}
	found := map[string]*domainv1.DomainEvent{}
	if len(ids) == 0 {
		return found, nil
	}
	rows, err := tx.Query(ctx, `SELECT e.seq, e.type, e.payload, e.at, e.run_id::text, e.run_seq
		FROM events e JOIN unnest($1::uuid[], $2::int[]) AS r(run_id, run_seq)
		ON e.run_id = r.run_id AND e.run_seq = r.run_seq`, ids, seqs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var seq, runSeq int64
		var typ, runID string
		var payload []byte
		var at time.Time
		if err := rows.Scan(&seq, &typ, &payload, &at, &runID, &runSeq); err != nil {
			return nil, err
		}
		e, err := published(seq, typ, payload, at)
		if err != nil {
			return nil, err
		}
		found[runID+"#"+strconv.FormatInt(runSeq, 10)] = e
	}
	return found, rows.Err()
}

// insert writes fresh after the head, moves the head, and notifies Channel: PostgreSQL delivers
// the notification when the transaction commits, never before, and drops it on a rollback.
func insert(ctx context.Context, tx Executor, fresh []input) ([]stored, error) {
	if len(fresh) == 0 {
		return nil, nil
	}
	var head int64
	if err := tx.QueryRow(ctx, `UPDATE event_log_head SET seq = seq + $1 WHERE id = 1 RETURNING seq`, len(fresh)).Scan(&head); err != nil {
		return nil, err
	}
	first := head - int64(len(fresh)) + 1
	out := make([]stored, len(fresh))
	for i, e := range fresh {
		seq := first + int64(i)
		var runID *string
		var runSeq *int64
		if e.runID != "" {
			runID, runSeq = &e.runID, &e.runSeq
		}
		var at time.Time
		if err := tx.QueryRow(ctx, `INSERT INTO events (seq, type, payload, run_id, run_seq) VALUES ($1, $2, $3, $4, $5) RETURNING at`,
			seq, e.typ, e.payload, runID, runSeq).Scan(&at); err != nil {
			return nil, err
		}
		event, err := published(seq, e.typ, e.payload, at)
		if err != nil {
			return nil, err
		}
		out[i] = stored{event: event}
		if e.runID != "" {
			out[i].runKey = e.runKey()
		}
	}
	if _, err := tx.Exec(ctx, `SELECT pg_notify($1, $2)`, Channel, strconv.FormatInt(head, 10)); err != nil {
		return nil, err
	}
	return out, nil
}

// timestamp is how an event's time is written: ISO 8601 in UTC with milliseconds, as the
// TypeScript server's `toISOString` does.
func timestamp(t time.Time) string { return t.UTC().Format("2006-01-02T15:04:05.000Z07:00") }

// published is a stored row as clients receive it, checked against its contract on the way out.
func published(seq int64, typ string, payload []byte, at time.Time) (*domainv1.DomainEvent, error) {
	when := timestamp(at)
	if err := check(seq, when, typ, payload); err != nil {
		return nil, &StoredEventError{Seq: seq, Err: err}
	}
	var p structpb.Struct
	if err := p.UnmarshalJSON(payload); err != nil {
		return nil, &StoredEventError{Seq: seq, Err: err}
	}
	return &domainv1.DomainEvent{Seq: float64(seq), At: when, Type: typ, Payload: &p}, nil
}

// List is the events after `after`, oldest first, at most limit.
func (l *Log) List(ctx context.Context, after int64, limit int) (Page, error) {
	rows, err := l.DB.Query(ctx, `SELECT seq, type, payload, at FROM events WHERE seq > $1 ORDER BY seq LIMIT $2`, after, limit+1)
	if err != nil {
		return Page{}, err
	}
	defer rows.Close()
	page := Page{LastSeq: after}
	for rows.Next() {
		if len(page.Events) == limit {
			page.HasMore = true
			break
		}
		var seq int64
		var typ string
		var payload []byte
		var at time.Time
		if err := rows.Scan(&seq, &typ, &payload, &at); err != nil {
			return Page{}, err
		}
		e, err := published(seq, typ, payload, at)
		if err != nil {
			return Page{}, err
		}
		page.Events = append(page.Events, e)
		page.LastSeq = seq
	}
	return page, rows.Err()
}

// Head is the last seq written, or 0 for an empty log.
func (l *Log) Head(ctx context.Context) (int64, error) {
	var seq int64
	err := l.DB.QueryRow(ctx, `SELECT seq FROM event_log_head WHERE id = 1`).Scan(&seq)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return seq, err
}

// Ahead is whether a client's cursor is past the last event, which happens only when the log was
// restored or reset: following it would wait for ever for seqs the log reused or lost.
func (l *Log) Ahead(ctx context.Context, after int64) (bool, error) {
	if after <= 0 {
		return false, nil
	}
	head, err := l.Head(ctx)
	return after > head, err
}
