package supervisor

import "fmt"

// Phase is the node's services as a whole (the desktop control plane's phases, docs/03 §2.7).
type Phase string

// The phases.
const (
	PhaseStopped  Phase = "stopped"
	PhaseStarting Phase = "starting"
	PhaseReady    Phase = "ready"
	// PhaseDegraded: started once; a service is now unhealthy or restarting.
	PhaseDegraded Phase = "degraded"
	// PhaseFailed needs the user: see the status's error, then Retry.
	PhaseFailed   Phase = "failed"
	PhaseStopping Phase = "stopping"
)

// State is one service's state.
type State string

// The states.
const (
	StateStopped  State = "stopped"
	StateStarting State = "starting"
	StateReady    State = "ready"
	// StateUnhealthy: a health check failed; restarted once the failures reach the limit.
	StateUnhealthy State = "unhealthy"
	// StateRestarting: exited or unhealthy; waiting out its backoff, then starting again.
	StateRestarting State = "restarting"
	StateFailed     State = "failed"
	StateStopping   State = "stopping"
)

// Code is every way the services can fail. Each has `controlPlane.error.<code>` text in English
// and Arabic in packages/i18n, the same keys as the desktop's control plane.
type Code string

// The codes.
const (
	// CodeInstallBlocked: a previous beta installation must be retired first.
	CodeInstallBlocked Code = "install_blocked"
	// CodeDataDirLocked: another node already runs on this data folder.
	CodeDataDirLocked Code = "data_dir_locked"
	// CodeDataDirUnwritable: the data folder cannot be created or written.
	CodeDataDirUnwritable Code = "data_dir_unwritable"
	// CodeBinaryMissing: a program (PostgreSQL) is missing and cannot be installed.
	CodeBinaryMissing Code = "binary_missing"
	// CodeKeyStoreUnavailable: the system key store cannot protect the secret key.
	CodeKeyStoreUnavailable Code = "secret_key_unavailable"
	// CodeKeyStoreUnreadable: the secret key file exists but cannot be decrypted.
	CodeKeyStoreUnreadable Code = "secret_key_unreadable"
	// CodeStartTimeout: a service did not become ready in time.
	CodeStartTimeout Code = "start_timeout"
	// CodeCrashLoop: a service kept failing: too many restarts in a short time.
	CodeCrashLoop Code = "crash_loop"
	// CodePortUnavailable: no free port on 127.0.0.1.
	CodePortUnavailable Code = "port_unavailable"
	// CodeStartFailed: a service could not start for another reason; the logs have the detail.
	CodeStartFailed Code = "start_failed"
)

// Codes lists every code, in the order of the desktop's CONTROL_PLANE_ERROR_CODES.
var Codes = []Code{
	CodeInstallBlocked, CodeDataDirLocked, CodeDataDirUnwritable, CodeBinaryMissing, CodeKeyStoreUnavailable,
	CodeKeyStoreUnreadable, CodeStartTimeout, CodeCrashLoop, CodePortUnavailable, CodeStartFailed,
}

// keyringCodes have their own text on Linux, where the key store is a Secret Service keyring.
var keyringCodes = map[Code]bool{CodeKeyStoreUnavailable: true, CodeKeyStoreUnreadable: true}

// Error is a failure as the status reports it: plain data, with the i18n key of its text.
type Error struct {
	Code Code `json:"code"`
	// Service is the one it concerns, when there is one.
	Service    string `json:"service,omitempty"`
	MessageKey string `json:"messageKey"`
}

// NewError is the status error for code, with the text key for goos.
func NewError(code Code, service, goos string) Error {
	key := "controlPlane.error." + string(code)
	if keyringCodes[code] && goos == "linux" {
		key += ".linux"
	}
	return Error{Code: code, Service: service, MessageKey: key}
}

// Failure is a typed error a service or the supervisor returns; any other error counts as
// start_failed.
type Failure struct {
	Code    Code
	Service string
	Detail  string
	Err     error
}

func (f *Failure) Error() string {
	where := ""
	if f.Service != "" {
		where = " (" + f.Service + ")"
	}
	if f.Err != nil {
		return fmt.Sprintf("%s%s: %s: %v", f.Code, where, f.Detail, f.Err)
	}
	return fmt.Sprintf("%s%s: %s", f.Code, where, f.Detail)
}

func (f *Failure) Unwrap() error { return f.Err }

// ServiceStatus is one service in the status.
type ServiceStatus struct {
	Name  string `json:"name"`
	State State  `json:"state"`
	// Restarts since the supervisor started, or since the last Retry.
	Restarts  int    `json:"restarts"`
	LastError *Error `json:"lastError"`
}

// Status is what the supervisor reports.
type Status struct {
	Phase    Phase           `json:"phase"`
	Services []ServiceStatus `json:"services"`
	Error    *Error          `json:"error"`
}
