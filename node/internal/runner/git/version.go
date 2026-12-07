package git

import (
	"context"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"

	"node/internal/runner/program"
	"node/internal/runner/scan"
)

func minGit() string {
	parts := make([]string, len(scan.MinGitVersion))
	for i, n := range scan.MinGitVersion {
		parts[i] = strconv.Itoa(n)
	}
	return strings.Join(parts, ".")
}

// checked is the last Git that passed: which binary (path and file identity) and its version.
var checked struct {
	mu      sync.Mutex
	key     string
	version string
}

var versionLine = regexp.MustCompile(`(?m)^git version (\d+\.\d+(?:\.\d+)?)`)

// RequireVersion is the version of the Git the runner runs (the first `git` on this process's
// PATH, as every HardenedGit call finds it), or a *VersionError if it is older than
// scan.MinGitVersion or missing. It asks once per binary: again only when PATH finds another
// file or the file itself changed (Git updated in place). Only a Git that passed is kept, and
// never for a shim (scan.XcodeStubs, macOS's /usr/bin/git by default): it runs whichever Git the
// developer tools or `xcode-select -s` point at, which changes without the file changing, so it
// is asked on every start.
func RequireVersion(ctx context.Context) (string, error) {
	return requireVersion(ctx, scan.XcodeStubs)
}

func requireVersion(ctx context.Context, shims map[string]bool) (string, error) {
	path := scan.Which("git", os.Environ(), runtime.GOOS)
	if path == "" {
		return "", &VersionError{}
	}
	resolvedPath, err := filepath.EvalSymlinks(path)
	if err != nil {
		resolvedPath = path
	}
	info, err := os.Stat(resolvedPath)
	if err != nil {
		return "", &VersionError{}
	}
	key := strings.Join([]string{path, resolvedPath, strconv.FormatInt(info.Size(), 10), strconv.FormatInt(info.ModTime().UnixNano(), 10)}, "\x00")

	checked.mu.Lock()
	defer checked.mu.Unlock()
	if checked.key == key {
		return checked.version, nil
	}
	found := probeVersion(ctx, path)
	if found == "" || !scan.AtLeast(found, scan.MinGitVersion) {
		// A refusal is not kept, so updating Git is enough.
		checked.key = ""
		return "", &VersionError{Found: found}
	}
	checked.key, checked.version = "", ""
	if !shims[path] {
		checked.key, checked.version = key, found
	}
	return found, nil
}

// probeVersion is `git --version`, outside any repository and never with the runner's own
// environment; empty when it can't be run or read.
func probeVersion(ctx context.Context, path string) string {
	env := []string{
		"PATH=" + os.Getenv("PATH"),
		"LANG=C",
		"LC_ALL=C",
		"GIT_CONFIG_NOSYSTEM=1",
		"GIT_CONFIG_GLOBAL=" + os.DevNull,
	}
	if root := os.Getenv("SystemRoot"); runtime.GOOS == "windows" && root != "" {
		env = append(env, "SystemRoot="+root)
	}
	// On macOS, /usr/bin/git without developer tools opens an install dialog instead of running.
	if runtime.GOOS == "darwin" && scan.XcodeStubs[path] {
		if program.Run(ctx, "xcode-select", []string{"-p"}, program.Options{Env: env}).Code != 0 {
			return ""
		}
	}
	result := program.Run(ctx, path, []string{"--version"}, program.Options{Env: env})
	if result.Code != 0 {
		return ""
	}
	if match := versionLine.FindStringSubmatch(result.Stdout); match != nil {
		return match[1]
	}
	return ""
}
