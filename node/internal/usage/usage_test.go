package usage

import (
	"math"
	"math/big"
	"testing"
	"time"
)

// The cases of apps/server/src/usage/period.test.ts and summary.test.ts, carried by name.

func zone(t *testing.T, name string) *time.Location {
	t.Helper()
	loc, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

func at(t *testing.T, s string) time.Time {
	t.Helper()
	v, err := time.Parse(time.RFC3339Nano, s)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func bounds(t *testing.T, now, name, from, to string) {
	t.Helper()
	f, e := DayBounds(at(t, now), zone(t, name))
	if !f.Equal(at(t, from)) || !e.Equal(at(t, to)) {
		t.Fatalf("%s in %s: [%s, %s), want [%s, %s)", now, name, f.UTC().Format(time.RFC3339), e.UTC().Format(time.RFC3339), from, to)
	}
}

func TestDayBoundsTheOwnersCalendarDay(t *testing.T) {
	t.Run("is the day where the owner is, not on the server's clock", func(t *testing.T) {
		// 10:00 UTC is 14:00 in Dubai (UTC+4): the day began at 20:00 UTC the evening before.
		bounds(t, "2026-11-10T10:00:00Z", "Asia/Dubai", "2026-11-09T20:00:00Z", "2026-11-10T20:00:00Z")
		// 21:00 UTC is already 01:00 the next day in Dubai.
		bounds(t, "2026-11-10T21:00:00Z", "Asia/Dubai", "2026-11-10T20:00:00Z", "2026-11-11T20:00:00Z")
		bounds(t, "2026-11-10T23:59:59Z", "UTC", "2026-11-10T00:00:00Z", "2026-11-11T00:00:00Z")
	})
	t.Run("includes its first instant and ends where the next day starts", func(t *testing.T) {
		start := at(t, "2026-11-09T20:00:00Z")
		if from, _ := DayBounds(start, zone(t, "Asia/Dubai")); !from.Equal(start) {
			t.Fatalf("from %s", from)
		}
		if _, to := DayBounds(start.Add(-time.Millisecond), zone(t, "Asia/Dubai")); !to.Equal(start) {
			t.Fatalf("to %s", to)
		}
	})
	t.Run("has 23 hours when the clocks go forward and 25 when they go back", func(t *testing.T) {
		bounds(t, "2026-03-08T15:00:00Z", "America/New_York", "2026-03-08T05:00:00Z", "2026-03-09T04:00:00Z")
		bounds(t, "2026-11-01T15:00:00Z", "America/New_York", "2026-11-01T04:00:00Z", "2026-11-02T05:00:00Z")
	})
	t.Run("starts at the first hour that exists when midnight is skipped", func(t *testing.T) {
		// Chile moves 00:00 to 01:00 on the first Sunday of September: 6 September 2026 starts at
		// 01:00 local (UTC−3), which is 04:00 UTC.
		bounds(t, "2026-09-06T15:00:00Z", "America/Santiago", "2026-09-06T04:00:00Z", "2026-09-07T03:00:00Z")
	})
	t.Run("works across the date line and at half-hour offsets", func(t *testing.T) {
		bounds(t, "2026-11-10T12:00:00Z", "Pacific/Kiritimati", "2026-11-10T10:00:00Z", "2026-11-11T10:00:00Z")
		bounds(t, "2026-11-10T12:00:00Z", "Asia/Kolkata", "2026-11-09T18:30:00Z", "2026-11-10T18:30:00Z")
	})
}

func with(f func(*Sums)) Sums {
	s := NoUsage()
	f(&s)
	return s
}

func TestUsageSums(t *testing.T) {
	t.Run("turn micro-dollars into dollars only at the end, so cents add up", func(t *testing.T) {
		tenth := with(func(s *Sums) { s.EstimatedMicroUSD = big.NewInt(100_000) })
		sum := NoUsage()
		for range 3 {
			sum = Add(sum, tenth)
		}
		// 0.1 + 0.1 + 0.1 in floating point is 0.30000000000000004.
		if got := ToTotals(sum).EstimatedCostUSD; got != 0.3 {
			t.Fatalf("%v", got)
		}
		if got := ToTotals(with(func(s *Sums) { s.ExactMicroUSD = big.NewInt(1) })).ExactCostUSD; got != 0.000001 {
			t.Fatalf("%v", got)
		}
	})
	t.Run("keep unpriced tokens apart from the priced cost", func(t *testing.T) {
		sum := Add(
			with(func(s *Sums) { s.InputTokens = big.NewInt(10); s.ExactMicroUSD = big.NewInt(420_000) }),
			with(func(s *Sums) {
				s.InputTokens = big.NewInt(900)
				s.CacheTokens = big.NewInt(300)
				s.UnpricedTokens = big.NewInt(1_200)
			}),
		)
		want := Totals{InputTokens: 910, CacheTokens: 300, ExactCostUSD: 0.42, UnpricedTokens: 1_200}
		if got := ToTotals(sum); got != want {
			t.Fatalf("%+v", got)
		}
	})
}

func TestSafeSums(t *testing.T) {
	t.Run("keep sums exact as big integers and cap only what a client can't hold, saying so", safeSumsCase1)
	t.Run("read database sums from text, never through a float", safeSumsCase2)
}

func safeSumsCase1(t *testing.T) {
	maxSafe := big.NewInt(MaxSafe)
	if got := ToTotals(with(func(s *Sums) { s.InputTokens = maxSafe })); got.InputTokens != MaxSafe || got.Capped {
		t.Fatalf("%+v", got)
	}
	// Past 2^53 − 1, and past int64 (2^63 − 1): shown at the cap, marked capped.
	past := new(big.Int).Add(maxSafe, big.NewInt(1))
	huge := new(big.Int).Mul(new(big.Int).Lsh(big.NewInt(1), 63), big.NewInt(3))
	for _, v := range []*big.Int{past, huge} {
		if got := ToTotals(with(func(s *Sums) { s.InputTokens = v })); got.InputTokens != MaxSafe || !got.Capped {
			t.Fatalf("%s: %+v", v, got)
		}
	}
	dollars := ToTotals(with(func(s *Sums) { s.ExactMicroUSD = new(big.Int).Lsh(big.NewInt(1), 64) }))
	if dollars.ExactCostUSD != MaxSafe/1_000_000.0 || !dollars.Capped {
		t.Fatalf("%+v", dollars)
	}
}

func safeSumsCase2(t *testing.T) {
	n, err := ParseSum("9007199254740993")
	if err != nil || n.String() != "9007199254740993" {
		t.Fatalf("%v %v", n, err)
	}
	if zero, err := ParseSum(""); err != nil || zero.Sign() != 0 {
		t.Fatalf("%v %v", zero, err)
	}
	if _, err := ParseSum("1.5"); err == nil {
		t.Fatal("1.5 read as a sum")
	}
}

func TestBillingOf(t *testing.T) {
	t.Run("follows the account kind, or a signed-in CLI's latest usage", func(t *testing.T) {
		yes, no := true, false
		cases := []struct {
			kind   string
			latest *bool
			want   Billing
		}{
			{"apiKey", &no, BillingAPI}, {"subscription", &yes, BillingSubscription},
			{"localCli", &yes, BillingAPI}, {"localCli", &no, BillingSubscription}, {"localCli", nil, BillingUnknown},
		}
		for _, c := range cases {
			if got := BillingOf(c.kind, c.latest); got != c.want {
				t.Fatalf("%s: %s, want %s", c.kind, got, c.want)
			}
		}
	})
}

var (
	fiveHours = Limit{Window: "5h", Limit: 1_000_000, Unit: "tokens", Confidence: 0.6}
	weekly    = Limit{Window: "7d", Limit: 50, Unit: "usd", Confidence: 0.3}
)

func used(window string) WindowUse {
	if window == "5h" {
		return WindowUse{big.NewInt(420_000), new(big.Int)}
	}
	return WindowUse{new(big.Int), big.NewInt(36_000_000)}
}

func near(a, b float64) bool { return math.Abs(a-b) < 1e-10 }

func TestRemainingOfASubscriptionsRemainingIsAnEstimate(t *testing.T) {
	t.Run("is the tightest learned limit, with how sure it is", remainingOfASubscriptionsRemainingIsAnEstimateCase1)
	t.Run("is null before any limit is learned, for API accounts, and for request limits", remainingOfASubscriptionsRemainingIsAnEstimateCase2)
	t.Run("never goes below nothing left", remainingOfASubscriptionsRemainingIsAnEstimateCase3)
	t.Run("reads limit windows", remainingOfASubscriptionsRemainingIsAnEstimateCase4)
}

func remainingOfASubscriptionsRemainingIsAnEstimateCase1(t *testing.T) {
	if r := RemainingOf(BillingSubscription, []Limit{fiveHours, weekly}, used); r == nil || r.Limit != weekly || !near(r.FractionLeft, 0.28) {
		t.Fatalf("%+v", r)
	}
	if r := RemainingOf(BillingSubscription, []Limit{fiveHours}, used); r == nil || r.Limit != fiveHours || !near(r.FractionLeft, 0.58) {
		t.Fatalf("%+v", r)
	}
}

func remainingOfASubscriptionsRemainingIsAnEstimateCase2(t *testing.T) {
	requests := Limit{Window: "5h", Limit: 100, Unit: "requests", Confidence: 1}
	for _, r := range []*Remaining{
		RemainingOf(BillingSubscription, nil, used), RemainingOf(BillingAPI, []Limit{fiveHours}, used),
		RemainingOf(BillingUnknown, []Limit{fiveHours}, used), RemainingOf(BillingSubscription, []Limit{requests}, used),
	} {
		if r != nil {
			t.Fatalf("%+v", r)
		}
	}
}

func remainingOfASubscriptionsRemainingIsAnEstimateCase3(t *testing.T) {
	over := func(string) WindowUse { return WindowUse{new(big.Int).Lsh(big.NewInt(1), 70), new(big.Int)} }
	if r := RemainingOf(BillingSubscription, []Limit{fiveHours}, over); r == nil || r.FractionLeft != 0 {
		t.Fatalf("%+v", r)
	}
}

func remainingOfASubscriptionsRemainingIsAnEstimateCase4(t *testing.T) {
	for window, want := range map[string]time.Duration{"30m": 30 * time.Minute, "5h": 5 * time.Hour, "7d": 7 * 24 * time.Hour} {
		if got, err := WindowDuration(window); err != nil || got != want {
			t.Fatalf("%s: %v %v", window, got, err)
		}
	}
}

func TestWindowDurationRejectsInvalidUnitsAndOverflow(t *testing.T) {
	for _, window := range []string{"", "5", "5w", "+5h", "05h", "0h", "106752d", "9223372036854775808m"} {
		t.Run(window, func(t *testing.T) {
			if got, err := WindowDuration(window); err == nil || got != 0 {
				t.Fatalf("WindowDuration(%q) = %v, %v; want a rejected duration", window, got, err)
			}
		})
	}
	if got, err := WindowDuration("106751d"); err != nil || got != 106751*24*time.Hour {
		t.Fatalf("largest complete day count = %v, %v", got, err)
	}
}
