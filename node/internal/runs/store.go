package runs

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
)

// RecentLimit is how many runs "recent" lists, newest first.
const RecentLimit = 50

// Record is a run as the server keeps it: the public Run plus what only the server needs.
type Record struct {
	Run           *domainv1.Run
	Slug          string
	Workspace     string
	Project       string
	Prompt        string
	Progress      Progress
	CriteriaMet   int32
	CriteriaTotal int32
}

// NewRun is a run being created. TaskKey nil means a new key RUN-<number>. A continued run
// passes its predecessor's.
type NewRun struct {
	ID                string
	RunnerID          string
	ProviderAccountID string
	Adapter           string
	TaskKey           *string
	Title             string
	Slug              string
	Workspace         string
	Project           string
	Folder            *string
	Prompt            string
	HandoffFrom       *string
}

// Store is the runs table: one row per run, projected from its events.
type Store struct{ DB events.Beginner }

// InTx runs work in a transaction.
func (s *Store) InTx(ctx context.Context, work func(tx events.Executor) error) error {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := work(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func execOf(db events.Beginner, tx events.Executor) events.Executor {
	if tx != nil {
		return tx
	}
	return db
}

// Create inserts a run in the starting state and fills a missing task key from its number.
func (s *Store) Create(ctx context.Context, tx events.Executor, values NewRun) (*Record, error) {
	taskKey := "RUN-0"
	if values.TaskKey != nil {
		taskKey = *values.TaskKey
	}
	row := execOf(s.DB, tx).QueryRow(ctx, `
		INSERT INTO runs (
			id, runner_id, provider_account_id, adapter, task_key, title, slug, workspace, project,
			branch, folder, prompt, stage, state, activity, handoff_from)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '', $10, $11, 'implement', 'starting', '', $12)
		RETURNING `+runColumns, values.ID, values.RunnerID, values.ProviderAccountID, values.Adapter, taskKey,
		values.Title, values.Slug, values.Workspace, values.Project, values.Folder, values.Prompt, values.HandoffFrom)
	inserted, err := scanRow(row)
	if err != nil {
		return nil, err
	}
	if values.TaskKey == nil {
		taskKey = fmt.Sprintf("RUN-%d", inserted.number)
	}
	branch := "diwan/" + taskKey + "-" + values.Slug
	updated, err := scanRun(execOf(s.DB, tx).QueryRow(ctx, `
		UPDATE runs SET task_key = $2, branch = $3 WHERE id = $1 RETURNING `+runColumns,
		values.ID, taskKey, branch))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("run %s is missing", values.ID)
	}
	return updated, err
}

// Get reads one run. lock asks for FOR UPDATE, so the caller holds a transaction.
func (s *Store) Get(ctx context.Context, tx events.Executor, id string, lock bool) (*Record, error) {
	query := `SELECT ` + runColumns + ` FROM runs WHERE id = $1`
	if lock {
		query += ` FOR UPDATE`
	}
	record, err := scanRun(execOf(s.DB, tx).QueryRow(ctx, query, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return record, err
}

// A refusal or a pause before checkout cannot confer ownership of a branch.
// Follow the handoff chain by primary key because a retry of a real run can
// itself be refused before launch. Only an observed start or checkpoint counts.
func (s *Store) hasWorktree(ctx context.Context, id string) (bool, error) {
	var found bool
	err := s.DB.QueryRow(ctx, `
		WITH RECURSIVE attempts AS (
			SELECT id, handoff_from, started_at, checkpoint_sha FROM runs WHERE id = $1
			UNION
			SELECT r.id, r.handoff_from, r.started_at, r.checkpoint_sha
			FROM runs r JOIN attempts a ON r.id = a.handoff_from
		)
		SELECT EXISTS (SELECT 1 FROM attempts WHERE started_at IS NOT NULL OR checkpoint_sha IS NOT NULL)`, id).Scan(&found)
	return found, err
}

// ActiveOn returns a machine's runs that have not ended, oldest first, locked.
func (s *Store) ActiveOn(ctx context.Context, tx events.Executor, runnerID string) ([]*Record, error) {
	return s.listWhere(ctx, tx, `runner_id = $1 AND state = ANY($2::text[]) ORDER BY created_at ASC FOR UPDATE`, runnerID, Active)
}

// UnsettledOn returns a machine's runs that have not ended and whose last event it has not sent, locked.
func (s *Store) UnsettledOn(ctx context.Context, tx events.Executor, runnerID string) ([]*Record, error) {
	return s.listWhere(ctx, tx, `runner_id = $1 AND machine_done = false AND state = ANY($2::text[]) ORDER BY created_at ASC FOR UPDATE`, runnerID, Active)
}

func (s *Store) listWhere(ctx context.Context, tx events.Executor, where string, args ...any) ([]*Record, error) {
	rows, err := execOf(s.DB, tx).Query(ctx, `SELECT `+runColumns+` FROM runs WHERE `+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Record
	for rows.Next() {
		record, err := scanRun(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, record)
	}
	return out, rows.Err()
}

// List returns active runs oldest first, or the latest 50 newest first.
func (s *Store) List(ctx context.Context, scope string) ([]*domainv1.Run, error) {
	var records []*Record
	var err error
	if scope == "active" {
		records, err = s.listWhere(ctx, nil, `state = ANY($1::text[]) ORDER BY created_at ASC`, Active)
	} else {
		records, err = s.listWhere(ctx, nil, `true ORDER BY created_at DESC LIMIT $1`, RecentLimit)
	}
	if err != nil {
		return nil, err
	}
	out := make([]*domainv1.Run, len(records))
	for i, record := range records {
		out[i] = record.Run
	}
	return out, nil
}

// StateChange is what setState writes besides the state itself.
type StateChange struct {
	PauseReason *string
	MachineDone *bool
}

// SetState is the server's own state change: an owner's pause, a run ended or paused without
// its machine, a handed-off run.
func (s *Store) SetState(ctx context.Context, tx events.Executor, id, state string, endedAt *time.Time, extra StateChange) (*Record, error) {
	var pause any
	if state == "paused" && extra.PauseReason != nil {
		pause = *extra.PauseReason
	}
	query := `UPDATE runs SET state = $2, ended_at = $3, pause_reason = $4`
	args := []any{id, state, endedAt, pause}
	if extra.MachineDone != nil {
		query += `, machine_done = $5 WHERE id = $1 RETURNING ` + runColumns
		args = append(args, *extra.MachineDone)
	} else {
		query += ` WHERE id = $1 RETURNING ` + runColumns
	}
	record, err := scanRun(execOf(s.DB, tx).QueryRow(ctx, query, args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("run %s is missing", id)
	}
	return record, err
}

// ApplyEvents applies a batch of the run's events, in seq order, to its row. It returns the
// updated run when anything changed, or nil when the run is unknown here or nothing changed.
func (s *Store) ApplyEvents(ctx context.Context, tx events.Executor, runID string, received []*domainv1.RunEvent) (*domainv1.Run, error) {
	current, err := s.Get(ctx, tx, runID, true)
	if err != nil || current == nil {
		return nil, err
	}
	parsed := make([]*Event, len(received))
	for i, ev := range received {
		item, err := EventFromProto(ev)
		if err != nil {
			return nil, err
		}
		parsed[i] = item
	}
	progress := current.Progress
	next := &progress
	for _, event := range parsed {
		if event.RunID != runID || event.Seq > next.LastEventSeq+1 {
			return nil, errors.New("run event is out of sequence")
		}
		next = Apply(next, event)
	}
	if next == &progress {
		return nil, nil
	}
	if err := s.recordUsage(ctx, tx, current, parsed); err != nil {
		return nil, err
	}
	var pause any
	if next.PauseReason != "" {
		pause = next.PauseReason
	}
	var sha any
	if next.CheckpointSHA != "" {
		sha = next.CheckpointSHA
	}
	record, err := scanRun(execOf(s.DB, tx).QueryRow(ctx, `
		UPDATE runs SET state = $2, activity = $3, started_at = $4, ended_at = $5,
			input_tokens = $6, output_tokens = $7, cache_tokens = $8, cost_micro_usd = $9,
			usage_exact = $10, cost_unpriced = $11, usage_capped = $12, checkpoint_sha = $13,
			last_event_seq = $14, pause_reason = $15, machine_done = $16
		WHERE id = $1 RETURNING `+runColumns,
		runID, next.State, next.Activity, next.StartedAt, next.EndedAt,
		next.InputTokens, next.OutputTokens, next.CacheTokens, next.CostMicroUSD,
		next.UsageExact, next.CostUnpriced, next.UsageCapped, sha,
		next.LastEventSeq, pause, next.MachineDone))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("run %s is missing", runID)
	}
	if err != nil {
		return nil, err
	}
	return record.Run, nil
}

// recordUsage keeps each new usage event as a usage record and each new rate_limited as a limit
// event. Events at or below the run's last applied seq are replays and are skipped; the keys
// (run, seq) make a second write a no-op anyway.
func (s *Store) recordUsage(ctx context.Context, tx events.Executor, current *Record, batch []*Event) error {
	fresh := make([]*Event, 0, len(batch))
	last := current.Progress.LastEventSeq
	for _, event := range batch {
		if event.Seq <= last {
			continue
		}
		fresh = append(fresh, event)
		last = event.Seq
	}
	account := current.Run.GetProviderAccountId()
	exec := execOf(s.DB, tx)
	for _, event := range fresh {
		if err := insertUsageSideEffect(ctx, exec, account, event); err != nil {
			return err
		}
	}
	return nil
}

func insertUsageSideEffect(ctx context.Context, exec events.Executor, account string, event *Event) error {
	switch event.Type {
	case "usage":
		var cost any
		if event.CostUSDSet {
			cost = ToMicroUSD(event.CostUSD)
		}
		_, err := exec.Exec(ctx, `
			INSERT INTO usage_records (
				run_id, seq, provider_account_id, at, input_tokens, output_tokens, cache_tokens, cost_micro_usd, exact)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
			ON CONFLICT DO NOTHING`,
			event.RunID, event.Seq, account, event.At, event.InputTokens, event.OutputTokens, event.CacheTokens, cost, event.Exact)
		return err
	case "rate_limited":
		var reset any
		if value := resetAt(event); value != nil {
			reset = *value
		}
		_, err := exec.Exec(ctx, `
			INSERT INTO limit_events (run_id, seq, provider_account_id, at, reset_at)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT DO NOTHING`,
			event.RunID, event.Seq, account, event.At, reset)
		return err
	default:
		return nil
	}
}

func resetAt(event *Event) *time.Time { return event.ResetAt }

// EventPage is a page of one run's events, oldest first.
type EventPage struct {
	Events  []*domainv1.RunEvent
	LastSeq int64
	HasMore bool
}

// ListEvents returns the run's events with seq > after, oldest first, at most limit of them.
func (s *Store) ListEvents(ctx context.Context, runID string, after int64, limit int) (*EventPage, error) {
	if limit < 0 {
		limit = 0
	}
	rows, err := s.DB.Query(ctx, `
		SELECT payload FROM events
		WHERE run_id = $1 AND run_seq > $2
		ORDER BY run_seq ASC
		LIMIT $3`, runID, after, limit+1)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var raw [][]byte
	for rows.Next() {
		var payload []byte
		if err := rows.Scan(&payload); err != nil {
			return nil, err
		}
		raw = append(raw, payload)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	hasMore := len(raw) > limit
	if hasMore {
		raw = raw[:limit]
	}
	page := &EventPage{LastSeq: after, Events: make([]*domainv1.RunEvent, 0, len(raw))}
	for _, payload := range raw {
		ev := &domainv1.RunEvent{}
		if err := schema.UnmarshalJSON(payload, ev); err != nil {
			return nil, err
		}
		page.Events = append(page.Events, ev)
		page.LastSeq = int64(ev.GetSeq())
	}
	page.HasMore = hasMore
	return page, nil
}

// Publish appends run.updated for record in tx.
func Publish(ctx context.Context, log *events.Log, tx events.Executor, records ...*Record) error {
	if log == nil {
		return nil
	}
	batch := make([]events.Event, len(records))
	for i, record := range records {
		batch[i] = events.Event{Type: "run.updated", Payload: record.Run}
	}
	_, err := log.Append(ctx, tx, batch...)
	return err
}

const runColumns = `id::text, number, runner_id::text, provider_account_id::text, work_item_id::text, profile_id::text,
	adapter, task_key, title, slug, workspace, project, branch, folder, prompt, stage, state, activity,
	criteria_met, criteria_total, started_at, ended_at, input_tokens, output_tokens, cache_tokens,
	cost_micro_usd, usage_exact, cost_unpriced, usage_capped, handoff_from::text, checkpoint_sha,
	last_event_seq, pause_reason, machine_done`

type rowScan interface{ Scan(dest ...any) error }

type scanned struct {
	record *Record
	number int32
}

func scanRun(row rowScan) (*Record, error) {
	scanned, err := scanRow(row)
	if err != nil {
		return nil, err
	}
	return scanned.record, nil
}

func scanRow(row rowScan) (*scanned, error) {
	var (
		id, runnerID, accountID, adapter, taskKey, title, slug, workspace, project, branch, prompt, stage, state, activity string
		number, criteriaMet, criteriaTotal, lastSeq                                                                        int32
		workItem, profile, folder, handoff, checkpoint, pause                                                              *string
		started, ended                                                                                                     *time.Time
		input, output, cache, cost                                                                                         int64
		exact, unpriced, capped, machineDone                                                                               bool
	)
	if err := row.Scan(&id, &number, &runnerID, &accountID, &workItem, &profile, &adapter, &taskKey, &title, &slug,
		&workspace, &project, &branch, &folder, &prompt, &stage, &state, &activity, &criteriaMet, &criteriaTotal,
		&started, &ended, &input, &output, &cache, &cost, &exact, &unpriced, &capped, &handoff, &checkpoint,
		&lastSeq, &pause, &machineDone); err != nil {
		return nil, err
	}
	progress := Progress{
		State: state, Activity: activity, StartedAt: started, EndedAt: ended,
		InputTokens: input, OutputTokens: output, CacheTokens: cache, CostMicroUSD: cost,
		UsageExact: exact, CostUnpriced: unpriced, UsageCapped: capped, LastEventSeq: int64(lastSeq),
		MachineDone: machineDone,
	}
	if checkpoint != nil {
		progress.CheckpointSHA = *checkpoint
	}
	if pause != nil {
		progress.PauseReason = *pause
	}
	run := &domainv1.Run{
		Id: id, WorkItemId: workItem, ProfileId: profile, ProviderAccountId: accountID, RunnerId: runnerID,
		Adapter: adapter, TaskKey: taskKey, Title: title, Branch: branch, Folder: folder, Stage: stage,
		State: state, Activity: activity,
		CriteriaProgress: &domainv1.Run_CriteriaProgress{Met: float64(criteriaMet), Total: float64(criteriaTotal)},
		Usage:            usageOf(progress),
		HandoffFrom:      handoff,
	}
	if started != nil {
		text := iso(*started)
		run.StartedAt = &text
	}
	if ended != nil {
		text := iso(*ended)
		run.EndedAt = &text
	}
	if started != nil && ended != nil {
		ms := ended.Sub(*started).Milliseconds()
		if ms < 0 {
			ms = 0
		}
		duration := float64(ms)
		run.DurationMs = &duration
	}
	if checkpoint != nil && *checkpoint != "" {
		run.CheckpointSha = checkpoint
	}
	if state == "paused" && pause != nil {
		run.PauseReason = pause
	}
	return &scanned{number: number, record: &Record{
		Run: run, Slug: slug, Workspace: workspace, Project: project, Prompt: prompt, Progress: progress,
		CriteriaMet: criteriaMet, CriteriaTotal: criteriaTotal,
	}}, nil
}

func usageOf(progress Progress) *domainv1.RunUsage {
	usage := &domainv1.RunUsage{
		InputTokens: float64(progress.InputTokens), OutputTokens: float64(progress.OutputTokens),
		CacheTokens: float64(progress.CacheTokens), Exact: progress.UsageExact, Capped: progress.UsageCapped,
	}
	if !progress.CostUnpriced {
		usd := float64(progress.CostMicroUSD) / microPerDollar
		usage.CostUsd = &usd
	}
	return usage
}

func iso(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05.000Z")
}
