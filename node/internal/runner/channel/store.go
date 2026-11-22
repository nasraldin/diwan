package channel

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	domainv1 "node/internal/gen/app/domain/v1"
)

// Executor runs database queries.
type Executor interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Beginner starts database transactions.
type Beginner interface {
	Executor
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Store handles runners, enrollment tokens, runs, and local CLI provider accounts in PostgreSQL.
type Store struct {
	DB Beginner
}

// WithTx runs fn inside tx if not nil, or starts a new transaction on DB.
func (s *Store) WithTx(ctx context.Context, tx Executor, fn func(tx Executor) error) error {
	if tx != nil {
		return fn(tx)
	}
	own, err := s.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = own.Rollback(ctx) }()
	if err := fn(own); err != nil {
		return err
	}
	return own.Commit(ctx)
}

// InsertEnrollment stores a one-time enrollment token hash and deletes expired, unused tokens.
func (s *Store) InsertEnrollment(ctx context.Context, tx Executor, id, tokenHash string, expiresAt time.Time, deviceID string, now time.Time) error {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	// Expired, unused tokens are worthless; keep the table small.
	if _, err := exec.Exec(ctx, `DELETE FROM runner_enrollments WHERE expires_at < $1 AND used_at IS NULL`, now); err != nil {
		return err
	}
	var devArg any
	if deviceID != "" {
		devArg = deviceID
	}
	_, err := exec.Exec(ctx, `INSERT INTO runner_enrollments (id, token_hash, expires_at, device_id) VALUES ($1, $2, $3, $4)`, id, tokenHash, expiresAt, devArg)
	return err
}

// Enroll uses up an enrollment token and creates the runner, atomically. Returns nil, nil when the token is unknown, used or expired.
func (s *Store) Enroll(ctx context.Context, tokenHash string, now time.Time, name, osName, publicKey string) (*RunnerRecord, error) {
	var record *RunnerRecord
	err := s.WithTx(ctx, nil, func(tx Executor) error {
		var enrollID string
		var expiresAt time.Time
		var usedAt *time.Time
		err := tx.QueryRow(ctx, `SELECT id, expires_at, used_at FROM runner_enrollments WHERE token_hash = $1 FOR UPDATE`, tokenHash).Scan(&enrollID, &expiresAt, &usedAt)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return err
		}
		if usedAt != nil || !now.Before(expiresAt) {
			return nil
		}

		runnerID := uuid.NewString()
		row := tx.QueryRow(ctx, `
			INSERT INTO runners (id, name, os, public_key, home_folder)
			VALUES ($1, $2, $3, $4, $5)
			RETURNING id, name, os, public_key, home_folder, tools, adapters, max_concurrency, runner_version, state, last_heartbeat_at, created_at, revoked_at`,
			runnerID, name, osName, publicKey, DefaultHomeFolder)

		rec, err := scanRunnerRow(row)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `UPDATE runner_enrollments SET used_at = $1, runner_id = $2 WHERE id = $3`, now, runnerID, enrollID); err != nil {
			return err
		}
		record = rec
		return nil
	})
	return record, err
}

// Find finds a runner by ID, optionally locking its row with FOR UPDATE.
func (s *Store) Find(ctx context.Context, tx Executor, id string, lock bool) (*RunnerRecord, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	query := `SELECT id, name, os, public_key, home_folder, tools, adapters, max_concurrency, runner_version, state, last_heartbeat_at, created_at, revoked_at FROM runners WHERE id = $1`
	if lock {
		query += " FOR UPDATE"
	}
	rec, err := scanRunnerRow(exec.QueryRow(ctx, query, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return rec, err
}

// List returns all runners that have not been revoked, ordered by creation time.
func (s *Store) List(ctx context.Context) ([]*RunnerRecord, error) {
	rows, err := s.DB.Query(ctx, `SELECT id, name, os, public_key, home_folder, tools, adapters, max_concurrency, runner_version, state, last_heartbeat_at, created_at, revoked_at FROM runners WHERE revoked_at IS NULL ORDER BY created_at ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []*RunnerRecord
	for rows.Next() {
		rec, err := scanRunner(rows)
		if err != nil {
			return nil, err
		}
		records = append(records, rec)
	}
	return records, rows.Err()
}

func appendSetClause[T any](clauses *[]string, args *[]any, col string, val *T) {
	if val != nil {
		*args = append(*args, *val)
		*clauses = append(*clauses, fmt.Sprintf("%s = $%d", col, len(*args)+1))
	}
}

func appendJSONSetClause(clauses *[]string, args *[]any, col string, val any) error {
	if val == nil {
		return nil
	}
	b, err := json.Marshal(val)
	if err != nil {
		return err
	}
	*args = append(*args, b)
	*clauses = append(*clauses, fmt.Sprintf("%s = $%d", col, len(*args)+1))
	return nil
}

func buildRunnerUpdateClauses(values RunnerUpdates) ([]string, []any, error) {
	var clauses []string
	var args []any
	appendSetClause(&clauses, &args, "name", values.Name)
	appendSetClause(&clauses, &args, "os", values.OS)
	appendSetClause(&clauses, &args, "home_folder", values.HomeFolder)
	appendSetClause(&clauses, &args, "max_concurrency", values.MaxConcurrency)
	if err := appendJSONSetClause(&clauses, &args, "tools", values.Tools); err != nil {
		return nil, nil, err
	}
	if err := appendJSONSetClause(&clauses, &args, "adapters", values.Adapters); err != nil {
		return nil, nil, err
	}
	appendSetClause(&clauses, &args, "runner_version", values.RunnerVersion)
	appendSetClause(&clauses, &args, "state", values.State)
	appendSetClause(&clauses, &args, "last_heartbeat_at", values.LastHeartbeatAt)
	appendSetClause(&clauses, &args, "revoked_at", values.RevokedAt)
	return clauses, args, nil
}

// Update updates fields of a runner row and returns the updated record.
func (s *Store) Update(ctx context.Context, tx Executor, id string, values RunnerUpdates) (*RunnerRecord, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	setClauses, args, err := buildRunnerUpdateClauses(values)
	if err != nil {
		return nil, err
	}
	if len(setClauses) == 0 {
		return s.Find(ctx, tx, id, false)
	}

	query := fmt.Sprintf(`UPDATE runners SET %s WHERE id = $1 RETURNING id, name, os, public_key, home_folder, tools, adapters, max_concurrency, runner_version, state, last_heartbeat_at, created_at, revoked_at`, strings.Join(setClauses, ", "))
	allArgs := append([]any{id}, args...)
	rec, err := scanRunnerRow(exec.QueryRow(ctx, query, allArgs...))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return rec, err
}

// MarkAllOffline sets state = 'offline' for all online runners, returning the rows changed.
func (s *Store) MarkAllOffline(ctx context.Context, tx Executor) ([]*RunnerRecord, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	rows, err := exec.Query(ctx, `UPDATE runners SET state = 'offline' WHERE state = 'online' RETURNING id, name, os, public_key, home_folder, tools, adapters, max_concurrency, runner_version, state, last_heartbeat_at, created_at, revoked_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []*RunnerRecord
	for rows.Next() {
		rec, err := scanRunner(rows)
		if err != nil {
			return nil, err
		}
		records = append(records, rec)
	}
	return records, rows.Err()
}

// ListLocalCliAccounts returns all provider accounts for runnerID with kind = 'localCli'.
func (s *Store) ListLocalCliAccounts(ctx context.Context, tx Executor, runnerID string, lock bool) ([]*AccountRecord, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	query := `SELECT id, provider, kind, label, state, reset_at, limits, secret_ref, runner_id, tool, created_at FROM provider_accounts WHERE runner_id = $1 AND kind = 'localCli'`
	if lock {
		query += " FOR UPDATE"
	}
	rows, err := exec.Query(ctx, query, runnerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var accounts []*AccountRecord
	for rows.Next() {
		acct, err := scanAccount(rows)
		if err != nil {
			return nil, err
		}
		accounts = append(accounts, acct)
	}
	return accounts, rows.Err()
}

// InsertLocalCliAccount inserts an implicit localCli account for a signed-in CLI tool.
func (s *Store) InsertLocalCliAccount(ctx context.Context, tx Executor, runnerID, tool, provider, label string) (*domainv1.ProviderAccount, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	id := uuid.NewString()
	secretRef := fmt.Sprintf("localCli:%s/%s", runnerID, tool)

	row := exec.QueryRow(ctx, `
		INSERT INTO provider_accounts (id, provider, kind, label, state, secret_ref, runner_id, tool)
		VALUES ($1, $2, 'localCli', $3, 'active', $4, $5, $6)
		RETURNING id, provider, kind, label, state, reset_at, limits, secret_ref, runner_id, tool, created_at`,
		id, provider, label, secretRef, runnerID, tool)

	acct, err := scanAccountRow(row)
	if err != nil {
		return nil, err
	}
	return acct.Account, nil
}

// UpdateAccount updates the state and/or label of a provider account.
func (s *Store) UpdateAccount(ctx context.Context, tx Executor, id string, state *string, label *string) (*domainv1.ProviderAccount, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	row := exec.QueryRow(ctx, `
		UPDATE provider_accounts
		SET state = COALESCE($2, state), label = COALESCE($3, label)
		WHERE id = $1
		RETURNING id, provider, kind, label, state, reset_at, limits, secret_ref, runner_id, tool, created_at`,
		id, state, label)

	acct, err := scanAccountRow(row)
	if err != nil {
		return nil, err
	}
	return acct.Account, nil
}

// GetAccount returns one provider account by id with its secretRef and tool.
func (s *Store) GetAccount(ctx context.Context, id string) (*AccountRecord, error) {
	row := s.DB.QueryRow(ctx, `SELECT id, provider, kind, label, state, reset_at, limits, secret_ref, runner_id, tool, created_at FROM provider_accounts WHERE id = $1`, id)
	acct, err := scanAccountRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return acct, err
}

// ListAccounts returns all provider accounts ordered by created_at ASC, id ASC.
func (s *Store) ListAccounts(ctx context.Context) ([]*domainv1.ProviderAccount, error) {
	rows, err := s.DB.Query(ctx, `SELECT id, provider, kind, label, state, reset_at, limits, secret_ref, runner_id, tool, created_at FROM provider_accounts ORDER BY created_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var accounts []*domainv1.ProviderAccount
	for rows.Next() {
		acct, err := scanAccount(rows)
		if err != nil {
			return nil, err
		}
		accounts = append(accounts, acct.Account)
	}
	return accounts, rows.Err()
}

// AssignRun records that a run was dispatched to a runner. Returns true if assigned to this runner.
func (s *Store) AssignRun(ctx context.Context, tx Executor, runID, runnerID, adapter string) (bool, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	var assignedRunnerID string
	err := exec.QueryRow(ctx, `
		INSERT INTO runner_runs (run_id, runner_id, adapter)
		VALUES ($1, $2, $3)
		ON CONFLICT (run_id) DO UPDATE SET run_id = runner_runs.run_id
		RETURNING runner_id`,
		runID, runnerID, adapter).Scan(&assignedRunnerID)
	if err != nil {
		return false, err
	}
	return assignedRunnerID == runnerID, nil
}

// RunStarted reports whether a run has stored events or has ended.
func (s *Store) RunStarted(ctx context.Context, tx Executor, runID string) (bool, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	var endedAt *time.Time
	err := exec.QueryRow(ctx, `SELECT ended_at FROM runner_runs WHERE run_id = $1`, runID).Scan(&endedAt)
	if err == nil && endedAt != nil {
		return true, nil
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return false, err
	}

	var dummy int
	err = exec.QueryRow(ctx, `SELECT 1 FROM events WHERE run_id = $1 LIMIT 1`, runID).Scan(&dummy)
	if err == nil {
		return true, nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return false, err
}

// ReleaseRun removes a run assignment if the runner refused it and no events were stored.
func (s *Store) ReleaseRun(ctx context.Context, runID, runnerID string) error {
	return s.WithTx(ctx, nil, func(tx Executor) error {
		started, err := s.RunStarted(ctx, tx, runID)
		if err != nil || started {
			return err
		}
		_, err = tx.Exec(ctx, `DELETE FROM runner_runs WHERE run_id = $1 AND runner_id = $2`, runID, runnerID)
		return err
	})
}

// RunOwner returns the runner ID that owns the run, or "" if not found.
func (s *Store) RunOwner(ctx context.Context, tx Executor, runID string) (string, error) {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	var runnerID string
	err := exec.QueryRow(ctx, `SELECT runner_id FROM runner_runs WHERE run_id = $1`, runID).Scan(&runnerID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return runnerID, err
}

// EndRun marks a run as ended.
func (s *Store) EndRun(ctx context.Context, tx Executor, runID string, at time.Time) error {
	exec := tx
	if exec == nil {
		exec = s.DB
	}
	_, err := exec.Exec(ctx, `UPDATE runner_runs SET ended_at = $2 WHERE run_id = $1 AND ended_at IS NULL`, runID, at)
	return err
}

// Scanner scans columns into variables.
type Scanner interface {
	Scan(dest ...any) error
}

func scanRunner(s Scanner) (*RunnerRecord, error) {
	var id, name, osName, publicKey, homeFolder, state string
	var toolsBytes, adaptersBytes []byte
	var maxConcurrency int
	var runnerVersion *string
	var lastHeartbeat, revokedAt *time.Time
	var createdAt time.Time

	err := s.Scan(&id, &name, &osName, &publicKey, &homeFolder, &toolsBytes, &adaptersBytes, &maxConcurrency, &runnerVersion, &state, &lastHeartbeat, &createdAt, &revokedAt)
	if err != nil {
		return nil, err
	}
	return toRunnerRecord(id, name, osName, publicKey, homeFolder, toolsBytes, adaptersBytes, maxConcurrency, runnerVersion, state, lastHeartbeat, createdAt, revokedAt)
}

func scanRunnerRow(row pgx.Row) (*RunnerRecord, error) {
	return scanRunner(row)
}

func toRunnerRecord(id, name, osName, publicKey, homeFolder string, toolsBytes, adaptersBytes []byte, maxConcurrency int, runnerVersion *string, state string, lastHeartbeat *time.Time, createdAt time.Time, revokedAt *time.Time) (*RunnerRecord, error) {
	var tools []*domainv1.RunnerTool
	if len(toolsBytes) > 0 && string(toolsBytes) != "null" {
		if err := json.Unmarshal(toolsBytes, &tools); err != nil {
			return nil, err
		}
	}
	if tools == nil {
		tools = []*domainv1.RunnerTool{}
	}
	var adapters []*domainv1.RunnerAdapter
	if len(adaptersBytes) > 0 && string(adaptersBytes) != "null" {
		if err := json.Unmarshal(adaptersBytes, &adapters); err != nil {
			return nil, err
		}
	}
	if adapters == nil {
		adapters = []*domainv1.RunnerAdapter{}
	}
	var lastHeartbeatStr *string
	if lastHeartbeat != nil {
		s := lastHeartbeat.UTC().Format("2006-01-02T15:04:05.000Z07:00")
		lastHeartbeatStr = &s
	}
	runner := &domainv1.Runner{
		Id:              id,
		Name:            name,
		Os:              osName,
		HomeFolder:      homeFolder,
		Tools:           tools,
		Adapters:        adapters,
		MaxConcurrency:  float64(maxConcurrency),
		Workspaces:      []string{},
		State:           state,
		LastHeartbeatAt: lastHeartbeatStr,
	}
	return &RunnerRecord{
		Runner:        runner,
		PublicKey:     publicKey,
		RunnerVersion: runnerVersion,
		RevokedAt:     revokedAt,
	}, nil
}

func scanAccount(s Scanner) (*AccountRecord, error) {
	var id, provider, kind, label, state, secretRef string
	var resetAt *time.Time
	var limitsBytes []byte
	var runnerID, tool *string
	var createdAt time.Time

	err := s.Scan(&id, &provider, &kind, &label, &state, &resetAt, &limitsBytes, &secretRef, &runnerID, &tool, &createdAt)
	if err != nil {
		return nil, err
	}
	return toAccountRecord(id, provider, kind, label, state, resetAt, limitsBytes, secretRef, runnerID, tool)
}

func scanAccountRow(row pgx.Row) (*AccountRecord, error) {
	return scanAccount(row)
}

func toAccountRecord(id, provider, kind, label, state string, resetAt *time.Time, limitsBytes []byte, secretRef string, runnerID *string, tool *string) (*AccountRecord, error) {
	var limits []*domainv1.LimitEstimate
	if len(limitsBytes) > 0 && string(limitsBytes) != "null" {
		if err := json.Unmarshal(limitsBytes, &limits); err != nil {
			return nil, err
		}
	}
	if limits == nil {
		limits = []*domainv1.LimitEstimate{}
	}
	var resetAtStr *string
	if resetAt != nil {
		s := resetAt.UTC().Format("2006-01-02T15:04:05.000Z07:00")
		resetAtStr = &s
	}
	account := &domainv1.ProviderAccount{
		Id:       id,
		Provider: provider,
		Kind:     kind,
		Label:    label,
		State:    state,
		ResetAt:  resetAtStr,
		Limits:   limits,
		RunnerId: runnerID,
	}
	return &AccountRecord{
		Account:   account,
		SecretRef: secretRef,
		Tool:      tool,
	}, nil
}
