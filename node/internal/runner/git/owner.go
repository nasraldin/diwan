package git

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"node/internal/runner/program"
)

// OwnerDefaults is the owner's identity and global ignore file, read as values (nothing is run).
type OwnerDefaults struct {
	// Name and Email are empty when the owner has not set them.
	Name, Email  string
	ExcludesFile string
}

// ReadOwnerDefaults reads `user.name`, `user.email` and `core.excludesFile` from the owner's
// global settings. Only `git config --get` runs here, which never starts another program;
// outside any repository.
func ReadOwnerDefaults(ctx context.Context, gitHome string) OwnerDefaults {
	home, _ := os.UserHomeDir()
	env := []string{
		"PATH=" + os.Getenv("PATH"),
		"HOME=" + home,
		"LANG=C",
		"LC_ALL=C",
		"GIT_CONFIG_NOSYSTEM=1",
		"GIT_CEILING_DIRECTORIES=" + filepath.Dir(gitHome),
		"GIT_TERMINAL_PROMPT=0",
	}
	if root := os.Getenv("SystemRoot"); runtime.GOOS == "windows" && root != "" {
		env = append(env, "SystemRoot="+root)
	}
	for _, name := range []string{"XDG_CONFIG_HOME", "GIT_CONFIG_GLOBAL"} {
		if value, ok := os.LookupEnv(name); ok {
			env = append(env, name+"="+value)
		}
	}
	get := func(args ...string) string {
		result := program.Run(ctx, "git", append([]string{"config", "--global", "--includes"}, args...), program.Options{Dir: gitHome, Env: env})
		if result.Code != 0 {
			return ""
		}
		return strings.TrimSpace(result.Stdout)
	}
	defaults := OwnerDefaults{Name: get("--get", "user.name"), Email: get("--get", "user.email"), ExcludesFile: get("--path", "--get", "core.excludesFile")}
	if defaults.ExcludesFile == "" {
		xdg := os.Getenv("XDG_CONFIG_HOME")
		if xdg == "" {
			xdg = filepath.Join(home, ".config")
		}
		defaults.ExcludesFile = filepath.Join(xdg, "git", "ignore")
	}
	return defaults
}
