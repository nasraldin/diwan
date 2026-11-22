package flows

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Once runs fn in a transaction together with recording call.Key in step_results, so a step's
// work is done exactly once however often the engine runs the step. On a repeated call it does
// not run fn and returns the result recorded the first time.
func Once(ctx context.Context, db *pgxpool.Pool, step string, call Call, fn func(pgx.Tx) ([]byte, error)) ([]byte, error) {
	tx, err := db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	tag, err := tx.Exec(ctx, `INSERT INTO step_results ("key", "step") VALUES ($1, $2) ON CONFLICT ("key") DO NOTHING`, call.Key, step)
	if err != nil {
		return nil, fmt.Errorf("flows: recording step %s: %w", step, err)
	}
	if tag.RowsAffected() == 0 {
		// Done before; the earlier transaction committed both the work and the key.
		var result []byte
		err := tx.QueryRow(ctx, `SELECT "result" FROM step_results WHERE "key" = $1`, call.Key).Scan(&result)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("flows: step result %s vanished", call.Key)
		}
		return result, errors.Join(err, tx.Commit(ctx))
	}
	result, err := fn(tx)
	if err != nil {
		return nil, err
	}
	if result == nil {
		result = []byte{}
	}
	if _, err := tx.Exec(ctx, `UPDATE step_results SET "result" = $2 WHERE "key" = $1`, call.Key, result); err != nil {
		return nil, err
	}
	return result, tx.Commit(ctx)
}
