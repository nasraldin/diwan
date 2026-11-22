package eventlog

import (
	"testing"
	"time"
)

func TestAppendNumbersFromOneWithoutGaps(t *testing.T) {
	log := New()
	for want := uint64(1); want <= 5; want++ {
		if got := log.Append("t", nil, time.Unix(0, 0)); got != want {
			t.Fatalf("Append() = %d, want %d", got, want)
		}
	}
	if got := log.Latest(); got != 5 {
		t.Fatalf("Latest() = %d, want 5", got)
	}
}

func TestAfterReadsInPagesAndSignalsTheNextWrite(t *testing.T) {
	log := New()
	for range 5 {
		log.Append("t", nil, time.Now())
	}
	page, latest, _ := log.After(1, 2)
	if len(page) != 2 || page[0].GetSequence() != 2 || page[1].GetSequence() != 3 || latest != 5 {
		t.Fatalf("After(1, 2) = %v, latest %d", page, latest)
	}
	page, _, written := log.After(5, 10)
	if len(page) != 0 {
		t.Fatalf("After(5) returned %d events, want none", len(page))
	}
	select {
	case <-written:
		t.Fatal("signalled before a write")
	default:
	}
	log.Append("t", nil, time.Now())
	select {
	case <-written:
	case <-time.After(time.Second):
		t.Fatal("no signal after Append")
	}
}
