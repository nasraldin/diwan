// Package usage is the Usage view (S08; apps/server/src/usage, DIW-966): tokens and cost in the
// owner's day, by provider account, with the runs that cost the most. Every figure comes from
// usage_records, so the totals, accounts and runs add up.
package usage

import "time"

// localDate is the calendar date at t in loc as a comparable number (yyyymmdd).
func localDate(t time.Time, loc *time.Location) int {
	y, m, d := t.In(loc).Date()
	return y*10_000 + int(m)*100 + d
}

// startOf is the first instant whose local date is the date utcMidnight stands for (UTC midnight
// of that date). Local midnight is within 15 hours of UTC midnight (offsets run from −12 to +14),
// and a time zone changes only on whole seconds, so a bisection over seconds finds it, also when
// midnight is skipped (the day then starts at the first instant that exists).
func startOf(utcMidnight time.Time, loc *time.Location) time.Time {
	y, m, d := utcMidnight.Date()
	target := y*10_000 + int(m)*100 + d
	before := utcMidnight.Add(-15 * time.Hour) // still the day before, everywhere
	after := utcMidnight.Add(13 * time.Hour)   // already this day, everywhere
	for after.Sub(before) > time.Second {
		middle := before.Add((after.Sub(before) / 2).Truncate(time.Second))
		if localDate(middle, loc) >= target {
			after = middle
		} else {
			before = middle
		}
	}
	return after
}

// DayBounds is the owner's day that contains now, [from, to): to is where the next day starts.
func DayBounds(now time.Time, loc *time.Location) (from, to time.Time) {
	y, m, d := now.In(loc).Date()
	return startOf(time.Date(y, m, d, 0, 0, 0, 0, time.UTC), loc), startOf(time.Date(y, m, d+1, 0, 0, 0, 0, time.UTC), loc)
}
