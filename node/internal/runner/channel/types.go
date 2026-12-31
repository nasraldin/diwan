// Package channel implements the server side of the runner channel (docs/03 §2.4, ADR-0015):
// authenticates runners, keeps their state and tool scan, reports locally gated CLI availability, stores run events exactly once and acks them, and sends runs
// to runners.
package channel

import (
	"crypto/ed25519"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

// Constants matching packages/contracts.
const (
	RunnerEnrollmentMinutes     = 15
	RunnerNameMax               = 64
	RunnerAuthTimeoutSeconds    = 5
	RunnerPendingAuthMax        = 64
	RunnerPendingAuthPerAddress = 8
	RunnerHeartbeatSeconds      = 15
	RunnerOfflineSeconds        = 60
	RunEventBatchMax            = 100
	RunnerFrameMaxBytes         = 1_048_576 // 1 MiB
	RunEventBatchBytes          = 512 * 1024
	DefaultHomeFolder           = "~/Diwan"
)

// WebSocket close codes on the runner channel.
const (
	CloseNormal        = 1000
	CloseShuttingDown  = 1001
	CloseFrameTooLarge = 1009
	CloseProtocolError = 4400
	CloseUnauthorized  = 4401
	CloseReplaced      = 4409
)

// RunnerConnectMessage is the exact text a runner signs to open the channel.
func RunnerConnectMessage(runnerID, nonce string) string {
	return fmt.Sprintf("diwan-runner-connect:v2\n%s\n%s", runnerID, nonce)
}

// Ed25519SPKIBytes is the length of an Ed25519 public key in SPKI DER format: 12-byte header + 32-byte key.
const Ed25519SPKIBytes = 44

// DecodeEd25519PublicKey decodes a base64url-encoded SPKI DER Ed25519 public key.
func DecodeEd25519PublicKey(keyBase64URL string) (ed25519.PublicKey, error) {
	der, err := base64.RawURLEncoding.DecodeString(keyBase64URL)
	if err != nil {
		der, err = base64.URLEncoding.DecodeString(keyBase64URL)
		if err != nil {
			return nil, err
		}
	}
	if len(der) != Ed25519SPKIBytes {
		return nil, errors.New("invalid SPKI DER length for Ed25519 public key")
	}
	pub, err := x509.ParsePKIXPublicKey(der)
	if err != nil {
		return nil, err
	}
	edPub, ok := pub.(ed25519.PublicKey)
	if !ok {
		return nil, errors.New("not an Ed25519 public key")
	}
	return edPub, nil
}

// EncodeEd25519PublicKey encodes an Ed25519 public key as base64url SPKI DER.
func EncodeEd25519PublicKey(pub ed25519.PublicKey) string {
	der, err := x509.MarshalPKIXPublicKey(pub)
	if err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(der)
}

// IsEd25519PublicKey reports whether keyBase64URL is a valid Ed25519 public key in base64url SPKI DER format.
func IsEd25519PublicKey(keyBase64URL string) bool {
	_, err := DecodeEd25519PublicKey(keyBase64URL)
	return err == nil
}

// LocalCliProviders maps agent CLI tool names to their implicit account provider name.
var LocalCliProviders = map[string]string{
	"claude-code": "claude",
	"codex":       "codex",
	"opencode":    "opencode",
	"gemini-cli":  "gemini",
}

// RunnerRecord is a runner as kept by the server: public view plus key and revocation.
type RunnerRecord struct {
	Runner        *domainv1.Runner
	PublicKey     string
	RunnerVersion *string
	RevokedAt     *time.Time
}

// ToRunner returns the public view of a runner (drops key and revocation).
func ToRunner(record *RunnerRecord) *domainv1.Runner {
	if record == nil {
		return nil
	}
	return record.Runner
}

// AccountRecord is one provider account, with its secretRef and tool.
type AccountRecord struct {
	Account   *domainv1.ProviderAccount
	SecretRef string
	Tool      *string
}

// RunnerUpdates specifies fields to update on a runner.
type RunnerUpdates struct {
	CanAuthorize    bool
	Name            *string
	OS              *string
	HomeFolder      *string
	MaxConcurrency  *int
	Tools           []*domainv1.RunnerTool
	Adapters        []*domainv1.RunnerAdapter
	RunnerVersion   *string
	State           *string
	LastHeartbeatAt *time.Time
	RevokedAt       *time.Time
}

// RunSecret is an environment variable the runner fills from its keychain.
type RunSecret struct {
	Env string `json:"env"`
	Ref string `json:"ref"`
}

// RunSpec is what a runner needs to start one run.
type RunSpec struct {
	RunID             string      `json:"runId"`
	Adapter           string      `json:"adapter"`
	ProviderAccountID string      `json:"providerAccountId"`
	Workspace         string      `json:"workspace"`
	Project           string      `json:"project"`
	TaskKey           string      `json:"taskKey"`
	Slug              string      `json:"slug"`
	BaseBranch        string      `json:"baseBranch"`
	Prompt            string      `json:"prompt"`
	Secrets           []RunSecret `json:"secrets"`
	Folder            *string     `json:"folder"`
	NewBranch         *bool       `json:"newBranch,omitempty"`
}

// PendingCommand finishes a command after the receiver has registered it in wire order.
type PendingCommand func() (*RunnerCommandError, error)

// RunnerCommandError is why a runner could not carry out a command.
type RunnerCommandError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// Error types matching TypeScript runners/hub.ts.

// RunnerUnavailableError means the runner is not connected right now.
type RunnerUnavailableError struct {
	RunnerID string
	// Sent distinguishes a lost reply from an offline refusal before dispatch.
	Sent bool
}

func (e *RunnerUnavailableError) Error() string {
	return fmt.Sprintf("Runner %s is not connected", e.RunnerID)
}

// RunnerCommandFailedError means the runner answered a command with an error.
type RunnerCommandFailedError struct {
	ErrorDetail RunnerCommandError
}

func (e *RunnerCommandFailedError) Error() string {
	return fmt.Sprintf("%s: %s", e.ErrorDetail.Code, e.ErrorDetail.Message)
}

// RunOwnershipError means the run belongs to another runner or was never started.
type RunOwnershipError struct {
	RunID   string
	Message string
}

func (e *RunOwnershipError) Error() string {
	return e.Message
}

// RunnerCommandTimeoutError means the runner did not answer in time.
type RunnerCommandTimeoutError struct {
	CommandID string
}

func (e *RunnerCommandTimeoutError) Error() string {
	return fmt.Sprintf("Runner did not answer command %s in time", e.CommandID)
}

// Wire messages between runner and server.

type AuthMessage struct {
	Kind      string `json:"kind"`
	RunnerID  string `json:"runnerId"`
	Signature string `json:"signature"`
}

// ProtocolVersion requires explicit null for unpriced usage and contiguous run events.
const ProtocolVersion = 1

type HelloMessage struct {
	CanAuthorize    bool                      `json:"canAuthorize"`
	ProtocolVersion int                       `json:"protocolVersion"`
	Kind            string                    `json:"kind"`
	Name            string                    `json:"name"`
	OS              string                    `json:"os"`
	HomeFolder      string                    `json:"homeFolder"`
	MaxConcurrency  int                       `json:"maxConcurrency"`
	Tools           []*domainv1.RunnerTool    `json:"tools"`
	Adapters        []*domainv1.RunnerAdapter `json:"adapters"`
	RunnerVersion   string                    `json:"runnerVersion"`
	ActiveRuns      []string                  `json:"activeRuns"`
}

type HeartbeatMessage struct {
	Kind       string   `json:"kind"`
	ActiveRuns []string `json:"activeRuns"`
}

type ScanMessage struct {
	CanAuthorize bool                   `json:"canAuthorize"`
	Kind         string                 `json:"kind"`
	Tools        []*domainv1.RunnerTool `json:"tools"`
}

// Decode inventory entries separately with the strict protobuf JSON decoder.
type helloWire struct {
	CanAuthorize    bool              `json:"canAuthorize"`
	ProtocolVersion int               `json:"protocolVersion"`
	Kind            string            `json:"kind"`
	Name            string            `json:"name"`
	OS              string            `json:"os"`
	HomeFolder      string            `json:"homeFolder"`
	MaxConcurrency  int               `json:"maxConcurrency"`
	Tools           []json.RawMessage `json:"tools"`
	Adapters        []json.RawMessage `json:"adapters"`
	RunnerVersion   string            `json:"runnerVersion"`
	ActiveRuns      []string          `json:"activeRuns"`
}

type scanWire struct {
	CanAuthorize bool              `json:"canAuthorize"`
	Kind         string            `json:"kind"`
	Tools        []json.RawMessage `json:"tools"`
}

type RunEventsMessage struct {
	Kind   string            `json:"kind"`
	RunID  string            `json:"runId"`
	Events []json.RawMessage `json:"events"`
}

type CommandResultMessage struct {
	Kind      string              `json:"kind"`
	CommandID string              `json:"commandId"`
	Error     *RunnerCommandError `json:"error"`
}

// Socket is the transport connection for the runner channel (typically a WebSocket).
type Socket interface {
	Send(msg []byte) error
	Receive() ([]byte, bool, error) // data, isBinary, error
	Close(code int, reason string) error
	Terminate() error
	RemoteAddr() string
}
