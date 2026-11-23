package policy

// AutonomyMode is Off / Ask / Notify / Auto (docs/07 §3).
type AutonomyMode string

const (
	ModeOff    AutonomyMode = "off"
	ModeAsk    AutonomyMode = "ask"
	ModeNotify AutonomyMode = "notify"
	ModeAuto   AutonomyMode = "auto"
)

// ModeStrictness is how strict a mode is: auto < notify < ask < off.
var ModeStrictness = map[AutonomyMode]int{
	ModeAuto: 0, ModeNotify: 1, ModeAsk: 2, ModeOff: 3,
}

// Risk is low / medium / high.
type Risk string

const (
	RiskLow    Risk = "low"
	RiskMedium Risk = "medium"
	RiskHigh   Risk = "high"
)

var riskOrder = map[Risk]int{RiskLow: 0, RiskMedium: 1, RiskHigh: 2}

// ScopeLevel is one level of the resolution chain, most general first (docs/07 §2).
type ScopeLevel string

const (
	LevelGlobal       ScopeLevel = "global"
	LevelWorkspace    ScopeLevel = "workspace"
	LevelProject      ScopeLevel = "project"
	LevelAgentProfile ScopeLevel = "agentProfile"
	LevelWorkItem     ScopeLevel = "workItem"
	LevelRun          ScopeLevel = "run"
)

// ScopeLevels is Global first.
var ScopeLevels = []ScopeLevel{
	LevelGlobal, LevelWorkspace, LevelProject, LevelAgentProfile, LevelWorkItem, LevelRun,
}

// Scope is where a rule or setting value is defined. RefID is empty only at Global.
type Scope struct {
	Level ScopeLevel `json:"level"`
	RefID *string    `json:"refId"`
}

// WeeklyWindow is days (ISO weekday, 1 = Monday) and wall-clock hours.
type WeeklyWindow struct {
	Days  []int  `json:"days"`
	Start string `json:"start"`
	End   string `json:"end"`
}

// PolicyConditions are the facts a rule can test (docs/07 §5).
type PolicyConditions struct {
	Branch       *string       `json:"branch,omitempty"`
	Paths        []string      `json:"paths,omitempty"`
	Labels       []string      `json:"labels,omitempty"`
	DiffLines    *string       `json:"diffLines,omitempty"`
	FilesChanged *string       `json:"filesChanged,omitempty"`
	CostUsd      *string       `json:"costUsd,omitempty"`
	Provider     *string       `json:"provider,omitempty"`
	Profile      *string       `json:"profile,omitempty"`
	TimeWindow   *WeeklyWindow `json:"timeWindow,omitempty"`
	Risk         *Risk         `json:"risk,omitempty"`
}

// CreatedBy is who made a rule.
type CreatedBy string

const (
	CreatedByUser                CreatedBy = "user"
	CreatedByApprovalAllowAlways CreatedBy = "approval:allowAlways"
	CreatedByApprovalProposal    CreatedBy = "approval:proposal"
)

// PolicyRule is one stored rule.
type PolicyRule struct {
	ID            string           `json:"id"`
	Scope         Scope            `json:"scope"`
	Action        string           `json:"action"`
	Conditions    PolicyConditions `json:"conditions"`
	Mode          AutonomyMode     `json:"mode"`
	RequireReview []string         `json:"requireReview"`
	PerTaskUsd    *float64         `json:"perTaskUsd"`
	Locked        bool             `json:"locked"`
	Version       int              `json:"version"`
	CreatedBy     CreatedBy        `json:"createdBy"`
	CreatedAt     string           `json:"createdAt"`
}

// ScopeChain is the ids of each scope level below Global.
type ScopeChain struct {
	WorkspaceID    *string `json:"workspaceId"`
	ProjectID      *string `json:"projectId"`
	AgentProfileID *string `json:"agentProfileId"`
	WorkItemID     *string `json:"workItemId"`
	RunID          *string `json:"runId"`
}

// ActionContext is what the engine knows about one action (docs/07 §5–§6).
type ActionContext struct {
	Scope           ScopeChain `json:"scope"`
	Now             string     `json:"now"`
	TimeZone        string     `json:"timeZone"`
	Branch          *string    `json:"branch"`
	IsDefaultBranch *bool      `json:"isDefaultBranch"`
	Paths           []string   `json:"paths"`
	Labels          []string   `json:"labels"`
	DiffLines       *int       `json:"diffLines"`
	FilesChanged    *int       `json:"filesChanged"`
	CostUsd         *float64   `json:"costUsd"`
	Provider        *string    `json:"provider"`
	Profile         *string    `json:"profile"`
	Risk            *Risk      `json:"risk"`
	// pathsSet / labelsSet track JSON null vs omitted vs present for optional nullable arrays.
	pathsNull  bool
	labelsNull bool
}

// RefusalCode is why decide refused to evaluate.
type RefusalCode string

const (
	RefusalUnknownAction  RefusalCode = "unknown_action"
	RefusalInvalidContext RefusalCode = "invalid_context"
	RefusalInvalidPolicy  RefusalCode = "invalid_policy"
	RefusalUndecidable    RefusalCode = "undecidable"
)

// RefusalIssue is one problem in the input.
type RefusalIssue struct {
	Path       string `json:"path"`
	MessageKey string `json:"messageKey"`
}

// Refusal is a typed, actionable refusal.
type Refusal struct {
	Code       RefusalCode       `json:"code"`
	MessageKey string            `json:"messageKey"`
	Params     map[string]string `json:"params"`
	Issues     []RefusalIssue    `json:"issues"`
}

// Lock is where a lock comes from.
type Lock struct {
	Scope    Scope   `json:"scope"`
	Source   string  `json:"source"` // "catalog" | "rule"
	RuleID   *string `json:"ruleId"`
	LockedAt *string `json:"lockedAt"`
	LockedOn *string `json:"lockedOn"`
}

// RowStatus is how one row of the resolution chain counted.
type RowStatus string

const (
	RowEffective        RowStatus = "effective"
	RowOverridden       RowStatus = "overridden"
	RowNone             RowStatus = "none"
	RowIgnoredLocked    RowStatus = "ignoredLocked"
	RowIgnoredFloor     RowStatus = "ignoredFloor"
	RowIgnoredOwnerOnly RowStatus = "ignoredOwnerOnly"
)

// ChainRow is one row of the resolution chain.
type ChainRow struct {
	Scope   Scope         `json:"scope"`
	Mode    *AutonomyMode `json:"mode"`
	RuleID  *string       `json:"ruleId"`
	Locked  bool          `json:"locked"`
	Source  *string       `json:"source"` // "catalog" | "rule" | null
	Status  RowStatus     `json:"status"`
	Assumed []string      `json:"assumed"`
}

// Decision is the engine's answer for one action (docs/07 §6).
type Decision struct {
	Action                    string       `json:"action"`
	Mode                      AutonomyMode `json:"mode"`
	Risk                      Risk         `json:"risk"`
	RuleID                    *string      `json:"ruleId"`
	Scope                     Scope        `json:"scope"`
	Lock                      *Lock        `json:"lock"`
	RequireReview             []string     `json:"requireReview"`
	PerTaskUsd                *float64     `json:"perTaskUsd"`
	RequiresTypedConfirmation bool         `json:"requiresTypedConfirmation"`
	Chain                     []ChainRow   `json:"chain"`
	Refusal                   *Refusal     `json:"refusal"`
}

// MaxUnsureRules is most rules whose conditions hang on unknown facts that one decision weighs.
const MaxUnsureRules = 12

func globalScope() Scope {
	return Scope{Level: LevelGlobal, RefID: nil}
}

func raise(a Risk, b *Risk) Risk {
	if b != nil && riskOrder[*b] > riskOrder[a] {
		return *b
	}
	return a
}

func ptr[T any](v T) *T { return &v }
