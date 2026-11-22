package policy

import "fmt"

const (
	workspaceID  = "00000000-0000-4000-8000-0000000000a1"
	projectID    = "00000000-0000-4000-8000-0000000000b1"
	otherProject = "00000000-0000-4000-8000-0000000000b2"
	profileID    = "00000000-0000-4000-8000-0000000000c1"
	workItemID   = "00000000-0000-4000-8000-0000000000d1"
	runID        = "00000000-0000-4000-8000-0000000000e1"
)

var refIDs = map[ScopeLevel]*string{
	LevelGlobal: nil, LevelWorkspace: ptr(workspaceID), LevelProject: ptr(projectID),
	LevelAgentProfile: ptr(profileID), LevelWorkItem: ptr(workItemID), LevelRun: ptr(runID),
}

var ruleCounter int

func fullContext(facts map[string]any) map[string]any {
	ctx := map[string]any{
		"scope": map[string]any{
			"workspaceId": workspaceID, "projectId": projectID,
			"agentProfileId": profileID, "workItemId": workItemID, "runId": runID,
		},
		"now": "2026-11-09T10:00:00Z", "timeZone": "Asia/Dubai",
	}
	for k, v := range facts {
		ctx[k] = v
	}
	return ctx
}

func projectContext(facts map[string]any) map[string]any {
	ctx := map[string]any{
		"scope": map[string]any{"workspaceId": workspaceID, "projectId": projectID},
		"now":   "2026-11-09T10:00:00Z", "timeZone": "Asia/Dubai",
	}
	for k, v := range facts {
		ctx[k] = v
	}
	return ctx
}

func rule(action string, level ScopeLevel, mode AutonomyMode, opts ...map[string]any) map[string]any {
	ruleCounter++
	id := fmt.Sprintf("00000000-0000-4000-9000-%012x", ruleCounter)
	ref := refIDs[level]
	var refVal any
	if ref != nil {
		refVal = *ref
	}
	r := map[string]any{
		"id": id, "scope": map[string]any{"level": string(level), "refId": refVal},
		"action": action, "conditions": map[string]any{}, "mode": string(mode),
		"requireReview": []any{}, "perTaskUsd": nil, "locked": false, "version": 1,
		"createdBy": "user", "createdAt": "2026-10-29T08:00:00Z",
	}
	if len(opts) > 0 {
		for k, v := range opts[0] {
			switch k {
			case "id", "locked", "conditions", "createdBy", "createdAt", "requireReview", "perTaskUsd":
				r[k] = v
			case "refId":
				r["scope"].(map[string]any)["refId"] = v
			}
		}
	}
	return r
}

func resetRuleCounter() { ruleCounter = 0 }
