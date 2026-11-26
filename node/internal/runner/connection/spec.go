package connection

import (
	"errors"
	"fmt"
	"regexp"
	"strings"

	"node/internal/runner/channel"
	"node/internal/runner/home"
)

var (
	slugPattern    = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)
	taskKeyPattern = regexp.MustCompile(`^[A-Z][A-Z0-9]{1,4}-[1-9]\d*$`)
	envPattern     = regexp.MustCompile(`^[A-Z_][A-Z0-9_]*$`)
	refPattern     = regexp.MustCompile(`^[A-Za-z0-9._:/@-]{1,200}$`)
	folderPattern  = regexp.MustCompile(`^(/|[A-Za-z]:[\\/])`)
)

// reservedEnv are the names a run's secrets may not set: the agent's base environment and the
// variables that change how code loads.
var (
	reservedEnv = map[string]bool{
		"PATH": true, "HOME": true, "USER": true, "LOGNAME": true, "SHELL": true, "LANG": true,
		"TERM": true, "TMPDIR": true, "TZ": true, "NODE_OPTIONS": true, "NODE_PATH": true,
	}
	reservedEnvPrefixes = []string{"LC_", "XDG_", "LD_", "DYLD_", "GIT_"}
)

const (
	secretsMax    = 32
	baseBranchMax = 255
	folderMax     = 1024
)

func isReservedEnv(name string) bool {
	if reservedEnv[name] {
		return true
	}
	for _, prefix := range reservedEnvPrefixes {
		if strings.HasPrefix(name, prefix) {
			return true
		}
	}
	return false
}

// validateSpec checks a run spec as RunSpec.parse does in packages/contracts: what the server
// sends is input, and a run is not started from a spec that does not fit.
func validateSpec(spec *channel.RunSpec) error {
	for name, ok := range map[string]bool{
		"runId":             home.IsUUID(spec.RunID),
		"providerAccountId": home.IsUUID(spec.ProviderAccountID),
		"adapter":           spec.Adapter != "",
		"workspace":         slugPattern.MatchString(spec.Workspace),
		"project":           slugPattern.MatchString(spec.Project),
		"taskKey":           taskKeyPattern.MatchString(spec.TaskKey),
		"slug":              slugPattern.MatchString(spec.Slug),
		"baseBranch":        spec.BaseBranch != "" && len(spec.BaseBranch) <= baseBranchMax,
		"prompt":            spec.Prompt != "",
	} {
		if !ok {
			return fmt.Errorf("spec: %s is not valid", name)
		}
	}
	if err := validateSecrets(spec.Secrets); err != nil {
		return err
	}
	if spec.Folder != nil {
		folder := *spec.Folder
		if len(folder) > folderMax || !folderPattern.MatchString(folder) || strings.ContainsRune(folder, 0) {
			return errors.New("spec: folder is not an absolute path")
		}
	}
	return nil
}

func validateSecrets(secrets []channel.RunSecret) error {
	if len(secrets) > secretsMax {
		return fmt.Errorf("spec: more than %d secrets", secretsMax)
	}
	for _, secret := range secrets {
		if !envPattern.MatchString(secret.Env) || isReservedEnv(secret.Env) {
			return fmt.Errorf("spec: %q is not a variable a secret may set", secret.Env)
		}
		if !refPattern.MatchString(secret.Ref) {
			return errors.New("spec: a secret reference is not valid")
		}
	}
	return nil
}
