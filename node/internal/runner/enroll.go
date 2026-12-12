package runner

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"buf.build/go/protovalidate"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/runner/home"
	"node/internal/runner/identity"
	"node/internal/runner/keystore"
	"node/internal/runner/transport"
	"node/internal/schema"
)

var enrollmentTokenPattern = regexp.MustCompile(`^dwe_[A-Za-z0-9_-]{43}$`)

const (
	enrolTimeout    = 30 * time.Second
	enrolAnswerMax  = 1 << 20
	publicKeyMaxLen = 128
)

// EnrollmentError is why the server or the checks before it refused to enrol this machine.
type EnrollmentError struct {
	// Status is the server's HTTP status, or 0 when nothing was sent.
	Status  int
	Message string
}

func (e *EnrollmentError) Error() string { return e.Message }

// EnrollOptions say how to enrol this machine.
type EnrollOptions struct {
	// ServerURL is the server, e.g. `http://server.tailnet:4310`.
	ServerURL string
	// Token is the one-time enrolment token (`dwe_…`).
	Token string
	// Home is the home folder; `~/Diwan` when empty.
	Home string
	// Name is the machine's name; the host name when empty.
	Name string
	// KeyStore is where the private key goes: the OS keychain when empty.
	KeyStore keystore.Kind
	// KeyStores replaces the stores KeyStore names (tests use their own).
	KeyStores *KeyStores
	// Tailnet asks the local tailscaled about the tailnet; the real `tailscale status` when nil.
	Tailnet func(context.Context) *transport.TailnetStatus
	// Client sends the request; a client with a timeout that follows no redirect when nil.
	Client *http.Client
}

// Enrolled is the outcome of Enroll.
type Enrolled struct {
	Runner *domainv1.Runner
	Home   *home.Folder
}

var runnerValidator = sync.OnceValues(func() (protovalidate.Validator, error) { return protovalidate.New() })

// Enroll registers this machine: it creates the home folder, makes an Ed25519 key pair, keeps
// the private key in the key store, registers the public key with the token, and writes
// `machine.json`.
func Enroll(ctx context.Context, opts EnrollOptions) (*Enrolled, error) {
	tailnet := opts.Tailnet
	if tailnet == nil {
		tailnet = transport.Status
	}
	// Checked before anything is created on disk or sent anywhere.
	resolved, err := transport.Resolve(ctx, opts.ServerURL, tailnet)
	if err != nil {
		return nil, err
	}
	if !enrollmentTokenPattern.MatchString(opts.Token) {
		return nil, &EnrollmentError{Message: "That is not an enrolment token: copy the whole one-time code, starting dwe_"}
	}
	name, err := machineName(opts.Name)
	if err != nil {
		return nil, err
	}
	folder, err := home.Open(orDefaultHome(opts.Home))
	if err != nil {
		return nil, err
	}
	if existing, err := folder.ReadMachine(); err != nil {
		return nil, err
	} else if existing != nil {
		return nil, &EnrollmentError{Message: fmt.Sprintf("%s already belongs to runner %s; revoke it first or use another folder", folder.Root, existing.RunnerID)}
	}
	stores, err := enrolStores(opts, folder)
	if err != nil {
		return nil, err
	}
	keys, err := identity.NewKeyPair()
	if err != nil {
		return nil, err
	}
	if len(keys.PublicKey) > publicKeyMaxLen {
		return nil, errors.New("the public key is longer than the server accepts")
	}
	// Keep the private key before spending the one-use token on a server registration.
	if err := identity.Store(ctx, stores.Identity, keys.KeyID, keys.Private); err != nil {
		return nil, err
	}
	runner, err := register(ctx, opts, resolved.URL, name, keys.PublicKey)
	if err != nil {
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		return nil, errors.Join(err, stores.Identity.Delete(cleanup, keys.KeyID))
	}
	machine := home.Machine{
		Version:  1,
		RunnerID: runner.Id,
		Name:     name,
		// As given: every start verifies it again and connects to what it resolves to then.
		ServerURL:  strings.TrimRight(opts.ServerURL, "/"),
		KeyStore:   stores.Identity.Kind(),
		KeyID:      keys.KeyID,
		EnrolledAt: time.Now().UTC().Format(time.RFC3339),
	}
	if err := folder.WriteMachine(machine); err != nil {
		return nil, err
	}
	return &Enrolled{Runner: runner, Home: folder}, nil
}

func orDefaultHome(path string) string {
	if path == "" {
		return channel.DefaultHomeFolder
	}
	return path
}

func machineName(given string) (string, error) {
	name := strings.TrimSpace(given)
	if name == "" {
		name = strings.TrimSpace(DefaultMachineName())
	}
	if name == "" || utf8.RuneCountInString(name) > channel.RunnerNameMax {
		return "", &EnrollmentError{Message: fmt.Sprintf("The machine's name must be 1 to %d characters", channel.RunnerNameMax)}
	}
	return name, nil
}

func enrolStores(opts EnrollOptions, folder *home.Folder) (KeyStores, error) {
	if opts.KeyStores != nil {
		return *opts.KeyStores, nil
	}
	kind := opts.KeyStore
	if kind == "" {
		kind = keystore.Keychain
	}
	return KeyStoresFor(kind, folder)
}

// register sends the public key with the token and returns the runner the server made.
func register(ctx context.Context, opts EnrollOptions, serverURL, name, publicKey string) (*domainv1.Runner, error) {
	body, err := json.Marshal(map[string]string{
		"token": opts.Token, "name": name, "os": CurrentOS(), "publicKey": publicKey,
	})
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, enrolTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, serverURL+"/v1/runners", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	response, err := enrolClient(opts.Client).Do(req)
	if err != nil {
		return nil, err
	}
	defer func() { _ = response.Body.Close() }()
	answer, err := io.ReadAll(io.LimitReader(response.Body, enrolAnswerMax))
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusCreated {
		return nil, &EnrollmentError{
			Status:  response.StatusCode,
			Message: fmt.Sprintf("The server refused to enrol this machine (%s)", problemCode(answer)),
		}
	}
	runner := &domainv1.Runner{}
	if err := schema.UnmarshalJSON(answer, runner); err != nil {
		return nil, fmt.Errorf("the server's answer is not a runner: %w", err)
	}
	validator, err := runnerValidator()
	if err != nil {
		return nil, err
	}
	if err := validator.Validate(runner); err != nil {
		return nil, fmt.Errorf("the server's answer is not a runner: %w", err)
	}
	return runner, nil
}

// enrolClient is client, or one that never follows a redirect: the one-time token must not be
// sent anywhere the checked URL did not name.
func enrolClient(client *http.Client) *http.Client {
	if client != nil {
		return client
	}
	return &http.Client{
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
}

// problemCode is the `code` of the server's error answer, or "unknown".
func problemCode(answer []byte) string {
	var problem struct {
		Code string `json:"code"`
	}
	if json.Unmarshal(answer, &problem) != nil || problem.Code == "" {
		return "unknown"
	}
	return problem.Code
}
