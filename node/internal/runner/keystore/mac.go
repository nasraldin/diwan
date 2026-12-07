package keystore

import (
	"context"
	"strings"

	"node/internal/runner/program"
)

const missingSecurityTool = "The macOS security tool is missing"

// macNotFound is `security`'s exit code for an item that does not exist.
const macNotFound = 44

// MacKeychain is the macOS Keychain through `security`. Writing goes through `security -i` on
// standard input, so the secret never appears in a process's arguments (visible to `ps`).
type MacKeychain struct {
	service string
	// keychain is a keychain file instead of the user's default one (tests use a throwaway).
	keychain string
	// Label names the item in Keychain Access.
	Label string
}

// NewMacKeychain returns the store for service; keychain may be empty for the default one.
func NewMacKeychain(service, keychain string) *MacKeychain {
	return &MacKeychain{service: service, keychain: keychain, Label: "runner"}
}

// Kind implements Store.
func (*MacKeychain) Kind() Kind { return Keychain }

func (m *MacKeychain) target() []string {
	if m.keychain == "" {
		return nil
	}
	return []string{m.keychain}
}

// Get implements Store.
func (m *MacKeychain) Get(ctx context.Context, account string) (string, bool, error) {
	if err := checkAccount(account); err != nil {
		return "", false, err
	}
	args := append([]string{"find-generic-password", "-a", account, "-s", m.service, "-w"}, m.target()...)
	result := program.Run(ctx, "security", args, program.Options{})
	switch {
	case result.Missing:
		return "", false, fail(missingSecurityTool)
	case result.Code == macNotFound:
		return "", false, nil
	case result.Code != 0:
		return "", false, fail("Keychain read failed: %s", strings.TrimSpace(result.Stderr))
	}
	value, err := decode(result.Stdout)
	return value, err == nil, err
}

// quoted is s inside double quotes for `security -i`; its own quotes and line breaks cannot be
// written there, and no account, service or path needs them.
func quoted(s string) string {
	return `"` + strings.NewReplacer(`"`, "", "\n", "", "\r", "").Replace(s) + `"`
}

// Set implements Store.
func (m *MacKeychain) Set(ctx context.Context, account, value string) error {
	if err := checkAccount(account); err != nil {
		return err
	}
	command := "add-generic-password -U -a " + quoted(account) + " -s " + quoted(m.service) +
		" -l " + quoted(m.Label) + " -w " + quoted(encode(value))
	for _, t := range m.target() {
		command += " " + quoted(t)
	}
	result := program.Run(ctx, "security", []string{"-i"}, program.Options{Input: command + "\n"})
	if result.Missing {
		return fail(missingSecurityTool)
	}
	// `security -i` reports a failed command on stderr but still exits 0.
	if result.Code != 0 || strings.Contains(strings.ToLower(result.Stderr), "error") ||
		strings.Contains(strings.ToLower(result.Stderr), "fail") {
		return fail("Keychain write failed: %s", strings.TrimSpace(result.Stderr))
	}
	return nil
}

// Delete implements Store.
func (m *MacKeychain) Delete(ctx context.Context, account string) error {
	if err := checkAccount(account); err != nil {
		return err
	}
	args := append([]string{"delete-generic-password", "-a", account, "-s", m.service}, m.target()...)
	result := program.Run(ctx, "security", args, program.Options{})
	if result.Missing {
		return fail(missingSecurityTool)
	}
	if result.Code != 0 && result.Code != macNotFound {
		return fail("Keychain delete failed: %s", strings.TrimSpace(result.Stderr))
	}
	return nil
}
