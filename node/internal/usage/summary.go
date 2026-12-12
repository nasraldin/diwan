package usage

import (
	"fmt"
	"math"
	"math/big"
	"strconv"
	"strings"
	"time"
)

// Sums are usage sums as exact big integers: whole tokens and micro-dollars. PostgreSQL adds them
// as numeric (no int64 overflow, whatever the agents reported), and they stay exact until
// Totals, the one place they become JSON numbers.
type Sums struct {
	InputTokens, OutputTokens, CacheTokens *big.Int
	// ExactMicroUSD is priced by an API key; EstimatedMicroUSD is a subscription's
	// cost-equivalent; UnpricedTokens are input, output and cache tokens with no known price.
	ExactMicroUSD, EstimatedMicroUSD, UnpricedTokens *big.Int
}

// NoUsage is all zeros.
func NoUsage() Sums {
	return Sums{new(big.Int), new(big.Int), new(big.Int), new(big.Int), new(big.Int), new(big.Int)}
}

// ParseSum reads a database sum (numeric as text, empty for none) as an exact integer.
func ParseSum(text string) (*big.Int, error) {
	if text == "" {
		return new(big.Int), nil
	}
	if strings.TrimLeft(text, "0123456789") != "" {
		return nil, fmt.Errorf("usage sum is not a whole number: %s", text)
	}
	n, ok := new(big.Int).SetString(text, 10)
	if !ok {
		return nil, fmt.Errorf("usage sum is not a whole number: %s", text)
	}
	return n, nil
}

// Add is a + b.
func Add(a, b Sums) Sums {
	add := func(x, y *big.Int) *big.Int { return new(big.Int).Add(x, y) }
	return Sums{
		add(a.InputTokens, b.InputTokens), add(a.OutputTokens, b.OutputTokens), add(a.CacheTokens, b.CacheTokens),
		add(a.ExactMicroUSD, b.ExactMicroUSD), add(a.EstimatedMicroUSD, b.EstimatedMicroUSD), add(a.UnpricedTokens, b.UnpricedTokens),
	}
}

// MaxSafe is 2^53 − 1, the largest whole number a JSON client holds exactly.
const MaxSafe = 1<<53 - 1

// Totals are sums as the API sends them.
type Totals struct {
	InputTokens, OutputTokens, CacheTokens float64
	ExactCostUSD, EstimatedCostUSD         float64
	UnpricedTokens                         float64
	// Capped: a sum passed MaxSafe and is sent at that cap, a lower bound that says so, never a
	// silently rounded figure.
	Capped bool
}

// ToTotals turns sums into what the API sends. Dollars come from micro-dollars only here, so
// cents add up.
func ToTotals(s Sums) Totals {
	limit := big.NewInt(MaxSafe)
	capped := false
	safe := func(v *big.Int) float64 {
		if v.Cmp(limit) <= 0 {
			return float64(v.Int64())
		}
		capped = true
		return MaxSafe
	}
	t := Totals{
		InputTokens: safe(s.InputTokens), OutputTokens: safe(s.OutputTokens), CacheTokens: safe(s.CacheTokens),
		ExactCostUSD: dollars(safe(s.ExactMicroUSD)), EstimatedCostUSD: dollars(safe(s.EstimatedMicroUSD)),
		UnpricedTokens: safe(s.UnpricedTokens),
	}
	t.Capped = capped
	return t
}

// dollars is micro-dollars in dollars: one division, correctly rounded as JavaScript's is, so the
// micro-dollar sums give the same figures (300000 is 0.3, not 0.30000000000000004).
func dollars(micro float64) float64 { return micro / 1_000_000 }

// Billing is how an account is paid for: api, subscription or unknown.
type Billing string

// The billings.
const (
	BillingAPI          Billing = "api"
	BillingSubscription Billing = "subscription"
	BillingUnknown      Billing = "unknown"
)

// BillingOf is docs/06 §7: the kind says so for API keys and subscriptions; a signed-in CLI
// (localCli) can be either, so its latest usage says (exact is an API key, an estimate a
// subscription); with no usage yet it is unknown.
func BillingOf(kind string, latestExact *bool) Billing {
	switch kind {
	case "apiKey":
		return BillingAPI
	case "subscription":
		return BillingSubscription
	}
	if latestExact == nil {
		return BillingUnknown
	}
	if *latestExact {
		return BillingAPI
	}
	return BillingSubscription
}

// Limit is a learned limit of a subscription (packages/contracts LimitEstimate).
type Limit struct {
	Window     string  `json:"window"`
	Limit      float64 `json:"limit"`
	Unit       string  `json:"unit"`
	Confidence float64 `json:"confidence"`
}

// WindowUse is what an account used in a recent window.
type WindowUse struct{ Tokens, MicroUSD *big.Int }

// WindowDuration is a learned limit's window (5h, 7d, 30m) as a duration.
func WindowDuration(window string) (time.Duration, error) {
	if len(window) < 2 || window[0] < '1' || window[0] > '9' {
		return 0, fmt.Errorf("usage: invalid window %q", window)
	}
	var unit time.Duration
	switch window[len(window)-1] {
	case 'm':
		unit = time.Minute
	case 'h':
		unit = time.Hour
	case 'd':
		unit = 24 * time.Hour
	default:
		return 0, fmt.Errorf("usage: invalid window unit in %q", window)
	}
	amount, err := strconv.ParseInt(window[:len(window)-1], 10, 64)
	if err != nil || amount > math.MaxInt64/int64(unit) {
		return 0, fmt.Errorf("usage: window %q does not fit a duration", window)
	}
	return time.Duration(amount) * unit, nil
}

// Remaining is what is left of a subscription's learned limit.
type Remaining struct {
	Limit
	FractionLeft float64
}

// RemainingOf is the tightest learned limit of a subscription (least left). Only subscriptions
// have one; limits counted in requests are skipped (usage counts tokens and dollars). Nil when no
// limit is learned yet, so nothing is shown as known that isn't.
func RemainingOf(billing Billing, limits []Limit, used func(window string) WindowUse) *Remaining {
	if billing != BillingSubscription {
		return nil
	}
	var tightest *Remaining
	for _, l := range limits {
		if l.Unit == "requests" || l.Limit <= 0 {
			continue
		}
		use := used(l.Window)
		// A ratio needs no exactness past 2^53: a huge sum as a float is still "more than the limit".
		var consumed float64
		if l.Unit == "tokens" {
			consumed, _ = new(big.Float).SetInt(use.Tokens).Float64()
		} else {
			micro, _ := new(big.Float).SetInt(use.MicroUSD).Float64()
			consumed = micro / 1_000_000
		}
		left := math.Min(1, math.Max(0, 1-consumed/l.Limit))
		if tightest == nil || left < tightest.FractionLeft {
			tightest = &Remaining{Limit: l, FractionLeft: left}
		}
	}
	return tightest
}
