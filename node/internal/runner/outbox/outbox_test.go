package outbox

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"google.golang.org/protobuf/types/known/structpb"

	domainv1 "node/internal/gen/app/domain/v1"
)

// writerEnv makes the test binary run as the helper process of the kill test (see writer), in
// the folder it is started in.
const writerEnv = "OUTBOX_TEST_WRITER"

func TestMain(m *testing.M) {
	if os.Getenv(writerEnv) != "" {
		os.Exit(writer("."))
	}
	os.Exit(m.Run())
}

func event(runID string, seq int64) *domainv1.RunEvent {
	return eventWith(runID, seq, fmt.Sprintf("step %d", seq))
}

func eventWith(runID string, seq int64, summary string) *domainv1.RunEvent {
	payload, err := structpb.NewStruct(map[string]any{"summary": summary})
	if err != nil {
		panic(err)
	}
	return &domainv1.RunEvent{
		RunId:   runID,
		Seq:     float64(seq),
		At:      time.Now().UTC().Format(time.RFC3339),
		Type:    "activity",
		Payload: payload,
	}
}

func seqs(entries []Entry) []int64 {
	out := []int64{}
	for _, e := range entries {
		out = append(out, e.Seq)
	}
	return out
}

func mustOpen(t *testing.T, root string) *Outbox {
	t.Helper()
	o, err := Open(root)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = o.Release() })
	return o
}

func mustCreate(t *testing.T, o *Outbox) (*Run, string) {
	t.Helper()
	id := uuid.NewString()
	run, err := o.Create(id, "ajrly")
	if err != nil {
		t.Fatal(err)
	}
	return run, id
}

func appendAll(t *testing.T, run *Run, id string, from, to int64) {
	t.Helper()
	for seq := from; seq <= to; seq++ {
		if err := run.Append(event(id, seq)); err != nil {
			t.Fatal(err)
		}
	}
}

// queueAll adds events from..to without waiting for each, then waits for the last: they share
// fsyncs, as concurrent appenders do.
func queueAll(t *testing.T, run *Run, id string, from, to int64) {
	t.Helper()
	var wait func() error
	for seq := from; seq <= to; seq++ {
		var err error
		if wait, err = run.Queue(event(id, seq)); err != nil {
			t.Fatal(err)
		}
	}
	if err := wait(); err != nil {
		t.Fatal(err)
	}
}

func TestKeepsEventsOnDiskUntilAckedAcrossARestart(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	queueAll(t, run, id, 0, 3)
	if got := seqs(run.Pending(10)); !slices.Equal(got, []int64{0, 1, 2, 3}) {
		t.Fatalf("pending %v", got)
	}
	if err := run.Ack(1); err != nil {
		t.Fatal(err)
	}
	if err := o.Release(); err != nil {
		t.Fatal(err)
	}

	// A new runner process finds what was not acked yet.
	again := mustOpen(t, folder).Get(id)
	if again == nil {
		t.Fatal("the run is gone")
	}
	if got := seqs(again.Pending(10)); !slices.Equal(got, []int64{2, 3}) {
		t.Fatalf("pending after a restart %v", got)
	}
	if again.NextSeq() != 4 {
		t.Fatalf("next seq %d", again.NextSeq())
	}
	if got := seqs(again.Pending(1)); !slices.Equal(got, []int64{2}) {
		t.Fatalf("limit: %v", got)
	}
}

func TestRefusesAnOutOfOrderSeqAndAppendsAfterClose(t *testing.T) {
	o := mustOpen(t, t.TempDir())
	run, id := mustCreate(t, o)
	if err := run.Append(event(id, 1)); err == nil || !strings.Contains(err.Error(), "expected seq 0") {
		t.Fatalf("got %v", err)
	}
	if err := run.Append(event(id, 0)); err != nil {
		t.Fatal(err)
	}
	if err := run.Close(); err != nil {
		t.Fatal(err)
	}
	if err := run.Append(event(id, 1)); err == nil || !strings.Contains(err.Error(), "closed") {
		t.Fatalf("got %v", err)
	}
}

func TestRefusesAnEventThatBreaksItsContract(t *testing.T) {
	o := mustOpen(t, t.TempDir())
	run, id := mustCreate(t, o)
	bad := event(id, 0)
	bad.Type = "no_such_type"
	if err := run.Append(bad); err == nil {
		t.Fatal("an unknown type was stored")
	}
	empty := eventWith(id, 0, "")
	if err := run.Append(empty); err == nil {
		t.Fatal("an activity with no summary was stored")
	}
	tooLong := eventWith(id, 0, strings.Repeat("x", 16_385))
	if err := run.Append(tooLong); err == nil {
		t.Fatal("a summary past the limit was stored")
	}
	if run.NextSeq() != 0 {
		t.Fatal("a refused event took a seq")
	}
}

func TestRemovesARunOnceItIsClosedAndEveryEventAckedAlsoOnTheNextOpen(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 0)
	if err := run.Close(); err != nil {
		t.Fatal(err)
	}
	if run.Done() {
		t.Fatal("done before the ack")
	}
	if err := run.Ack(0); err != nil {
		t.Fatal(err)
	}
	if !run.Done() {
		t.Fatal("not done after the ack")
	}
	if err := o.Release(); err != nil {
		t.Fatal(err)
	}
	reopened := mustOpen(t, folder)
	if reopened.Get(id) != nil {
		t.Fatal("a finished run came back")
	}
	if !reopened.Ended(id) {
		t.Fatal("a finished run left no tombstone")
	}
	if _, err := os.Stat(filepath.Join(folder, id)); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("the run's folder is still there: %v", err)
	}
}

// Close writes the closed marker after setting closed; the connection may Remove as soon as
// Done() is true. That delete must not make Close fail (rename of the marker into a gone folder).
func TestCloseSucceedsWhenRemoveWinsTheRace(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 0)
	if err := run.Ack(0); err != nil {
		t.Fatal(err)
	}
	var closeErr, removeErr error
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		closeErr = run.Close()
	}()
	go func() {
		defer wg.Done()
		// Wait until Close has marked the run closed so Done() is true, then Remove.
		for !run.Closed() {
			time.Sleep(time.Millisecond)
		}
		removeErr = o.Remove(id)
	}()
	wg.Wait()
	if closeErr != nil {
		t.Fatalf("Close: %v", closeErr)
	}
	if removeErr != nil {
		t.Fatalf("Remove: %v", removeErr)
	}
	if o.Get(id) != nil {
		t.Fatal("run still in the outbox")
	}
	if !o.Ended(id) {
		t.Fatal("no tombstone")
	}
}

func TestDropsATornLastLineACrashMidWriteButNotDamageElsewhere(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 1)
	if err := o.Release(); err != nil {
		t.Fatal(err)
	}
	appendBytes(t, folder, id, `{"runId":"`)
	reopened, err := Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	again := reopened.Get(id)
	if again.NextSeq() != 2 {
		t.Fatalf("next seq %d", again.NextSeq())
	}
	if err := again.Append(event(id, 2)); err != nil {
		t.Fatal(err)
	}
	_ = reopened.Release()
	text := readEvents(t, folder, id)
	if len(strings.Split(strings.TrimSpace(text), "\n")) != 3 {
		t.Fatalf("file:\n%s", text)
	}

	lines := strings.Split(text, "\n")
	lines[0] = "garbage"
	if err := os.WriteFile(filepath.Join(folder, id, eventsFile), []byte(strings.Join(lines, "\n")), 0o600); err != nil {
		t.Fatal(err)
	}
	var corrupt *CorruptError
	if _, err := Open(folder); !errors.As(err, &corrupt) || corrupt.Line != 1 {
		t.Fatalf("damage before the end must be refused, got %v", err)
	}
}

func readEvents(t *testing.T, folder, id string) string {
	t.Helper()
	root, err := os.OpenRoot(folder)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	text, err := root.ReadFile(filepath.Join(id, eventsFile))
	if err != nil {
		t.Fatal(err)
	}
	return string(text)
}

func appendBytes(t *testing.T, folder, id, text string) {
	t.Helper()
	root, err := os.OpenRoot(folder)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	f, err := root.OpenFile(filepath.Join(id, eventsFile), os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.WriteString(text); err != nil {
		t.Fatal(err)
	}
	if err := f.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestKeepsAWholeLastEventWhoseNewlineWasLostAndStaysLoadable(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 0)
	_ = o.Release()
	entry, err := Encode(event(id, 1))
	if err != nil {
		t.Fatal(err)
	}
	appendBytes(t, folder, id, string(entry.JSON))
	reopened, err := Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	again := reopened.Get(id)
	if again.NextSeq() != 2 {
		t.Fatalf("next seq %d", again.NextSeq())
	}
	if err := again.Append(event(id, 2)); err != nil {
		t.Fatal(err)
	}
	_ = reopened.Release()
	last := mustOpen(t, folder).Get(id)
	if got := seqs(last.Pending(10)); !slices.Equal(got, []int64{0, 1, 2}) {
		t.Fatalf("pending %v", got)
	}
}

func TestClearsAFolderACrashLeftBeforeAnyEventAndLoadsOneWhoseMetaIsMissing(t *testing.T) {
	folder := t.TempDir()
	empty := uuid.NewString()
	if err := os.Mkdir(filepath.Join(folder, empty), 0o700); err != nil {
		t.Fatal(err)
	}
	o := mustOpen(t, folder)
	orphan, id := mustCreate(t, o)
	appendAll(t, orphan, id, 0, 0)
	_ = o.Release()
	if err := os.Remove(filepath.Join(folder, id, metaFile)); err != nil {
		t.Fatal(err)
	}
	reopened := mustOpen(t, folder)
	if reopened.Get(empty) != nil {
		t.Fatal("an empty folder became a run")
	}
	if _, err := os.Stat(filepath.Join(folder, empty)); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("the empty folder was not cleared")
	}
	if got := reopened.Get(id); got == nil || len(got.Pending(10)) != 1 || got.Meta().Project != "unknown" {
		t.Fatalf("the run with no meta.json: %+v", got)
	}
}

func TestOutboxKeepsQueuedEventsWhenRestoreCopiesTheWrongMetadata(t *testing.T) {
	folder := t.TempDir()
	box := mustOpen(t, folder)
	first, firstID := mustCreate(t, box)
	second, secondID := mustCreate(t, box)
	appendAll(t, first, firstID, 0, 1)
	appendAll(t, second, secondID, 0, 2)
	if err := box.Release(); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(folder)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	wrongPath := filepath.Join(firstID, metaFile)
	original, err := root.ReadFile(wrongPath)
	if err != nil {
		t.Fatal(err)
	}
	other, err := root.ReadFile(filepath.Join(secondID, metaFile))
	if err != nil {
		t.Fatal(err)
	}
	if err := root.WriteFile(wrongPath, other, 0o600); err != nil {
		t.Fatal(err)
	}
	if restored, err := Open(folder); err == nil {
		_ = restored.Release()
		t.Fatal("accepted a second copy of another run's metadata")
	} else if !strings.Contains(err.Error(), firstID+"/meta.json") {
		t.Fatalf("expected the damaged metadata path, got %v", err)
	}
	if err := root.WriteFile(wrongPath, original, 0o600); err != nil {
		t.Fatal(err)
	}
	reopened := mustOpen(t, folder)
	if run := reopened.Get(firstID); run == nil || !slices.Equal(seqs(run.Pending(10)), []int64{0, 1}) {
		t.Fatal("the first run lost its queued events")
	}
	if run := reopened.Get(secondID); run == nil || !slices.Equal(seqs(run.Pending(10)), []int64{0, 1, 2}) {
		t.Fatal("the second run lost its queued events")
	}
}

func TestAfterAFailedWriteRefusesFurtherEventsButStillClosesAndRemoves(t *testing.T) {
	o := mustOpen(t, t.TempDir())
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 0)
	if err := run.Release(); err != nil { // the file handle is gone, so the next write fails
		t.Fatal(err)
	}
	if err := run.Append(event(id, 1)); err == nil {
		t.Fatal("a write to a closed file worked")
	}
	if err := run.Append(event(id, 2)); err == nil {
		t.Fatal("a run that failed took another event")
	}
	if err := run.Close(); err != nil {
		t.Fatal(err)
	}
	if err := o.Remove(id); err != nil {
		t.Fatal(err)
	}
	if !o.Ended(id) {
		t.Fatal("no tombstone")
	}
}

func TestR8CompactsAckedEventsOffDiskAndReloadsWithTheRightSeqs(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	queueAll(t, run, id, 0, 2500)
	if err := run.Ack(2495); err != nil {
		t.Fatal(err)
	}
	run.Flushed()
	if lines := strings.Count(readEvents(t, folder, id), "\n"); lines >= 100 {
		t.Fatalf("%d lines are left on disk", lines)
	}
	if run.UnackedBytes() >= 10_000 {
		t.Fatalf("%d unacked bytes", run.UnackedBytes())
	}
	_ = o.Release()
	again := mustOpen(t, folder).Get(id)
	if again.NextSeq() != 2501 {
		t.Fatalf("next seq %d", again.NextSeq())
	}
	if got := seqs(again.Pending(10)); !slices.Equal(got, []int64{2496, 2497, 2498, 2499, 2500}) {
		t.Fatalf("pending %v", got)
	}
	if err := again.Append(event(id, 2501)); err != nil {
		t.Fatal(err)
	}
}

func TestR8KeepsTheNextSeqAfterEveryEventWasAckedAndCompactedAway(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	queueAll(t, run, id, 0, 1200)
	if err := run.Ack(1200); err != nil {
		t.Fatal(err)
	}
	run.Flushed()
	_ = o.Release()
	if got := mustOpen(t, folder).Get(id).NextSeq(); got != 1201 {
		t.Fatalf("next seq %d", got)
	}
}

func TestR8KeepsTheLastEventOfACompactedFileSoRecoveryCanReadIt(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	queueAll(t, run, id, 0, 1200)
	if err := run.Ack(1200); err != nil {
		t.Fatal(err)
	}
	_ = o.Release()
	last, ok := mustOpen(t, folder).Get(id).Last()
	if !ok || last.Seq != 1200 || last.Type != "activity" {
		t.Fatalf("last %+v, %v", last, ok)
	}
}

func TestR12SyncsTheRunFolderAfterEveryRenameAndAfterCreatingTheEventFile(t *testing.T) {
	var mu sync.Mutex
	var synced []string
	previous := syncDirectory
	syncDirectory = func(folder string) error {
		mu.Lock()
		synced = append(synced, folder)
		mu.Unlock()
		return previous(folder)
	}
	t.Cleanup(func() { syncDirectory = previous })
	count := func(folder string) int {
		mu.Lock()
		defer mu.Unlock()
		return strings.Count(strings.Join(synced, "\n")+"\n", folder+"\n")
	}

	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	runFolder := filepath.Join(folder, id)
	// meta.json renamed into place, events.jsonl created.
	if count(runFolder) < 2 {
		t.Fatalf("%d syncs after creating a run", count(runFolder))
	}
	mu.Lock()
	synced = nil
	mu.Unlock()
	queueAll(t, run, id, 0, 1100)
	if err := run.Ack(1100); err != nil {
		t.Fatal(err)
	}
	run.Flushed()
	// The acked cursor and the compacted events file: both renames are synced.
	if count(runFolder) < 2 {
		t.Fatalf("%d syncs after an ack and a compaction", count(runFolder))
	}
}

// appendNext appends events from a goroutine that does not know the others' seqs: it takes the
// next one and tries again when another appender got there first.
func appendNext(t *testing.T, run *Run, id string, count int) {
	t.Helper()
	for range count {
		for {
			err := run.Append(event(id, run.NextSeq()))
			if err == nil {
				break
			}
			if !strings.Contains(err.Error(), "expected seq") {
				t.Error(err)
				return
			}
		}
	}
}

func TestEventsAppendedFromSeveralGoroutinesKeepTheirOrderOnDisk(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	var wg sync.WaitGroup
	for range 20 {
		wg.Go(func() { appendNext(t, run, id, 25) })
	}
	wg.Wait()
	_ = o.Release()
	got := seqs(mustOpen(t, folder).Get(id).Pending(1000))
	if len(got) != 500 {
		t.Fatalf("%d events survived", len(got))
	}
	for i, seq := range got {
		if seq != int64(i) {
			t.Fatalf("seq %d at position %d", seq, i)
		}
	}
}

func TestADurableEventIsAnnouncedAndNotBeforeItIsOnDisk(t *testing.T) {
	o := mustOpen(t, t.TempDir())
	var mu sync.Mutex
	announced := 0
	o.OnDurable(func() { mu.Lock(); announced++; mu.Unlock() })
	run, id := mustCreate(t, o)
	if len(run.Pending(10)) != 0 {
		t.Fatal("pending before any append")
	}
	appendAll(t, run, id, 0, 0)
	mu.Lock()
	defer mu.Unlock()
	if announced == 0 || len(run.Pending(10)) != 1 {
		t.Fatalf("announced %d times, %d pending", announced, len(run.Pending(10)))
	}
}

func TestTombstonesOlderThanThirtyDaysGo(t *testing.T) {
	folder := t.TempDir()
	o := mustOpen(t, folder)
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 0)
	if err := o.Remove(id); err != nil {
		t.Fatal(err)
	}
	if !o.Ended(id) || o.Ended("not-a-run-id") {
		t.Fatal("the tombstone is not found by id")
	}
	old := time.Now().AddDate(0, 0, -31)
	if err := os.Chtimes(filepath.Join(folder, endedFolder, id), old, old); err != nil {
		t.Fatal(err)
	}
	if mustOpen(t, folder).Ended(id) {
		t.Fatal("a tombstone older than 30 days stayed")
	}
}

// writer is the helper process of TestAnOutboxSurvivesBeingKilledDuringAWrite: it opens (or
// makes) a run in folder and keeps queueing big batches of events, saying after each one which
// seq is durable, until it is killed.
func writer(folder string) int {
	o, err := Open(folder)
	if err != nil {
		fmt.Fprintln(os.Stderr, "open:", err)
		return 1
	}
	runs := o.List()
	var run *Run
	if len(runs) > 0 {
		run = runs[0]
	} else if run, err = o.Create(uuid.NewString(), "ajrly"); err != nil {
		fmt.Fprintln(os.Stderr, "create:", err)
		return 1
	}
	summary := strings.Repeat("x", 16_000)
	for {
		var wait func() error
		for range 40 {
			if wait, err = run.Queue(eventWith(run.ID(), run.NextSeq(), summary)); err != nil {
				fmt.Fprintln(os.Stderr, "queue:", err)
				return 1
			}
		}
		if err := wait(); err != nil {
			fmt.Fprintln(os.Stderr, "wait:", err)
			return 1
		}
		fmt.Println(run.NextSeq() - 1)
	}
}

// command is the program at path, which the caller names.
func command(ctx context.Context, path string) *exec.Cmd { return exec.CommandContext(ctx, path) }

// reportedBy runs the helper in folder, waits until it has reported `reports` durable batches,
// kills it with SIGKILL, and returns the last seq it reported durable.
func reportedBy(t *testing.T, folder string, reports int) int64 {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), time.Minute)
	defer cancel()
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := command(ctx, exe)
	cmd.Dir = folder
	cmd.Env = append(os.Environ(), writerEnv+"=1")
	out, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	last := int64(-1)
	lines := bufio.NewScanner(out)
	for i := 0; i < reports && lines.Scan(); i++ {
		if last, err = strconv.ParseInt(lines.Text(), 10, 64); err != nil {
			t.Fatal(err)
		}
	}
	// A crash: no shutdown, no last flush.
	_ = cmd.Process.Kill()
	_ = cmd.Wait()
	return last
}

// checkAfterKill opens the outbox in folder and checks the one run in it: every event up to
// reported is there, and the seqs follow one another to the end.
func checkAfterKill(t *testing.T, folder string, reported int64) {
	t.Helper()
	o, err := Open(folder)
	if err != nil {
		t.Fatalf("the outbox does not open after a kill: %v", err)
	}
	defer func() { _ = o.Release() }()
	runs := o.List()
	if len(runs) != 1 {
		t.Fatalf("%d runs", len(runs))
	}
	run := runs[0]
	if run.NextSeq()-1 < reported {
		t.Fatalf("event %d was reported durable, but the outbox ends at %d", reported, run.NextSeq()-1)
	}
	pending := seqs(run.Pending(1 << 30))
	if len(pending) == 0 || pending[len(pending)-1] != run.NextSeq()-1 {
		t.Fatalf("pending ends at %v, next seq %d", pending[max(0, len(pending)-1):], run.NextSeq())
	}
	for i := 1; i < len(pending); i++ {
		if pending[i] != pending[i-1]+1 {
			t.Fatalf("a gap between %d and %d", pending[i-1], pending[i])
		}
	}
}

func TestAnOutboxSurvivesBeingKilledDuringAWrite(t *testing.T) {
	folder := t.TempDir()
	reported := int64(-1)
	for round := range 6 {
		if round%2 == 1 {
			// An ack, as a connection would send, before more events and the next kill.
			if err := ackWhatIsThere(folder, reported-10); err != nil {
				t.Fatal(err)
			}
		}
		reported = max(reported, reportedBy(t, folder, 2+round%3))
		checkAfterKill(t, folder, reported)
	}
}

// ackWhatIsThere acks seq in the one run of the outbox in folder.
func ackWhatIsThere(folder string, seq int64) error {
	o, err := Open(folder)
	if err != nil {
		return err
	}
	defer func() { _ = o.Release() }()
	return o.List()[0].Ack(seq)
}

// copyOfCut makes an outbox folder whose only run has the first cut bytes of events.
func copyOfCut(t *testing.T, id string, events []byte, cut int) string {
	t.Helper()
	folder := t.TempDir()
	if err := os.Mkdir(filepath.Join(folder, id), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(folder, id, eventsFile), events[:cut], 0o600); err != nil {
		t.Fatal(err)
	}
	return folder
}

func TestAKillAtAnyByteOfTheLastWriteLeavesALoadableOutbox(t *testing.T) {
	source := t.TempDir()
	o := mustOpen(t, source)
	run, id := mustCreate(t, o)
	appendAll(t, run, id, 0, 2)
	_ = o.Release()
	whole := []byte(readEvents(t, source, id))
	// Where the third event's line starts.
	start := strings.LastIndex(string(whole[:len(whole)-1]), "\n") + 1
	for cut := start; cut <= len(whole); cut++ {
		folder := copyOfCut(t, id, whole, cut)
		// Only the whole event line counts (its newline may be the part that was lost).
		want := []int64{0, 1}
		if cut >= len(whole)-1 {
			want = []int64{0, 1, 2}
		}
		checkCut(t, folder, id, want)
	}
}

// checkCut opens the cut outbox, expects want pending, then appends one more and expects the
// next open to hold all of them.
func checkCut(t *testing.T, folder, id string, want []int64) {
	t.Helper()
	reopened, err := Open(folder)
	if err != nil {
		t.Fatalf("%v: the outbox does not open: %v", want, err)
	}
	again := reopened.Get(id)
	if got := seqs(again.Pending(10)); !slices.Equal(got, want) {
		t.Fatalf("pending %v, want %v", got, want)
	}
	if err := again.Append(event(id, again.NextSeq())); err != nil {
		t.Fatal(err)
	}
	_ = reopened.Release()
	after, err := Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = after.Release() }()
	if got := len(after.Get(id).Pending(10)); got != len(want)+1 {
		t.Fatalf("%d events after appending to %v", got, want)
	}
}
