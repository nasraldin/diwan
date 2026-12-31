package policy

// ActionCatalogEntry is one row of the action catalog (docs/07 §4).
type ActionCatalogEntry struct {
	ID                        string
	Mode                      AutonomyMode
	LockedAtGlobal            bool
	Risk                      Risk
	MinimumMode               *AutonomyMode
	OnDefaultBranch           *ActionDefault
	RequiresTypedConfirmation bool
}

// ActionDefault is the default of one action under the Balanced preset.
type ActionDefault struct {
	Mode           AutonomyMode
	LockedAtGlobal bool
	Risk           Risk
}

func entry(id string, mode AutonomyMode, risk Risk, extra func(*ActionCatalogEntry)) ActionCatalogEntry {
	e := ActionCatalogEntry{ID: id, Mode: mode, Risk: risk}
	if extra != nil {
		extra(&e)
	}
	return e
}

func locked(e *ActionCatalogEntry) { e.LockedAtGlobal = true }

func floorAsk(e *ActionCatalogEntry) {
	e.LockedAtGlobal = true
	m := ModeAsk
	e.MinimumMode = &m
}

func typed(e *ActionCatalogEntry) {
	e.LockedAtGlobal = true
	e.RequiresTypedConfirmation = true
}

func mergeDefaultBranch(e *ActionCatalogEntry) {
	e.OnDefaultBranch = &ActionDefault{Mode: ModeAsk, LockedAtGlobal: true, Risk: RiskHigh}
}

// ActionCatalog is the default modes and locks (docs/07 §4).
var ActionCatalog = []ActionCatalogEntry{
	entry("agent.run.start", ModeAuto, RiskLow, nil),
	entry("agent.run.resume_after_limit", ModeNotify, RiskLow, nil),
	entry("provider.fallback", ModeNotify, RiskLow, nil),
	entry("provider.use_paid_api", ModeAsk, RiskMedium, nil),
	entry("budget.exceed", ModeAsk, RiskMedium, nil),
	entry("plan.apply", ModeAsk, RiskMedium, nil),
	entry("shell.exec", ModeAsk, RiskMedium, nil),
	entry("shell.network", ModeAsk, RiskMedium, nil),
	entry("deps.add", ModeAsk, RiskMedium, nil),
	entry("files.write.sensitive", ModeAsk, RiskHigh, nil),
	entry("files.delete", ModeNotify, RiskMedium, nil),
	entry("git.push", ModeAuto, RiskLow, nil),
	entry("ci.run", ModeAuto, RiskLow, nil),
	entry("git.force_push", ModeOff, RiskHigh, locked),
	entry("git.pr.open", ModeNotify, RiskLow, nil),
	entry("git.merge", ModeNotify, RiskMedium, mergeDefaultBranch),
	entry("deploy.staging", ModeNotify, RiskMedium, nil),
	entry("deploy.production", ModeAsk, RiskHigh, floorAsk),
	entry("secrets.read", ModeOff, RiskHigh, locked),
	entry("policy.change", ModeAsk, RiskHigh, floorAsk),
	entry("task.create", ModeNotify, RiskLow, nil),
	entry("project.create", ModeAsk, RiskMedium, nil),
	entry("repo.create", ModeAsk, RiskMedium, nil),
	entry("repo.protect", ModeAuto, RiskLow, nil),
	entry("repo.settings.change", ModeAsk, RiskMedium, nil),
	entry("repo.delete", ModeAsk, RiskHigh, typed),
	entry("assistant.act", ModeAsk, RiskLow, nil),
	entry("assistant.run_command", ModeAsk, RiskMedium, nil),
	entry("language.change", ModeAsk, RiskHigh, floorAsk),
}

var catalogByID map[string]ActionCatalogEntry

func init() {
	catalogByID = make(map[string]ActionCatalogEntry, len(ActionCatalog))
	for _, e := range ActionCatalog {
		catalogByID[e.ID] = e
	}
}

// CatalogEntry is the catalog row of id, or nil when the action is not catalogued.
func CatalogEntry(id string) *ActionCatalogEntry {
	e, ok := catalogByID[id]
	if !ok {
		return nil
	}
	cp := e
	return &cp
}

// KnownActionIDs is every catalogued action id.
func KnownActionIDs() []string {
	ids := make([]string, len(ActionCatalog))
	for i, e := range ActionCatalog {
		ids[i] = e.ID
	}
	return ids
}

var knownActions = func() map[string]bool {
	m := make(map[string]bool, len(ActionCatalog))
	for _, e := range ActionCatalog {
		m[e.ID] = true
	}
	return m
}()

var knownModes = map[AutonomyMode]bool{
	ModeOff: true, ModeAsk: true, ModeNotify: true, ModeAuto: true,
}

var knownRisks = map[Risk]bool{RiskLow: true, RiskMedium: true, RiskHigh: true}

var knownLevels = map[ScopeLevel]bool{
	LevelGlobal: true, LevelWorkspace: true, LevelProject: true,
	LevelAgentProfile: true, LevelWorkItem: true, LevelRun: true,
}

var knownCreatedBy = map[CreatedBy]bool{
	CreatedByUser: true, CreatedByApprovalAllowAlways: true, CreatedByApprovalProposal: true,
}

var knownAgentRoles = map[string]bool{
	"planner": true, "builder": true, "reviewer": true, "security": true,
	"architect": true, "qa": true, "docs": true, "manager": true, "assistant": true,
}

var knownProviders = map[string]bool{
	"claude": true, "codex": true, "gemini": true, "opencode": true,
}
