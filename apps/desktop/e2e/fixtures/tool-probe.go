// Stand-in for the signed-in command line tools discovered by the desktop e2e runner.
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	// Windows passes the spelling from PATHEXT, commonly ".EXE".
	name := strings.TrimSuffix(strings.ToLower(filepath.Base(os.Args[0])), ".exe")
	version := len(os.Args) == 2 && os.Args[1] == "--version"
	switch {
	case name == "claude" && version:
		fmt.Println("2.1.0 (Claude Code)")
	case name == "claude":
		fmt.Println(`{"loggedIn":true}`)
	case name == "codex" && version:
		fmt.Println("codex-cli 0.48.0")
	case name == "codex":
		fmt.Println("Logged in using ChatGPT")
	default:
		os.Exit(1)
	}
}
