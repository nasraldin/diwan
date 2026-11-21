// Package fixture is a fixture for scripts/go/check.test.mjs: it builds and lints cleanly,
// and its one test fails on purpose, so `pnpm check:go` must fail at the tests.
package fixture

// Answer returns the number the failing test expects to be different.
func Answer() int {
	return 41
}
