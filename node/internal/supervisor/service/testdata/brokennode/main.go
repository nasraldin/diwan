// Command brokennode is a build of the node that does not start, for the upgrade test of the
// e2e driver (../../e2e): it answers `version` as the node does, and `serve` fails at once, so
// an upgrade to it must return to the previous program. Not part of the product (testdata).
package main

import (
	"fmt"
	"os"
)

var version = "broken"

func main() {
	if len(os.Args) == 2 && os.Args[1] == "version" {
		fmt.Println(version)
		return
	}
	fmt.Fprintln(os.Stderr, "this build does not start (the e2e upgrade test)")
	os.Exit(1)
}
