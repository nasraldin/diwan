package keystore

import (
	"context"
	"strings"

	"node/internal/runner/program"
)

const secretTool = "secret-tool"

const secretToolMissing = "secret-tool is not installed (package libsecret-tools)"

// SecretService is the Secret Service (GNOME Keyring, KWallet) through `secret-tool`, which reads
// values on standard input.
type SecretService struct {
	service string
	// Label names the item in the keyring.
	Label string
}

// NewSecretService returns the store for service.
func NewSecretService(service string) *SecretService {
	return &SecretService{service: service, Label: "runner"}
}

// Kind implements Store.
func (*SecretService) Kind() Kind { return Keychain }

// Get implements Store.
func (s *SecretService) Get(ctx context.Context, account string) (string, bool, error) {
	if err := checkAccount(account); err != nil {
		return "", false, err
	}
	result := program.Run(ctx, secretTool, []string{"lookup", "service", s.service, "account", account}, program.Options{})
	if noSecretItem(result) {
		return "", false, nil
	}
	if err := secretToolError("lookup", result); err != nil {
		return "", false, err
	}
	value, err := decode(result.Stdout)
	return value, err == nil, err
}

// Set implements Store.
func (s *SecretService) Set(ctx context.Context, account, value string) error {
	if err := checkAccount(account); err != nil {
		return err
	}
	args := []string{"store", "--label=" + s.Label, "service", s.service, "account", account}
	result := program.Run(ctx, secretTool, args, program.Options{Input: encode(value)})
	return secretToolError("write", result)
}

// Delete implements Store.
func (s *SecretService) Delete(ctx context.Context, account string) error {
	if err := checkAccount(account); err != nil {
		return err
	}
	result := program.Run(ctx, secretTool, []string{"clear", "service", s.service, "account", account}, program.Options{})
	if noSecretItem(result) {
		return nil
	}
	return secretToolError("clear", result)
}

// secret-tool lookup and clear return one without output when no item matches.
func noSecretItem(result program.Result) bool {
	return !result.TimedOut && result.Code == 1 && result.Stdout == "" && result.Stderr == ""
}

func secretToolError(operation string, result program.Result) error {
	switch {
	case result.Missing:
		return fail("%s", secretToolMissing)
	case result.TimedOut:
		return fail("Keyring %s timed out", operation)
	case result.Code == 0:
		return nil
	}
	if detail := strings.TrimSpace(result.Stderr); detail != "" {
		return fail("Keyring %s failed: %s", operation, detail)
	}
	return fail("Keyring %s failed (exit %d)", operation, result.Code)
}
