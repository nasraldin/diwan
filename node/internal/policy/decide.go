package policy

import (
	"sort"
)

func refusalRisk(entry *ActionCatalogEntry, contextRisk *Risk) Risk {
	if entry == nil {
		return RiskHigh
	}
	r := entry.Risk
	if entry.OnDefaultBranch != nil {
		r = raise(r, &entry.OnDefaultBranch.Risk)
	}
	return raise(r, contextRisk)
}

func refuse(action any, code RefusalCode, messageKey string, issues []RefusalIssue, risk ...Risk) Decision {
	name := describeAction(action)
	known := CatalogEntry(name)
	var r Risk
	if len(risk) > 0 {
		r = risk[0]
	} else {
		r = refusalRisk(known, nil)
	}
	typed := false
	if known != nil {
		typed = known.RequiresTypedConfirmation
	}
	iss := issues
	if iss == nil {
		iss = []RefusalIssue{}
	}
	return Decision{
		Action: name, Mode: ModeOff, Risk: r, RuleID: nil, Scope: globalScope(), Lock: nil,
		RequireReview: []string{}, PerTaskUsd: nil, RequiresTypedConfirmation: typed,
		Chain: []ChainRow{},
		Refusal: &Refusal{
			Code: code, MessageKey: messageKey,
			Params: map[string]string{"action": name}, Issues: iss,
		},
	}
}

type candidate struct {
	rule    PolicyRule
	certain bool
	unsure  []Fact
	locked  bool
}

type ignored struct {
	candidate candidate
	status    RowStatus
}

type levelValue struct {
	mode      AutonomyMode
	locked    bool
	candidate *candidate
}

type baseline struct {
	mode   AutonomyMode
	locked bool
	risk   Risk
}

type resolution struct {
	values      map[ScopeLevel]levelValue
	effective   ScopeLevel
	lockedLevel *ScopeLevel
}

func pick(candidates []candidate) *candidate {
	var locked []candidate
	for _, c := range candidates {
		if c.locked {
			locked = append(locked, c)
		}
	}
	pool := candidates
	if len(locked) > 0 {
		pool = locked
	}
	if len(pool) == 0 {
		return nil
	}
	sort.SliceStable(pool, func(i, j int) bool {
		si := ModeStrictness[pool[i].rule.Mode]
		sj := ModeStrictness[pool[j].rule.Mode]
		if si != sj {
			return si > sj
		}
		return pool[i].rule.ID < pool[j].rule.ID
	})
	c := pool[0]
	return &c
}

func candidatesAt(level ScopeLevel, candidates []candidate) []candidate {
	var atLevel []candidate
	for _, c := range candidates {
		if c.rule.Scope.Level == level {
			atLevel = append(atLevel, c)
		}
	}
	return atLevel
}

func findLockedLevel(levels []ScopeLevel, values map[ScopeLevel]levelValue) *ScopeLevel {
	for _, level := range levels {
		if v, ok := values[level]; ok && v.locked {
			l := level
			return &l
		}
	}
	return nil
}

func findEffectiveLevel(levels []ScopeLevel, values map[ScopeLevel]levelValue, locked *ScopeLevel) ScopeLevel {
	if locked != nil {
		return *locked
	}
	for i := len(levels) - 1; i >= 0; i-- {
		if _, ok := values[levels[i]]; ok {
			return levels[i]
		}
	}
	return LevelGlobal
}

func resolve(levels []ScopeLevel, base baseline, candidates []candidate) resolution {
	values := map[ScopeLevel]levelValue{}
	for _, level := range levels {
		chosen := pick(candidatesAt(level, candidates))
		if chosen != nil {
			values[level] = levelValue{mode: chosen.rule.Mode, locked: chosen.locked, candidate: chosen}
		} else if level == LevelGlobal {
			values[level] = levelValue{mode: base.mode, locked: base.locked, candidate: nil}
		}
	}
	lockedLevel := findLockedLevel(levels, values)
	return resolution{
		values: values, effective: findEffectiveLevel(levels, values, lockedLevel), lockedLevel: lockedLevel,
	}
}

func contextLevels(context ActionContext) map[ScopeLevel]*string {
	present := map[ScopeLevel]*string{LevelGlobal: nil}
	ids := []struct {
		level ScopeLevel
		id    *string
	}{
		{LevelWorkspace, context.Scope.WorkspaceID},
		{LevelProject, context.Scope.ProjectID},
		{LevelAgentProfile, context.Scope.AgentProfileID},
		{LevelWorkItem, context.Scope.WorkItemID},
		{LevelRun, context.Scope.RunID},
	}
	for _, item := range ids {
		if item.id != nil {
			present[item.level] = item.id
		}
	}
	return present
}

func catalogBaseline(entry ActionCatalogEntry, context ActionContext) baseline {
	onDefault := context.IsDefaultBranch == nil || *context.IsDefaultBranch
	if onDefault && entry.OnDefaultBranch != nil {
		d := entry.OnDefaultBranch
		return baseline{mode: d.Mode, locked: d.LockedAtGlobal, risk: d.Risk}
	}
	return baseline{mode: entry.Mode, locked: entry.LockedAtGlobal, risk: entry.Risk}
}

func refEqual(a, b *string) bool {
	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

func placeCandidate(c candidate, keepsCatalogLock bool, base baseline, floor *AutonomyMode) (candidate, *ignored) {
	if floor != nil && ModeStrictness[c.rule.Mode] < ModeStrictness[*floor] {
		return candidate{}, &ignored{candidate: c, status: RowIgnoredFloor}
	}
	if keepsCatalogLock && ModeStrictness[c.rule.Mode] < ModeStrictness[base.mode] {
		return candidate{}, &ignored{candidate: c, status: RowIgnoredOwnerOnly}
	}
	return c, nil
}

func collectCandidates(
	action string,
	rules []PolicyRule,
	present map[ScopeLevel]*string,
	context ActionContext,
	risk Risk,
	base baseline,
	floor *AutonomyMode,
) (candidates []candidate, ignoredList []ignored) {
	for _, rule := range rules {
		if rule.Action != action {
			continue
		}
		ref, ok := present[rule.Scope.Level]
		if !ok || !refEqual(ref, rule.Scope.RefID) {
			continue
		}
		result := EvaluateConditions(rule.Conditions, context, risk)
		if result.Match == MatchNo {
			continue
		}
		global := rule.Scope.Level == LevelGlobal
		keepsCatalogLock := global && base.locked && rule.CreatedBy != CreatedByUser
		locked := rule.Locked || keepsCatalogLock || (floor != nil && global)
		c := candidate{rule: rule, certain: result.Match == MatchYes, unsure: result.Unsure, locked: locked}
		kept, skip := placeCandidate(c, keepsCatalogLock, base, floor)
		if skip != nil {
			ignoredList = append(ignoredList, *skip)
		} else {
			candidates = append(candidates, kept)
		}
	}
	return candidates, ignoredList
}

func effectiveStrictness(res resolution, base baseline) int {
	if v, ok := res.values[res.effective]; ok {
		return ModeStrictness[v.mode]
	}
	return ModeStrictness[base.mode]
}

func assumedMask(unsure []candidate, mask int) []candidate {
	var assumed []candidate
	for i := range unsure {
		if mask&(1<<i) != 0 {
			assumed = append(assumed, unsure[i])
		}
	}
	return assumed
}

func resolveStrictest(levels []ScopeLevel, base baseline, candidates []candidate) (resolution, bool) {
	var certain, unsure []candidate
	for _, c := range candidates {
		if c.certain {
			certain = append(certain, c)
		} else {
			unsure = append(unsure, c)
		}
	}
	sort.SliceStable(unsure, func(i, j int) bool { return unsure[i].rule.ID < unsure[j].rule.ID })
	if len(unsure) > MaxUnsureRules {
		return resolution{}, false
	}
	final := resolve(levels, base, certain)
	finalStrictness := effectiveStrictness(final, base)
	finalAssumed := 0
	for mask := 1; mask < 1<<len(unsure); mask++ {
		assumed := assumedMask(unsure, mask)
		option := resolve(levels, base, append(append([]candidate{}, certain...), assumed...))
		optionStrictness := effectiveStrictness(option, base)
		if optionStrictness > finalStrictness ||
			(optionStrictness == finalStrictness && len(assumed) < finalAssumed) {
			final, finalStrictness, finalAssumed = option, optionStrictness, len(assumed)
		}
	}
	return final, true
}

func levelIndex(level ScopeLevel) int {
	for i, l := range ScopeLevels {
		if l == level {
			return i
		}
	}
	return -1
}

func rowStatus(level ScopeLevel, value *levelValue, final resolution) RowStatus {
	if value == nil {
		return RowNone
	}
	if level == final.effective {
		return RowEffective
	}
	if final.lockedLevel != nil && levelIndex(level) > levelIndex(*final.lockedLevel) {
		return RowIgnoredLocked
	}
	return RowOverridden
}

func skippedAt(level ScopeLevel, ignoredList []ignored) []ignored {
	var skipped []ignored
	for _, item := range ignoredList {
		if item.candidate.rule.Scope.Level == level {
			skipped = append(skipped, item)
		}
	}
	sort.SliceStable(skipped, func(i, j int) bool {
		return skipped[i].candidate.rule.ID < skipped[j].candidate.rule.ID
	})
	return skipped
}

func valueRow(level ScopeLevel, value levelValue, has bool, status RowStatus, scopeOf func(ScopeLevel) Scope) ChainRow {
	var source *string
	var mode *AutonomyMode
	var ruleID *string
	locked := false
	assumedStr := []string{}
	if has {
		if value.candidate == nil {
			s := "catalog"
			source = &s
		} else {
			s := "rule"
			source = &s
			ruleID = &value.candidate.rule.ID
			if !value.candidate.certain {
				assumedStr = make([]string, len(value.candidate.unsure))
				for i, f := range value.candidate.unsure {
					assumedStr[i] = string(f)
				}
			}
		}
		mode = &value.mode
		locked = value.locked
	}
	return ChainRow{
		Scope: scopeOf(level), Mode: mode, RuleID: ruleID, Locked: locked,
		Source: source, Status: status, Assumed: assumedStr,
	}
}

func ignoredRow(level ScopeLevel, item ignored, scopeOf func(ScopeLevel) Scope) ChainRow {
	mode := item.candidate.rule.Mode
	id := item.candidate.rule.ID
	src := "rule"
	return ChainRow{
		Scope: scopeOf(level), Mode: &mode, RuleID: &id,
		Locked: item.candidate.rule.Locked, Source: &src,
		Status: item.status, Assumed: []string{},
	}
}

func buildChain(
	levels []ScopeLevel,
	final resolution,
	ignoredList []ignored,
	scopeOf func(ScopeLevel) Scope,
) []ChainRow {
	var chain []ChainRow
	for _, level := range levels {
		value, has := final.values[level]
		var valuePtr *levelValue
		if has {
			valuePtr = &value
		}
		status := rowStatus(level, valuePtr, final)
		skipped := skippedAt(level, ignoredList)
		if has || len(skipped) == 0 {
			chain = append(chain, valueRow(level, value, has, status, scopeOf))
		}
		for _, item := range skipped {
			chain = append(chain, ignoredRow(level, item, scopeOf))
		}
	}
	return chain
}

func buildLock(final resolution, scopeOf func(ScopeLevel) Scope, timeZone string) *Lock {
	if final.lockedLevel == nil {
		return nil
	}
	var lockingRule *PolicyRule
	if v, ok := final.values[*final.lockedLevel]; ok && v.candidate != nil {
		if v.candidate.rule.Locked {
			r := v.candidate.rule
			lockingRule = &r
		}
	}
	if lockingRule == nil {
		return &Lock{
			Scope: scopeOf(*final.lockedLevel), Source: "catalog",
			RuleID: nil, LockedAt: nil, LockedOn: nil,
		}
	}
	lockedOn, _ := LocalDate(lockingRule.CreatedAt, timeZone)
	return &Lock{
		Scope: scopeOf(*final.lockedLevel), Source: "rule",
		RuleID: &lockingRule.ID, LockedAt: &lockingRule.CreatedAt, LockedOn: &lockedOn,
	}
}

func evaluate(entry ActionCatalogEntry, context ActionContext, rules []PolicyRule) Decision {
	action := entry.ID
	base := catalogBaseline(entry, context)
	risk := raise(base.risk, context.Risk)
	floor := entry.MinimumMode
	// A merge with no reliable branch evidence has the protected branch floor.
	if entry.OnDefaultBranch != nil && (context.IsDefaultBranch == nil || *context.IsDefaultBranch) {
		floor = &entry.OnDefaultBranch.Mode
	}
	present := contextLevels(context)
	var levels []ScopeLevel
	for _, level := range ScopeLevels {
		if _, ok := present[level]; ok {
			levels = append(levels, level)
		}
	}
	candidates, ignoredList := collectCandidates(action, rules, present, context, risk, base, floor)
	final, ok := resolveStrictest(levels, base, candidates)
	if !ok {
		return refuse(entry.ID, RefusalUndecidable, "policy.refusal.undecidable", nil, risk)
	}
	effectiveValue, has := final.values[final.effective]
	if !has {
		effectiveValue = levelValue{mode: base.mode, locked: base.locked, candidate: nil}
	}
	scopeOf := func(level ScopeLevel) Scope {
		return Scope{Level: level, RefID: present[level]}
	}
	chain := buildChain(levels, final, ignoredList, scopeOf)
	lock := buildLock(final, scopeOf, context.TimeZone)
	var ruleID *string
	requireReview := []string{}
	var perTaskUsd *float64
	if effectiveValue.candidate != nil {
		ruleID = &effectiveValue.candidate.rule.ID
		requireReview = effectiveValue.candidate.rule.RequireReview
		if requireReview == nil {
			requireReview = []string{}
		}
		perTaskUsd = effectiveValue.candidate.rule.PerTaskUsd
	}
	return Decision{
		Action: action, Mode: effectiveValue.mode, Risk: risk, RuleID: ruleID,
		Scope: scopeOf(final.effective), Lock: lock, RequireReview: requireReview,
		PerTaskUsd: perTaskUsd, RequiresTypedConfirmation: entry.RequiresTypedConfirmation,
		Chain: chain, Refusal: nil,
	}
}

// Decide decides the mode of one action (docs/07 §2–§6). Pure, total and deterministic.
// Invalid input yields Off with a typed refusal instead of an error.
func Decide(action, context, rules any) Decision {
	actionID, ok := parseActionID(action)
	if !ok {
		return refuse(action, RefusalUnknownAction, "policy.refusal.unknownAction", nil)
	}
	ctx, ctxIssues := parseContext(context)
	if len(ctxIssues) > 0 {
		issues := make([]RefusalIssue, len(ctxIssues))
		for i, iss := range ctxIssues {
			issues[i] = RefusalIssue{Path: iss.path, MessageKey: iss.messageKey}
		}
		return refuse(action, RefusalInvalidContext, "policy.refusal.invalidContext", issues,
			refusalRisk(CatalogEntry(actionID), readableRisk(context)))
	}
	entry := CatalogEntry(actionID)
	if entry == nil {
		return refuse(action, RefusalUnknownAction, "policy.refusal.unknownAction", nil)
	}
	parsedRules, ruleIssues := parseRules(rules)
	if len(ruleIssues) > 0 {
		issues := make([]RefusalIssue, len(ruleIssues))
		for i, iss := range ruleIssues {
			issues[i] = RefusalIssue{Path: iss.path, MessageKey: iss.messageKey}
		}
		base := catalogBaseline(*entry, ctx)
		return refuse(action, RefusalInvalidPolicy, "policy.refusal.invalidPolicy", issues,
			raise(base.risk, ctx.Risk))
	}
	return evaluate(*entry, ctx, parsedRules)
}
