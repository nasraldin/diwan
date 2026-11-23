package runs

import (
	"math"
	"time"

	"google.golang.org/protobuf/types/known/structpb"

	domainv1 "node/internal/gen/app/domain/v1"
)

// MaxSafeInteger is 2^53 − 1, the largest integer every sum stays inside of (RunUsage.capped).
const MaxSafeInteger int64 = 1<<53 - 1

// microPerDollar is the unit every cost sum is kept in, so many small costs add up exactly.
const microPerDollar = 1_000_000

// Ended states are the ones after which nothing more happens to the run.
var Ended = map[string]bool{
	"handed_off": true, "succeeded": true, "failed": true, "cancelled": true,
}

// Active states are the ones still going (Home › Running now).
var Active = []string{"queued", "starting", "running", "waiting", "paused", "rate_limited"}

// resumesOnProgress are the states an agent's next step moves back to running.
var resumesOnProgress = map[string]bool{"queued": true, "starting": true, "waiting": true}

// Progress is the parts of a run its events change.
type Progress struct {
	State        string
	Activity     string
	StartedAt    *time.Time
	EndedAt      *time.Time
	InputTokens  int64
	OutputTokens int64
	CacheTokens  int64
	// CostMicroUSD is the sum of the priced usage, in micro-dollars.
	CostMicroUSD int64
	UsageExact   bool
	// CostUnpriced: some usage had no known price, so the run's cost is unknown.
	CostUnpriced bool
	// UsageCapped: a sum reached 2^53 − 1 and stopped there. The figures are a lower bound.
	UsageCapped   bool
	CheckpointSHA string
	LastEventSeq  int64
	PauseReason   string
	// MachineDone: the machine sent the run's last event (paused or finished), or holds nothing of it.
	MachineDone bool
}

// Event is one run event, as apply reads it. CostUSDSet is false when the price is null.
type Event struct {
	RunID        string
	Seq          int64
	At           time.Time
	Type         string
	Summary      string
	InputTokens  int64
	OutputTokens int64
	CacheTokens  int64
	CostUSD      float64
	CostUSDSet   bool
	Exact        bool
	SHA          string
	Reason       string
	Outcome      string
	Adapter      string
	// ResetAt is when a rate limit lifts, nil when the provider gave none.
	ResetAt *time.Time
}

// ToMicroUSD converts dollars to whole micro-dollars, rounding half away from zero as
// JavaScript's Math.round does for a non-negative amount.
func ToMicroUSD(usd float64) int64 {
	return int64(math.Round(usd * microPerDollar))
}

// UnpricedLegacyUsage reads an older runner's Codex usage (`costUsd: 0, exact: false`, meaning
// "no price") as unpriced, so a runner that is not updated yet never shows $0.00. Anything else
// is returned as it was.
func UnpricedLegacyUsage(adapter string, event *Event) *Event {
	if event.Type != "usage" || adapter != "codex" || !event.CostUSDSet || event.CostUSD != 0 || event.Exact {
		return event
	}
	next := *event
	next.CostUSDSet = false
	next.CostUSD = 0
	return &next
}

// IsEnded reports whether state is a state nothing more happens in.
func IsEnded(state string) bool { return Ended[state] }

// Apply applies one run event (docs/04 §3.2). It is pure and idempotent: an event at or below
// LastEventSeq changes nothing and the same progress is returned. An ended run only takes its
// checkpoint and usage. Once a run is paused, only the machine's paused or finished changes it.
func Apply(run *Progress, event *Event) *Progress {
	if event.Seq <= run.LastEventSeq {
		return run
	}
	next := *run
	next.LastEventSeq = event.Seq
	ended := IsEnded(run.State)
	progress := func() {
		if !ended && resumesOnProgress[next.State] {
			next.State = "running"
		}
	}
	switch event.Type {
	case "started":
		if next.StartedAt == nil {
			at := event.At
			next.StartedAt = &at
		}
		progress()
	case "activity":
		next.Activity = event.Summary
		progress()
	case "tool_call", "command", "file_changed":
		progress()
	case "question":
		if !ended && next.State != "paused" {
			next.State = "waiting"
		}
	case "usage":
		applyUsage(&next, event)
	case "rate_limited":
		if !ended && next.State != "paused" {
			next.State = "rate_limited"
		}
	case "checkpoint":
		next.CheckpointSHA = event.SHA
	case "paused":
		applyPaused(&next, ended, event.Reason)
	case "finished":
		next.MachineDone = true
		if !ended {
			next.State = event.Outcome
			at := event.At
			next.EndedAt = &at
			next.PauseReason = ""
		}
	case "error":
		// The reason stays in the timeline; the run's state follows finished (or a pause).
	}
	return &next
}

func applyUsage(next *Progress, event *Event) {
	add := func(sum, value int64) int64 {
		if value > MaxSafeInteger-sum {
			next.UsageCapped = true
			return MaxSafeInteger
		}
		return sum + value
	}
	next.InputTokens = add(next.InputTokens, event.InputTokens)
	next.OutputTokens = add(next.OutputTokens, event.OutputTokens)
	next.CacheTokens = add(next.CacheTokens, event.CacheTokens)
	if !event.CostUSDSet {
		next.CostUnpriced = true
	} else {
		next.CostMicroUSD = add(next.CostMicroUSD, ToMicroUSD(event.CostUSD))
	}
	next.UsageExact = next.UsageExact && event.Exact
}

func applyPaused(next *Progress, ended bool, reason string) {
	next.MachineDone = true
	// A rate-limited run pauses too (reason rate_limited): it can be resumed once the limit resets.
	if !ended && next.State != "paused" {
		next.State = "paused"
		next.PauseReason = reason
		return
	}
	// The server guessed when the machine came back without it; the machine's own word wins.
	if next.State == "paused" && next.PauseReason == "machine_lost" {
		next.PauseReason = reason
	}
}

// EventFromProto reads a stored or channel run event. The price is unset when costUsd is null
// or absent.
func EventFromProto(ev *domainv1.RunEvent) (*Event, error) {
	at, err := time.Parse(time.RFC3339, ev.GetAt())
	if err != nil {
		return nil, err
	}
	out := &Event{
		RunID: ev.GetRunId(), Seq: int64(ev.GetSeq()), At: at.UTC(), Type: ev.GetType(),
	}
	payload := ev.GetPayload()
	if payload == nil {
		return out, nil
	}
	fields := payload.GetFields()
	out.Summary = stringField(fields, "summary")
	out.SHA = stringField(fields, "sha")
	out.Reason = stringField(fields, "reason")
	out.Outcome = stringField(fields, "outcome")
	out.Adapter = stringField(fields, "adapter")
	out.InputTokens = numberField(fields, "inputTokens")
	out.OutputTokens = numberField(fields, "outputTokens")
	out.CacheTokens = numberField(fields, "cacheTokens")
	out.Exact = boolField(fields, "exact")
	if usd, ok := numberSet(fields, "costUsd"); ok {
		out.CostUSD, out.CostUSDSet = usd, true
	}
	if reset := stringField(fields, "resetAt"); reset != "" {
		parsed, err := time.Parse(time.RFC3339, reset)
		if err != nil {
			return nil, err
		}
		at := parsed.UTC()
		out.ResetAt = &at
	}
	return out, nil
}

func stringField(fields map[string]*structpb.Value, key string) string {
	value := fields[key]
	if value == nil {
		return ""
	}
	return value.GetStringValue()
}

func numberField(fields map[string]*structpb.Value, key string) int64 {
	usd, ok := numberSet(fields, key)
	if !ok {
		return 0
	}
	return int64(usd)
}

func numberSet(fields map[string]*structpb.Value, key string) (float64, bool) {
	value := fields[key]
	if value == nil || value.GetKind() == nil {
		return 0, false
	}
	if _, null := value.GetKind().(*structpb.Value_NullValue); null {
		return 0, false
	}
	if _, ok := value.GetKind().(*structpb.Value_NumberValue); !ok {
		return 0, false
	}
	return value.GetNumberValue(), true
}

func boolField(fields map[string]*structpb.Value, key string) bool {
	value := fields[key]
	if value == nil {
		return false
	}
	return value.GetBoolValue()
}
