package usage

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/jackc/pgx/v5"

	"node/internal/auth"
)

// RunsLimit is the most runs a summary lists; RunCount says how many there were.
const RunsLimit = 20

// Account is a provider account (packages/contracts ProviderAccount).
type Account struct {
	ID, Provider, Kind, Label, State string
	ResetAt                          *time.Time
	Limits                           []Limit
	RunnerID                         *string
}

// LastLimit is an account's latest limit in the period; ResetAt is nil when the provider gave no
// time.
type LastLimit struct {
	At      time.Time
	ResetAt *time.Time
}

// AccountUsage is one provider account in the period.
type AccountUsage struct {
	Account     Account
	Billing     Billing
	Usage       Totals
	RunCount    int32
	LimitEvents int32
	LastLimit   *LastLimit
	Remaining   *Remaining
}

// Run is one run's usage in the period.
type Run struct {
	RunID, TaskKey, Title, Adapter, ProviderAccountID, State string
	Usage                                                    Totals
}

// Summary is the Usage view for one period: a day is the owner's calendar day in their time zone.
type Summary struct {
	Period         string
	From, To, AsOf time.Time
	TimeZone       string
	Totals         Totals
	Accounts       []AccountUsage
	Runs           []Run
	RunCount       int32
}

// ErrNoOwner: the owner's time zone is needed, and there is no owner (a server fault, as in the
// TypeScript server: the route needs a signed-in person, so an owner exists).
var ErrNoOwner = errors.New("usage needs the owner's time zone, and there is no owner")

// Store reads usage records and limit events.
type Store struct{ DB auth.Beginner }

// rowTotal is a row's tokens of every kind, added as numeric so three large bigints can't overflow.
const rowTotal = `(input_tokens::numeric + output_tokens + cache_tokens)`

// sums are usage_records sums as exact whole numbers in text: PostgreSQL sums bigints as numeric,
// which has no int64 overflow; nothing is cast back to bigint.
const sums = `coalesce(sum(input_tokens), 0)::text, coalesce(sum(output_tokens), 0)::text,
	coalesce(sum(cache_tokens), 0)::text,
	coalesce(sum(cost_micro_usd) FILTER (WHERE exact), 0)::text,
	coalesce(sum(cost_micro_usd) FILTER (WHERE NOT exact), 0)::text,
	coalesce(sum(` + rowTotal + `) FILTER (WHERE cost_micro_usd IS NULL), 0)::text`

// sumTexts is where a row's six sums are scanned.
type sumTexts [6]string

func (t *sumTexts) targets() []any { return []any{&t[0], &t[1], &t[2], &t[3], &t[4], &t[5]} }

func (t *sumTexts) sums() (Sums, error) {
	var out [6]*big.Int
	for i, text := range t {
		n, err := ParseSum(text)
		if err != nil {
			return Sums{}, err
		}
		out[i] = n
	}
	return Sums{out[0], out[1], out[2], out[3], out[4], out[5]}, nil
}

// Today is today in the owner's time zone, by account, with the runs that cost the most: one
// read-only snapshot, so every figure is from the same moment and they add up.
func (s *Store) Today(ctx context.Context, now time.Time) (*Summary, error) {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`); err != nil {
		return nil, err
	}
	out, err := summarise(ctx, tx, now)
	if err != nil {
		return nil, err
	}
	return out, tx.Commit(ctx)
}

func summarise(ctx context.Context, tx pgx.Tx, now time.Time) (*Summary, error) {
	var zone string
	if err := tx.QueryRow(ctx, `SELECT timezone FROM owner WHERE id = 1`).Scan(&zone); errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNoOwner
	} else if err != nil {
		return nil, err
	}
	loc, err := time.LoadLocation(zone)
	if err != nil {
		return nil, fmt.Errorf("usage: the owner's time zone %q: %w", zone, err)
	}
	from, to := DayBounds(now, loc)
	accounts, err := listAccounts(ctx, tx)
	if err != nil {
		return nil, err
	}
	maps, err := loadMaps(ctx, tx, from, to, accounts)
	if err != nil {
		return nil, err
	}
	out := &Summary{Period: "today", From: from, To: to, AsOf: now, TimeZone: zone, Accounts: []AccountUsage{}}
	for _, a := range accounts {
		u, err := accountUsage(ctx, tx, a, now, maps)
		if err != nil {
			return nil, err
		}
		out.Accounts = append(out.Accounts, u)
	}
	if out.Runs, err = topRuns(ctx, tx, from, to); err != nil {
		return nil, err
	}
	// Totals from every record of the day, so they add up with the accounts (and count usage
	// whose account is gone).
	var total sumTexts
	if err := tx.QueryRow(ctx, `SELECT count(DISTINCT run_id), `+sums+` FROM usage_records WHERE at >= $1 AND at < $2`, from, to).
		Scan(append([]any{&out.RunCount}, total.targets()...)...); err != nil {
		return nil, err
	}
	t, err := total.sums()
	if err != nil {
		return nil, err
	}
	out.Totals = ToTotals(t)
	return out, nil
}

// listAccounts is every provider account, shown with or without usage, oldest first.
func listAccounts(ctx context.Context, tx pgx.Tx) ([]Account, error) {
	rows, err := tx.Query(ctx, `SELECT id::text, provider, kind, label, state, reset_at, limits, runner_id::text
		FROM provider_accounts ORDER BY created_at, id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Account
	for rows.Next() {
		var a Account
		var limits []byte
		if err := rows.Scan(&a.ID, &a.Provider, &a.Kind, &a.Label, &a.State, &a.ResetAt, &limits, &a.RunnerID); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(limits, &a.Limits); err != nil {
			return nil, fmt.Errorf("usage: limits of %s: %w", a.ID, err)
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

type accountSums struct {
	sums     Sums
	runCount int32
}

type maps struct {
	byAccount   map[string]accountSums
	latestExact map[string]bool
	limitCounts map[string]int32
	lastLimits  map[string]LastLimit
}

func loadMaps(ctx context.Context, tx pgx.Tx, from, to time.Time, accounts []Account) (*maps, error) {
	m := &maps{}
	ids := make([]string, len(accounts))
	for i, a := range accounts {
		ids[i] = a.ID
	}
	var err error
	if m.byAccount, err = sumsByAccount(ctx, tx, from, to); err != nil {
		return nil, err
	}
	if m.latestExact, err = latestExact(ctx, tx, ids); err != nil {
		return nil, err
	}
	if m.limitCounts, err = limitCounts(ctx, tx, ids); err != nil {
		return nil, err
	}
	if m.lastLimits, err = lastLimits(ctx, tx, from, to); err != nil {
		return nil, err
	}
	return m, nil
}

// sumsByAccount is each account's sums and runs in the period.
func sumsByAccount(ctx context.Context, tx pgx.Tx, from, to time.Time) (map[string]accountSums, error) {
	out := map[string]accountSums{}
	rows, err := tx.Query(ctx, `SELECT provider_account_id::text, count(DISTINCT run_id), `+sums+`
		FROM usage_records WHERE at >= $1 AND at < $2 GROUP BY provider_account_id`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var n int32
		var t sumTexts
		if err := rows.Scan(append([]any{&id, &n}, t.targets()...)...); err != nil {
			return nil, err
		}
		s, err := t.sums()
		if err != nil {
			return nil, err
		}
		out[id] = accountSums{s, n}
	}
	return out, rows.Err()
}

// latestExact is whether each account's latest usage, from any day, was exact: how a signed-in
// CLI is paid for. Only the accounts shown, one index lookup each (…_account_at_idx), so a
// refresh never scans every row ever written.
func latestExact(ctx context.Context, tx pgx.Tx, ids []string) (map[string]bool, error) {
	out := map[string]bool{}
	return out, scanPairs(ctx, tx, `SELECT account.id::text, latest.exact
		FROM unnest($1::uuid[]) AS account(id)
		CROSS JOIN LATERAL (SELECT exact FROM usage_records WHERE provider_account_id = account.id ORDER BY at DESC, seq DESC LIMIT 1) AS latest`,
		ids, func(rows pgx.Rows) error {
			var id string
			var exact bool
			if err := rows.Scan(&id, &exact); err != nil {
				return err
			}
			out[id] = exact
			return nil
		})
}

// limitCounts is how many limits each account has reached, ever.
func limitCounts(ctx context.Context, tx pgx.Tx, ids []string) (map[string]int32, error) {
	out := map[string]int32{}
	return out, scanPairs(ctx, tx, `SELECT account.id::text, (SELECT count(*) FROM limit_events WHERE provider_account_id = account.id)
		FROM unnest($1::uuid[]) AS account(id)`, ids, func(rows pgx.Rows) error {
		var id string
		var n int32
		if err := rows.Scan(&id, &n); err != nil {
			return err
		}
		out[id] = n
		return nil
	})
}

// lastLimits is each account's latest limit in the period.
func lastLimits(ctx context.Context, tx pgx.Tx, from, to time.Time) (map[string]LastLimit, error) {
	out := map[string]LastLimit{}
	rows, err := tx.Query(ctx, `SELECT DISTINCT ON (provider_account_id) provider_account_id::text, at, reset_at
		FROM limit_events WHERE at >= $1 AND at < $2 ORDER BY provider_account_id, at DESC, seq DESC`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var l LastLimit
		if err := rows.Scan(&id, &l.At, &l.ResetAt); err != nil {
			return nil, err
		}
		out[id] = l
	}
	return out, rows.Err()
}

// scanPairs runs a query over the accounts' ids and hands each row to scan.
func scanPairs(ctx context.Context, tx pgx.Tx, query string, ids []string, scan func(pgx.Rows) error) error {
	rows, err := tx.Query(ctx, query, ids)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		if err := scan(rows); err != nil {
			return err
		}
	}
	return rows.Err()
}

func accountUsage(ctx context.Context, tx pgx.Tx, a Account, now time.Time, m *maps) (AccountUsage, error) {
	own, ok := m.byAccount[a.ID]
	if !ok {
		own = accountSums{sums: NoUsage()}
	}
	var latest *bool
	if exact, ok := m.latestExact[a.ID]; ok {
		latest = &exact
	}
	billing := BillingOf(a.Kind, latest)
	windows := map[string]WindowUse{}
	if billing == BillingSubscription {
		for _, l := range a.Limits {
			if _, done := windows[l.Window]; done {
				continue
			}
			use, err := windowUse(ctx, tx, a.ID, l.Window, now)
			if err != nil {
				return AccountUsage{}, err
			}
			windows[l.Window] = use
		}
	}
	u := AccountUsage{
		Account: a, Billing: billing, Usage: ToTotals(own.sums), RunCount: own.runCount, LimitEvents: m.limitCounts[a.ID],
		Remaining: RemainingOf(billing, a.Limits, func(window string) WindowUse {
			if use, ok := windows[window]; ok {
				return use
			}
			return WindowUse{new(big.Int), new(big.Int)}
		}),
	}
	if l, ok := m.lastLimits[a.ID]; ok {
		u.LastLimit = &l
	}
	return u, nil
}

// windowUse is what an account used in the window up to now, for a remaining estimate.
func windowUse(ctx context.Context, tx pgx.Tx, accountID, window string, now time.Time) (WindowUse, error) {
	d, err := WindowDuration(window)
	if err != nil {
		return WindowUse{}, err
	}
	var t sumTexts
	if err := tx.QueryRow(ctx, `SELECT `+sums+` FROM usage_records WHERE provider_account_id = $1 AND at > $2 AND at <= $3`,
		accountID, now.Add(-d), now).Scan(t.targets()...); err != nil {
		return WindowUse{}, err
	}
	s, err := t.sums()
	if err != nil {
		return WindowUse{}, err
	}
	tokens := new(big.Int).Add(new(big.Int).Add(s.InputTokens, s.OutputTokens), s.CacheTokens)
	return WindowUse{Tokens: tokens, MicroUSD: new(big.Int).Add(s.ExactMicroUSD, s.EstimatedMicroUSD)}, nil
}

// topRuns is the runs that cost the most in the period, then by tokens.
func topRuns(ctx context.Context, tx pgx.Tx, from, to time.Time) ([]Run, error) {
	rows, err := tx.Query(ctx, `SELECT r.id::text, r.task_key, r.title, r.adapter, r.provider_account_id::text, r.state,
		s.i, s.o, s.c, s.e, s.est, s.u
		FROM (
			SELECT run_id,
				coalesce(sum(input_tokens), 0)::text AS i, coalesce(sum(output_tokens), 0)::text AS o,
				coalesce(sum(cache_tokens), 0)::text AS c,
				coalesce(sum(cost_micro_usd) FILTER (WHERE exact), 0)::text AS e,
				coalesce(sum(cost_micro_usd) FILTER (WHERE NOT exact), 0)::text AS est,
				coalesce(sum(`+rowTotal+`) FILTER (WHERE cost_micro_usd IS NULL), 0)::text AS u,
				coalesce(sum(cost_micro_usd), 0) AS priced, sum(`+rowTotal+`) AS all_tokens
			FROM usage_records WHERE at >= $1 AND at < $2 GROUP BY run_id
		) s JOIN runs r ON r.id = s.run_id
		ORDER BY s.priced DESC, s.all_tokens DESC, s.run_id
		LIMIT $3`, from, to, RunsLimit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Run{}
	for rows.Next() {
		var r Run
		var t sumTexts
		if err := rows.Scan(append([]any{&r.RunID, &r.TaskKey, &r.Title, &r.Adapter, &r.ProviderAccountID, &r.State}, t.targets()...)...); err != nil {
			return nil, err
		}
		s, err := t.sums()
		if err != nil {
			return nil, err
		}
		r.Usage = ToTotals(s)
		out = append(out, r)
	}
	return out, rows.Err()
}
