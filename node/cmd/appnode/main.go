// Command appnode is the node: one program with the server, runner and command-line roles
// (ADR-0023). No role is built yet; DIW-952 only proves the program builds, lints, tests and
// is scanned on every supported system. The name people type comes from the brand
// configuration when the node is packaged (ADR-0022), so this folder keeps a neutral name.
package main

import (
	"fmt"
	"io"
	"os"
)

// version is set at build time with -ldflags "-X main.version=…"; "dev" otherwise.
var version = "dev"

const usage = `Usage: appnode version

No role is available yet. The server, runner and command-line roles arrive with the
tasks of the Go node migration plan.
`

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

// run executes one invocation and returns the process exit code: 0 on success, 2 for a
// command it does not know.
func run(args []string, stdout, stderr io.Writer) int {
	if len(args) == 1 && args[0] == "version" {
		// A failed write to standard output has nowhere better to be reported.
		_, _ = fmt.Fprintln(stdout, version)
		return 0
	}
	_, _ = io.WriteString(stderr, usage)
	return 2
}
