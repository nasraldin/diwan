// Package main is a fixture for scripts/go/check.test.mjs: it builds, and its one deliberate
// lint error (an unchecked error) must fail `pnpm check:go`.
package main

import "os"

func main() {
	os.Remove("fixture.tmp")
}
