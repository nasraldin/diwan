package policy

import (
	"testing"
	"time"
)

func TestP03_LockedParentDeniesAutoChild(t *testing.T) {
	resetRuleCounter()
	// Existing lock semantics: a project Auto cannot weaken a locked Global Ask.
	d := Decide("deploy.production", projectContext(nil), []any{
		rule("deploy.production", LevelProject, ModeAuto),
	})
	if d.Mode != ModeAsk || d.Lock == nil || d.Lock.Source != "catalog" {
		t.Fatalf("locked_parent_denies_auto_child: %+v", d)
	}
	req := ActionRequest{
		Action: "deploy.production", PrincipalID: "p", ProjectID: projectID,
		InputDigest:    DigestInputs([]byte(`{"target":"prod"}`)),
		SourceRevision: "abc1234", PolicyVersion: "1", AuthorityEpoch: 1,
		Expiry: time.Now().Add(time.Hour), Nonce: "n1",
	}
	result := Authorise(req, MandatoryConstraints{}, projectContext(nil), []any{
		rule("deploy.production", LevelProject, ModeAuto),
	})
	if result.Kind != AuthApprovalRequired {
		t.Fatalf("authorise under lock: %+v", result)
	}
}

func TestP03_MandatoryConstraintDeniesScopeOverride(t *testing.T) {
	resetRuleCounter()
	// A locally permissive project Auto cannot override a node prohibition (max Ask).
	req := ActionRequest{
		Action: "shell.exec", PrincipalID: "p", ProjectID: projectID,
		InputDigest:    DigestInputs([]byte(`{"cmd":"ls"}`)),
		SourceRevision: "abc1234", PolicyVersion: "1", AuthorityEpoch: 1,
		Expiry: time.Now().Add(time.Hour), Nonce: "n2",
	}
	result := Authorise(req, MandatoryConstraints{
		MaxMode: map[string]AutonomyMode{"shell.exec": ModeAsk},
	}, projectContext(nil), []any{
		rule("shell.exec", LevelProject, ModeAuto),
	})
	if result.Kind != AuthDeny || result.Reason != "mandatory_constraint_denies_scope_override" {
		t.Fatalf("mandatory_constraint_denies_scope_override: %+v", result)
	}
	// Without the constraint, Auto is allowed.
	result = Authorise(req, MandatoryConstraints{}, projectContext(nil), []any{
		rule("shell.exec", LevelProject, ModeAuto),
	})
	if result.Kind != AuthAllow || result.Grant == nil {
		t.Fatalf("without constraint: %+v", result)
	}
}

func TestP03_ExpiredOrWrongRevisionGrantDenied(t *testing.T) {
	resetRuleCounter()
	now := time.Date(2026, 11, 22, 12, 0, 0, 0, time.UTC)
	grant := ExecutionGrant{
		PrincipalID: "p", ProjectID: projectID, RunID: runID, ResourceID: "r1",
		Action: "shell.exec", InputDigest: DigestInputs([]byte(`{"cmd":"ls"}`)),
		SourceRevision: "abc1234", PolicyVersion: "1", AuthorityEpoch: 1,
		Expiry: now.Add(time.Hour), Nonce: "n3", Mode: ModeAuto,
		Issuer: "diwan-node", Audience: "diwan-runner",
	}
	facts := ExecutionFacts{
		PrincipalID: "p", ProjectID: projectID, RunID: runID, ResourceID: "r1",
		Action: "shell.exec", InputDigest: grant.InputDigest,
		SourceRevision: "abc1234", PolicyVersion: "1", AuthorityEpoch: 1,
		Now: now, Audience: "diwan-runner",
	}
	if c := ValidateGrant(grant, facts); !c.OK {
		t.Fatalf("valid grant: %+v", c)
	}
	expired := facts
	expired.Now = now.Add(2 * time.Hour)
	if c := ValidateGrant(grant, expired); c.OK || c.Reason != "expired" {
		t.Fatalf("expired: %+v", c)
	}
	wrongRev := facts
	wrongRev.SourceRevision = "deadbeef"
	if c := ValidateGrant(grant, wrongRev); c.OK || c.Reason != "revision_mismatch" {
		t.Fatalf("wrong revision: %+v", c)
	}
	wrongPol := facts
	wrongPol.PolicyVersion = "2"
	if c := ValidateGrant(grant, wrongPol); c.OK || c.Reason != "policy_version_mismatch" {
		t.Fatalf("wrong policy version: %+v", c)
	}
	reused := facts
	reused.NonceUsed = true
	if c := ValidateGrant(grant, reused); c.OK || c.Reason != "nonce_reused" {
		t.Fatalf("nonce reused: %+v", c)
	}
}

func TestP03_UnknownCatalogActionFailsClosed(t *testing.T) {
	resetRuleCounter()
	req := ActionRequest{
		Action: "cloud.bill.pay", PrincipalID: "p", ProjectID: projectID,
		InputDigest: DigestInputs([]byte(`{}`)), SourceRevision: "abc", PolicyVersion: "1",
		AuthorityEpoch: 1, Expiry: time.Now().Add(time.Hour), Nonce: "n4",
	}
	result := Authorise(req, MandatoryConstraints{}, projectContext(nil), []any{})
	if result.Kind != AuthDeny || Allowed(result) {
		t.Fatalf("unknown_catalog_action_fails_closed: %+v", result)
	}
	if result.Decision.Refusal == nil || result.Decision.Refusal.Code != RefusalUnknownAction {
		t.Fatalf("refusal: %+v", result.Decision.Refusal)
	}
	c := ValidateGrant(ExecutionGrant{Action: "cloud.bill.pay"}, ExecutionFacts{Action: "cloud.bill.pay"})
	if c.OK || c.Reason != "unknown_catalog_action" {
		t.Fatalf("validate unknown: %+v", c)
	}
}

func TestAllowedFailsClosedWithoutGrant(t *testing.T) {
	if Allowed(AuthorisationResult{}) {
		t.Fatal("zero result must not be allowed")
	}
	if Allowed(AuthorisationResult{Kind: AuthAllow}) {
		t.Fatal("allow without grant must not be allowed")
	}
}

func TestProtectedActionsRejectUnattendedGrantAtBothBoundaries(t *testing.T) {
	for _, action := range []string{"deploy.production", "git.merge"} {
		req := ActionRequest{Action: action, ApprovalRef: "unverified"}
		result := Authorise(req, MandatoryConstraints{}, projectContext(nil), []any{rule(action, LevelGlobal, ModeAuto)})
		if result.Kind != AuthApprovalRequired || result.Grant != nil {
			t.Errorf("%s issued a grant: %+v", action, result)
		}
		if ValidateGrant(ExecutionGrant{Action: action, Mode: ModeAuto, ApprovalRef: req.ApprovalRef}, ExecutionFacts{Action: action}).OK {
			t.Errorf("%s accepted a grant", action)
		}
	}
}
