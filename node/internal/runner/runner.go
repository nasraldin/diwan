package runner

import (
	"os"
	"regexp"
	"runtime"
	"strings"
	"unicode/utf8"

	"node/internal/runner/home"
	"node/internal/runner/keystore"
)

// Names the system sees: the keychain entries. They are values kept in this one place until
// config/brand.json supplies them (ADR-0022).
const (
	// IdentityService holds the runner's own private key.
	IdentityService = "com.nasraldin.mocastudio.runner"
	// ProviderKeysService holds provider keys that runs need.
	ProviderKeysService = "com.nasraldin.mocastudio.secrets"
)

// machineNameMax is the longest name a runner may have.
const machineNameMax = 64

// KeyStores are the key stores for the identity and for run secrets.
type KeyStores struct {
	Identity keystore.Store
	Secrets  keystore.Store
}

// KeyStoresFor opens the stores of kind for the home folder: the OS keychain, or private files
// inside the home folder's internal folder when chosen.
func KeyStoresFor(kind keystore.Kind, folder *home.Folder) (KeyStores, error) {
	identity, err := keystore.Open(kind, IdentityService, folder.KeyFolder(), runtime.GOOS)
	if err != nil {
		return KeyStores{}, err
	}
	secrets, err := keystore.Open(kind, ProviderKeysService, folder.KeyFolder(), runtime.GOOS)
	if err != nil {
		return KeyStores{}, err
	}
	return KeyStores{Identity: identity, Secrets: secrets}, nil
}

// CurrentOS is this machine's OS as the server names it.
func CurrentOS() string { return osName(runtime.GOOS) }

func osName(goos string) string {
	switch goos {
	case "darwin":
		return "macos"
	case "windows":
		return "windows"
	}
	return "linux"
}

var localSuffix = regexp.MustCompile(`\.local$`)

// DefaultMachineName is the machine's name: the host name without `.local`.
func DefaultMachineName() string {
	host, err := os.Hostname()
	if err != nil {
		return "Machine"
	}
	return nameFromHost(host)
}

func nameFromHost(host string) string {
	name := localSuffix.ReplaceAllString(host, "")
	if utf8.RuneCountInString(name) > machineNameMax {
		name = string([]rune(name)[:machineNameMax])
	}
	if strings.TrimSpace(name) == "" {
		return "Machine"
	}
	return name
}
