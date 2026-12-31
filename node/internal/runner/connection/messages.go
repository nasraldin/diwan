package connection

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"node/internal/runner/channel"
	"node/internal/runner/home"
)

const commandIDLabel = "command ID"

// Server message kinds (ADR-0015).
const (
	kindChallenge    = "challenge"
	kindWelcome      = "welcome"
	kindHeartbeatAck = "heartbeat.ack"
	kindRunAck       = "run.ack"
	kindRunRefused   = "run.refused"
	kindScanRequest  = "scan.request"
)

// Command kinds: what the server asks the runner to do with a run.
const (
	KindRunStart = "run.start"
	KindRunSend  = "run.send"
	KindRunPause = "run.pause"
	KindRunStop  = "run.stop"
)

var noncePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

// serverMessage is every message the server sends, with the fields of its kind filled.
type serverMessage struct {
	Kind             string           `json:"kind"`
	Nonce            string           `json:"nonce"`
	RunnerID         string           `json:"runnerId"`
	HeartbeatSeconds int              `json:"heartbeatSeconds"`
	RunID            string           `json:"runId"`
	Seq              *int64           `json:"seq"`
	CommandID        string           `json:"commandId"`
	Spec             *channel.RunSpec `json:"spec"`
	Message          string           `json:"message"`
}

// parseServerMessage reads one message and checks it has what its kind needs, which is what
// ServerMessage.parse does in packages/contracts. Anything else is an error: the connection is
// dropped, not guessed at.
func parseServerMessage(data []byte) (serverMessage, error) {
	var m serverMessage
	if err := json.Unmarshal(data, &m); err != nil {
		return serverMessage{}, fmt.Errorf("not a message: %w", err)
	}
	if err := m.validate(); err != nil {
		return serverMessage{}, fmt.Errorf("%s: %w", m.Kind, err)
	}
	return m, nil
}

func (m serverMessage) validate() error {
	switch m.Kind {
	case kindChallenge:
		if !noncePattern.MatchString(m.Nonce) {
			return errors.New("the nonce is not 43 base64url characters")
		}
	case kindWelcome:
		if !home.IsUUID(m.RunnerID) || m.HeartbeatSeconds < 1 {
			return errors.New("needs a runner ID and a positive heartbeat")
		}
	case kindHeartbeatAck:
	case kindRunAck:
		if !home.IsUUID(m.RunID) || m.Seq == nil || *m.Seq < 0 {
			return errors.New("needs a run ID and a seq of 0 or more")
		}
	case kindRunRefused:
		return needUUID("run ID", m.RunID)
	case KindRunStart:
		return m.validateStart()
	case KindRunSend:
		if m.Message == "" {
			return errors.New("needs a message")
		}
		return m.validateRunCommand()
	case KindRunPause, KindRunStop:
		return m.validateRunCommand()
	case kindScanRequest:
		return needUUID(commandIDLabel, m.CommandID)
	default:
		return fmt.Errorf("unknown kind %q", m.Kind)
	}
	return nil
}

func needUUID(what, value string) error {
	if !home.IsUUID(value) {
		return fmt.Errorf("needs a %s", what)
	}
	return nil
}

func (m serverMessage) validateRunCommand() error {
	if err := needUUID(commandIDLabel, m.CommandID); err != nil {
		return err
	}
	return needUUID("run ID", m.RunID)
}

func (m serverMessage) validateStart() error {
	if err := needUUID(commandIDLabel, m.CommandID); err != nil {
		return err
	}
	if m.Spec == nil {
		return errors.New("needs a spec")
	}
	return validateSpec(m.Spec)
}

// Command is a server command the rest of the runner carries out.
type Command struct {
	// Kind is KindRunStart, KindRunSend, KindRunPause, KindRunStop or the scan request.
	Kind      string
	CommandID string
	// RunID is set for every command except a start, whose RunID is in Spec.
	RunID string
	// Message is the instruction of a send.
	Message string
	// Spec is what a start needs.
	Spec *channel.RunSpec
}

func (m serverMessage) command() Command {
	return Command{Kind: m.Kind, CommandID: m.CommandID, RunID: m.RunID, Message: m.Message, Spec: m.Spec}
}

// isCommand reports whether the server asks for something to be done and answered.
func (m serverMessage) isCommand() bool {
	switch m.Kind {
	case KindRunStart, KindRunSend, KindRunPause, KindRunStop, kindScanRequest:
		return true
	}
	return false
}

// trimmed is the server URL without a trailing slash.
func trimmed(serverURL string) string { return strings.TrimRight(serverURL, "/") }
