package connection

import (
	"node/internal/runner/channel"
	"testing"
)

func TestRunEnvironmentAndTaskKeys(t *testing.T) {
	for _, name := range []string{"PATH", "HOME", "NODE_OPTIONS", "LC_ALL", "LC_", "XDG_CONFIG_HOME", "LD_PRELOAD", "LD_LIBRARY_PATH_64", "DYLD_INSERT_LIBRARIES", "GIT_DIR", "GIT_CONFIG_KEY_0", "GIT_CONFIG_VALUE_0"} {
		if validateSecrets([]channel.RunSecret{{Env: name, Ref: "device/key"}}) == nil {
			t.Errorf("allowed reserved variable %s", name)
		}
	}
	for _, name := range []string{"GITHUB_TOKEN", "OPENAI_API_KEY", "MY_GIT_TOKEN", "LDAP_PASSWORD"} {
		if err := validateSecrets([]channel.RunSecret{{Env: name, Ref: "device/key"}}); err != nil {
			t.Error(err)
		}
	}
	for key, valid := range map[string]bool{"AJR-147": true, "RUN-12": true, "AJ2-1": true, "ajr-1": false, "ABCDEF-1": false} {
		if taskKeyPattern.MatchString(key) != valid {
			t.Error(key)
		}
	}
}
