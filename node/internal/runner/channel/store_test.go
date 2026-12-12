package channel

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"testing"
	"time"

	"github.com/google/uuid"

	domainv1 "node/internal/gen/app/domain/v1"
)

func newTestKey() (ed25519.PublicKey, ed25519.PrivateKey, string) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		panic(err)
	}
	return pub, priv, EncodeEd25519PublicKey(pub)
}

func TestStoreEnrollment(t *testing.T) {
	pool := database(t)
	store := &Store{DB: pool}
	ctx := t.Context()

	now := time.Now().UTC()
	_, _, pubKey := newTestKey()

	tokenHash1 := "hash1"
	tokenHash2 := "hash2"
	expiredHash := "hash_expired"

	// 1. Insert expired token
	err := store.InsertEnrollment(ctx, nil, uuid.NewString(), expiredHash, now.Add(-10*time.Minute), "", now)
	if err != nil {
		t.Fatalf("insert expired: %v", err)
	}

	// 2. Insert valid token; expired should be purged
	err = store.InsertEnrollment(ctx, nil, uuid.NewString(), tokenHash1, now.Add(15*time.Minute), "", now)
	if err != nil {
		t.Fatalf("insert valid: %v", err)
	}

	// Expired token cannot enroll
	rec, err := store.Enroll(ctx, nil, expiredHash, now, "MacBook", "macos", pubKey)
	if err != nil || rec != nil {
		t.Fatalf("expired enroll expected nil, got rec=%v, err=%v", rec, err)
	}

	// Valid token enrols successfully
	rec, err = store.Enroll(ctx, nil, tokenHash1, now, "MacBook", "macos", pubKey)
	if err != nil || rec == nil {
		t.Fatalf("valid enroll failed: rec=%v, err=%v", rec, err)
	}
	if rec.Runner.Name != "MacBook" || rec.Runner.Os != "macos" || rec.Runner.HomeFolder != DefaultHomeFolder || rec.Runner.State != "offline" {
		t.Fatalf("unexpected runner record: %+v", rec.Runner)
	}

	// Reusing token fails
	again, err := store.Enroll(ctx, nil, tokenHash1, now, "MacBook2", "macos", pubKey)
	if err != nil || again != nil {
		t.Fatalf("reusing token should return nil, got %v, err=%v", again, err)
	}

	// Unknown token fails
	unknown, err := store.Enroll(ctx, nil, "unknown_hash", now, "MacBook", "macos", pubKey)
	if err != nil || unknown != nil {
		t.Fatalf("unknown token should return nil, got %v, err=%v", unknown, err)
	}

	// Token expiring in the past fails
	err = store.InsertEnrollment(ctx, nil, uuid.NewString(), tokenHash2, now.Add(5*time.Minute), "", now)
	if err != nil {
		t.Fatalf("insert tokenHash2: %v", err)
	}
	late, err := store.Enroll(ctx, nil, tokenHash2, now.Add(10*time.Minute), "MacBook", "macos", pubKey)
	if err != nil || late != nil {
		t.Fatalf("late enroll should return nil, got %v, err=%v", late, err)
	}
}

func TestStoreRunnerCRUD(t *testing.T) {
	pool := database(t)
	store := &Store{DB: pool}
	ctx := t.Context()

	now := time.Now().UTC()
	_, _, pubKey := newTestKey()
	hash := "token_hash_crud"

	if err := store.InsertEnrollment(ctx, nil, uuid.NewString(), hash, now.Add(15*time.Minute), "", now); err != nil {
		t.Fatal(err)
	}
	rec, err := store.Enroll(ctx, nil, hash, now, "MacBook Pro", "macos", pubKey)
	if err != nil || rec == nil {
		t.Fatalf("enroll failed: %v", err)
	}

	testStoreRunnerFind(t, store, ctx, rec.Runner.Id, pubKey)
	testStoreRunnerUpdateAndOffline(t, store, ctx, rec.Runner.Id)
}

func testStoreRunnerFind(t *testing.T, store *Store, ctx context.Context, runnerID string, pubKey string) {
	t.Helper()
	found, err := store.Find(ctx, nil, runnerID, false)
	if err != nil || found == nil {
		t.Fatalf("find failed: %v", err)
	}
	if found.Runner.Id != runnerID || found.PublicKey != pubKey {
		t.Fatalf("found mismatch: %+v", found)
	}

	missing, err := store.Find(ctx, nil, uuid.NewString(), false)
	if err != nil || missing != nil {
		t.Fatalf("missing runner should be nil, got %v", missing)
	}
}

func testStoreRunnerUpdateAndOffline(t *testing.T, store *Store, ctx context.Context, runnerID string) {
	t.Helper()
	list, err := store.List(ctx)
	if err != nil || len(list) != 1 {
		t.Fatalf("list expected 1 runner, got %d (err: %v)", len(list), err)
	}

	newName := "Renamed MacBook"
	newMax := 4
	online := "online"
	updated, err := store.Update(ctx, nil, runnerID, RunnerUpdates{
		Name:           &newName,
		MaxConcurrency: &newMax,
		State:          &online,
		Tools: []*domainv1.RunnerTool{
			{Name: "claude-code", Kind: "agent", Status: "signed_in", SignedIn: true},
		},
		Adapters: []*domainv1.RunnerAdapter{
			{Id: "claude-code", Version: "1.0.0"},
		},
	})
	if err != nil || updated == nil {
		t.Fatalf("update failed: %v", err)
	}
	if updated.Runner.Name != newName || updated.Runner.MaxConcurrency != 4 || updated.Runner.State != "online" || len(updated.Runner.Tools) != 1 || len(updated.Runner.Adapters) != 1 {
		t.Fatalf("updated record mismatch: %+v", updated.Runner)
	}

	// A heartbeat or state-only update (Tools/Adapters nil) must preserve previously stored slices.
	hb := time.Now().UTC()
	afterHeartbeat, err := store.Update(ctx, nil, runnerID, RunnerUpdates{
		LastHeartbeatAt: &hb,
	})
	if err != nil || afterHeartbeat == nil {
		t.Fatalf("heartbeat update failed: %v", err)
	}
	if len(afterHeartbeat.Runner.Tools) != 1 || len(afterHeartbeat.Runner.Adapters) != 1 {
		t.Fatalf("heartbeat update wiped tools/adapters: tools=%d adapters=%d", len(afterHeartbeat.Runner.Tools), len(afterHeartbeat.Runner.Adapters))
	}

	stale, err := store.MarkAllOffline(ctx, nil)
	if err != nil || len(stale) != 1 {
		t.Fatalf("markAllOffline expected 1, got %d, err=%v", len(stale), err)
	}
	if stale[0].Runner.State != "offline" {
		t.Fatalf("expected state offline, got %s", stale[0].Runner.State)
	}
}

func TestStoreAccounts(t *testing.T) {
	pool := database(t)
	store := &Store{DB: pool}
	ctx := t.Context()

	now := time.Now().UTC()
	_, _, pubKey := newTestKey()
	hash := "token_hash_accts"
	_ = store.InsertEnrollment(ctx, nil, uuid.NewString(), hash, now.Add(15*time.Minute), "", now)
	runner, err := store.Enroll(ctx, nil, hash, now, "MacBook", "macos", pubKey)
	if err != nil || runner == nil {
		t.Fatal(err)
	}

	acct := testStoreAccountInsertAndGet(t, store, ctx, runner.Runner.Id)
	testStoreAccountUpdateAndList(t, store, ctx, acct.Id)
}

func testStoreAccountInsertAndGet(t *testing.T, store *Store, ctx context.Context, runnerID string) *domainv1.ProviderAccount {
	t.Helper()
	acct, err := store.InsertLocalCliAccount(ctx, nil, runnerID, "claude-code", "claude", "local:claude-code@MacBook")
	if err != nil || acct == nil {
		t.Fatalf("insert account failed: %v", err)
	}
	if acct.Provider != "claude" || acct.Kind != "localCli" || acct.State != "active" {
		t.Fatalf("unexpected account: %+v", acct)
	}

	got, err := store.GetAccount(ctx, acct.Id)
	if err != nil || got == nil {
		t.Fatalf("getAccount failed: %v", err)
	}
	if got.SecretRef != "localCli:"+runnerID+"/claude-code" || *got.Tool != "claude-code" {
		t.Fatalf("unexpected account record: %+v", got)
	}

	localList, err := store.ListLocalCliAccounts(ctx, nil, runnerID, false)
	if err != nil || len(localList) != 1 {
		t.Fatalf("expected 1 local account, got %d, err=%v", len(localList), err)
	}
	return acct
}

func testStoreAccountUpdateAndList(t *testing.T, store *Store, ctx context.Context, acctID string) {
	t.Helper()
	errState := "error"
	newLabel := "local:claude-code@MacBook-updated"
	upAcct, err := store.UpdateAccount(ctx, nil, acctID, &errState, &newLabel)
	if err != nil || upAcct == nil {
		t.Fatalf("updateAccount failed: %v", err)
	}
	if upAcct.State != "error" || upAcct.Label != newLabel {
		t.Fatalf("unexpected updated account: %+v", upAcct)
	}

	all, err := store.ListAccounts(ctx)
	if err != nil || len(all) != 1 {
		t.Fatalf("expected 1 account, got %d, err=%v", len(all), err)
	}
}

func TestStoreRuns(t *testing.T) {
	pool := database(t)
	store := &Store{DB: pool}
	ctx := t.Context()

	now := time.Now().UTC()
	_, _, pubKey1 := newTestKey()
	_, _, pubKey2 := newTestKey()

	_ = store.InsertEnrollment(ctx, nil, uuid.NewString(), "hash_r1", now.Add(15*time.Minute), "", now)
	r1, _ := store.Enroll(ctx, nil, "hash_r1", now, "R1", "macos", pubKey1)

	_ = store.InsertEnrollment(ctx, nil, uuid.NewString(), "hash_r2", now.Add(15*time.Minute), "", now)
	r2, _ := store.Enroll(ctx, nil, "hash_r2", now, "R2", "linux", pubKey2)

	runID := uuid.NewString()

	testStoreRunAssignment(t, store, ctx, runID, r1.Runner.Id, r2.Runner.Id)
	testStoreRunReleaseAndEnd(t, store, ctx, runID, r1.Runner.Id, r2.Runner.Id, now)
}

func TestReleaseRunKeepsACompletionBeingCommitted(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
	defer cancel()
	runID := uuid.NewString()
	if assigned, err := env.store.AssignRun(ctx, nil, runID, runnerID, "claude-code"); err != nil || !assigned {
		t.Fatalf("assign run: %t (%v)", assigned, err)
	}

	completion, err := env.store.DB.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = completion.Rollback(ctx) }()
	var holder int
	if err := completion.QueryRow(ctx, `SELECT pg_backend_pid()`).Scan(&holder); err != nil {
		t.Fatal(err)
	}
	if err := env.store.EndRun(ctx, completion, runID, time.Now()); err != nil {
		t.Fatal(err)
	}

	released := make(chan error, 1)
	go func() { released <- env.store.ReleaseRun(ctx, runID, runnerID) }()
	waitForBlockedRunnerRead(t, client, env.store.DB, holder)
	if err := completion.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-released; err != nil {
		t.Fatal(err)
	}
	owner, err := env.store.RunOwner(ctx, nil, runID)
	if err != nil || owner != runnerID {
		t.Fatalf("releasing the dispatch dropped the completed assignment: %q (%v)", owner, err)
	}
}

func testStoreRunAssignment(t *testing.T, store *Store, ctx context.Context, runID, r1ID, r2ID string) {
	t.Helper()
	ok, err := store.AssignRun(ctx, nil, runID, r1ID, "claude-code")
	if err != nil || !ok {
		t.Fatalf("assign run to r1 failed: ok=%v, err=%v", ok, err)
	}

	ok, err = store.AssignRun(ctx, nil, runID, r2ID, "claude-code")
	if err != nil || ok {
		t.Fatalf("assign run to r2 should be false, got ok=%v, err=%v", ok, err)
	}

	owner, err := store.RunOwner(ctx, nil, runID)
	if err != nil || owner != r1ID {
		t.Fatalf("runOwner expected r1, got %s, err=%v", owner, err)
	}

	started, err := store.RunStarted(ctx, nil, runID)
	if err != nil || started {
		t.Fatalf("runStarted expected false, got %v, err=%v", started, err)
	}
}

func testStoreRunReleaseAndEnd(t *testing.T, store *Store, ctx context.Context, runID, r1ID, r2ID string, now time.Time) {
	t.Helper()
	if err := store.ReleaseRun(ctx, runID, r1ID); err != nil {
		t.Fatalf("releaseRun failed: %v", err)
	}

	ok, err := store.AssignRun(ctx, nil, runID, r2ID, "claude-code")
	if err != nil || !ok {
		t.Fatalf("assign run to r2 after release failed: ok=%v, err=%v", ok, err)
	}

	if err := store.EndRun(ctx, nil, runID, now); err != nil {
		t.Fatalf("endRun failed: %v", err)
	}
	started, err := store.RunStarted(ctx, nil, runID)
	if err != nil || !started {
		t.Fatalf("runStarted after end expected true, got %v, err=%v", started, err)
	}

	if err := store.ReleaseRun(ctx, runID, r2ID); err != nil {
		t.Fatalf("releaseRun failed: %v", err)
	}
	owner, err := store.RunOwner(ctx, nil, runID)
	if err != nil || owner != r2ID {
		t.Fatalf("run should still be owned by r2 after release: %s", owner)
	}
}
