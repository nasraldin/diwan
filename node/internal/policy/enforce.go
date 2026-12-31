package policy

import (
	"crypto/sha256"
	"encoding/hex"
	"time"
)

// AuthorisationKind is the discriminated result of Authorise.
type AuthorisationKind string

const (
	AuthAllow            AuthorisationKind = "allow"
	AuthDeny             AuthorisationKind = "deny"
	AuthApprovalRequired AuthorisationKind = "approval_required"
)

// ActionRequest is a versioned request to perform one catalogued action (P03).
type ActionRequest struct {
	PrincipalID    string
	ProjectID      string
	RunID          string
	ResourceID     string
	Action         string
	InputDigest    string // exact input digest (hex sha-256 of the bound inputs)
	SourceRevision string
	PolicyVersion  string
	AuthorityEpoch int64
	Expiry         time.Time
	Nonce          string
	ApprovalRef    string
}

// MandatoryConstraints are node/project prohibitions that a narrower rule or preset cannot
// weaken (docs/07; P03). MaxMode is the loosest mode each action may have; Denied actions are
// always refused.
type MandatoryConstraints struct {
	MaxMode map[string]AutonomyMode
	Denied  []string
}

// ExecutionGrant is a versioned permit to perform one action with exact bound inputs (P03).
type ExecutionGrant struct {
	PrincipalID    string
	ProjectID      string
	RunID          string
	ResourceID     string
	Action         string
	InputDigest    string
	SourceRevision string
	PolicyVersion  string
	AuthorityEpoch int64
	Expiry         time.Time
	Nonce          string
	ApprovalRef    string
	Mode           AutonomyMode
	Issuer         string
	Audience       string
	Decision       Decision
}

// AuthorisationResult is allow-with-grant / deny-with-reason / approval-required.
type AuthorisationResult struct {
	Kind     AuthorisationKind
	Decision Decision
	Grant    *ExecutionGrant
	Reason   string
}

// ExecutionFacts are what ValidateGrant checks a grant against at the side-effect boundary.
type ExecutionFacts struct {
	// Nil means the execution boundary cannot exclude a protected branch.
	IsDefaultBranch *bool
	PrincipalID     string
	ProjectID       string
	RunID           string
	ResourceID      string
	Action          string
	InputDigest     string
	SourceRevision  string
	PolicyVersion   string
	AuthorityEpoch  int64
	Now             time.Time
	Audience        string
	NonceUsed       bool
}

// GrantCheck is the result of ValidateGrant.
type GrantCheck struct {
	OK     bool
	Reason string
}

// DigestInputs is the hex sha-256 of the exact input bytes a grant binds to.
func DigestInputs(inputs []byte) string {
	sum := sha256.Sum256(inputs)
	return hex.EncodeToString(sum[:])
}

func deniedAction(constraints MandatoryConstraints, action string) bool {
	for _, a := range constraints.Denied {
		if a == action {
			return true
		}
	}
	return false
}

func modeAllowed(constraints MandatoryConstraints, action string, mode AutonomyMode) bool {
	maxMode, ok := constraints.MaxMode[action]
	if !ok {
		return true
	}
	// A lower strictness is looser; refuse when the decided mode is looser than the cap.
	return ModeStrictness[mode] >= ModeStrictness[maxMode]
}

// Authorise decides and intersects mandatory constraints (P03). Fails closed on unknown
// actions, refusals, Off, and constraint violations.
func Authorise(req ActionRequest, constraints MandatoryConstraints, context any, rules any) AuthorisationResult {
	decision := Decide(req.Action, context, rules)
	if decision.Refusal != nil {
		return AuthorisationResult{
			Kind: AuthDeny, Decision: decision,
			Reason: "unknown_or_invalid:" + string(decision.Refusal.Code),
		}
	}
	if deniedAction(constraints, req.Action) {
		return AuthorisationResult{
			Kind: AuthDeny, Decision: decision, Reason: "mandatory_constraint_denied",
		}
	}
	if !modeAllowed(constraints, req.Action, decision.Mode) {
		return AuthorisationResult{
			Kind: AuthDeny, Decision: decision, Reason: "mandatory_constraint_denies_scope_override",
		}
	}
	switch decision.Mode {
	case ModeOff:
		return AuthorisationResult{Kind: AuthDeny, Decision: decision, Reason: "mode_off"}
	case ModeAsk:
		return AuthorisationResult{Kind: AuthApprovalRequired, Decision: decision, Reason: "approval_required"}
	case ModeNotify, ModeAuto:
		if req.Action == "" || !knownActions[req.Action] {
			return AuthorisationResult{Kind: AuthDeny, Decision: decision, Reason: "unknown_catalog_action"}
		}
		grant := &ExecutionGrant{
			PrincipalID: req.PrincipalID, ProjectID: req.ProjectID, RunID: req.RunID,
			ResourceID: req.ResourceID, Action: req.Action, InputDigest: req.InputDigest,
			SourceRevision: req.SourceRevision, PolicyVersion: req.PolicyVersion,
			AuthorityEpoch: req.AuthorityEpoch, Expiry: req.Expiry, Nonce: req.Nonce,
			ApprovalRef: req.ApprovalRef, Mode: decision.Mode, Issuer: "diwan-node",
			Audience: "diwan-runner", Decision: decision,
		}
		return AuthorisationResult{Kind: AuthAllow, Decision: decision, Grant: grant}
	default:
		return AuthorisationResult{Kind: AuthDeny, Decision: decision, Reason: "unknown_mode"}
	}
}

// ValidateGrant checks a grant at the side-effect boundary: exact action, environment,
// revision and policy version must match; expired or reused nonces are refused.
func ValidateGrant(grant ExecutionGrant, facts ExecutionFacts) GrantCheck {
	if grant.Action == "" || !knownActions[grant.Action] {
		return GrantCheck{OK: false, Reason: "unknown_catalog_action"}
	}
	// Authorise issues only unattended grants. A reference, timeout or
	// untrusted decision on the wire cannot stand in for an approval.
	entry := catalogByID[grant.Action]
	if (grant.Mode != ModeAuto && grant.Mode != ModeNotify) || entry.MinimumMode != nil ||
		(entry.OnDefaultBranch != nil && (facts.IsDefaultBranch == nil || *facts.IsDefaultBranch)) {
		return GrantCheck{Reason: "approval_required"}
	}
	if facts.NonceUsed {
		return GrantCheck{OK: false, Reason: "nonce_reused"}
	}
	if !facts.Now.IsZero() && !grant.Expiry.IsZero() && !facts.Now.Before(grant.Expiry) {
		return GrantCheck{OK: false, Reason: "expired"}
	}
	checks := []struct {
		ok     bool
		reason string
	}{
		{grant.Action == facts.Action, "action_mismatch"},
		{grant.PrincipalID == facts.PrincipalID, "principal_mismatch"},
		{grant.ProjectID == facts.ProjectID, "project_mismatch"},
		{grant.RunID == facts.RunID, "run_mismatch"},
		{grant.ResourceID == facts.ResourceID, "resource_mismatch"},
		{grant.InputDigest == facts.InputDigest, "input_digest_mismatch"},
		{grant.SourceRevision == facts.SourceRevision, "revision_mismatch"},
		{grant.PolicyVersion == facts.PolicyVersion, "policy_version_mismatch"},
		{grant.AuthorityEpoch == facts.AuthorityEpoch, "authority_epoch_mismatch"},
		{facts.Audience == "" || grant.Audience == facts.Audience, "audience_mismatch"},
	}
	for _, c := range checks {
		if !c.ok {
			return GrantCheck{OK: false, Reason: c.reason}
		}
	}
	return GrantCheck{OK: true}
}

// Allowed reports whether an authorisation result permits proceeding without a further approval.
func Allowed(result AuthorisationResult) bool {
	return result.Kind == AuthAllow && result.Grant != nil && result.Decision.Refusal == nil
}
