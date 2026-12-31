package events

import (
	"context"
	"errors"
	"testing"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

func TestReplayChecksTheSessionBeforeSendingTheNextEvent(t *testing.T) {
	expired := errors.New("expired session")
	ticks := make(chan time.Time, 2)
	sent := 0
	f := follower{
		ticks: ticks,
		check: func(context.Context) error { return expired },
		send: func(Frame) error {
			sent++
			ticks <- time.Now() // the session expires while the first send is blocked
			return nil
		},
	}
	if err := f.deliver(t.Context(), Frame{Event: &domainv1.DomainEvent{Seq: 1}}); err != nil {
		t.Fatal(err)
	}
	if err := f.deliver(t.Context(), Frame{Event: &domainv1.DomainEvent{Seq: 2}}); !errors.Is(err, expired) || sent != 1 {
		t.Fatalf("delivered %d events before %v", sent, err)
	}
}
