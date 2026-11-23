package claudecode

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"node/internal/adapters"
)

const workdir = "/runs/DIW-1-x"

type object = map[string]any

func msg(t *testing.T, value any) []byte {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func initMessage(apiKeySource string) object {
	return object{"type": "system", "subtype": "init", "session_id": "s", "claude_code_version": "2.1.319", "apiKeySource": apiKeySource}
}

type modelTotals struct{ in, out, read, write, cost float64 }

func result(usage map[string]modelTotals, extra object) object {
	models := object{}
	for model, u := range usage {
		models[model] = object{
			"inputTokens":              u.in,
			"outputTokens":             u.out,
			"cacheReadInputTokens":     u.read,
			"cacheCreationInputTokens": u.write,
			"costUSD":                  u.cost,
		}
	}
	message := object{"type": "result", "subtype": "success", "is_error": false, "result": "done", "modelUsage": models}
	for key, value := range extra {
		message[key] = value
	}
	return message
}

func events(effects []Effect) []adapters.Event {
	var out []adapters.Event
	for _, effect := range effects {
		if emit, ok := effect.(EmitEffect); ok {
			out = append(out, emit.Event)
		}
	}
	return out
}

func expectEqual(t *testing.T, got, want any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("\n got %#v\nwant %#v", got, want)
	}
}

func price(value float64) *float64 { return &value }

func newTranslator(roots ...string) *Translator {
	if len(roots) == 0 {
		roots = []string{workdir}
	}
	return NewTranslator(roots...)
}

func TestUsageIsReportedSincetheOtherResultSummedOverModels(t *testing.T) {
	tr := newTranslator()
	tr.Handle(msg(t, initMessage("none")))
	first := events(tr.Handle(msg(t, result(map[string]modelTotals{"a": {10, 5, 100, 50, 0.5}}, nil))))
	expectEqual(t, first, []adapters.Event{adapters.Usage{InputTokens: 10, OutputTokens: 5, CacheTokens: 150, CostUSD: price(0.5)}})
	// Cumulative totals: a second turn with a second model.
	second := events(tr.Handle(msg(t, result(map[string]modelTotals{"a": {12, 9, 100, 50, 0.75}, "b": {3, 1, 0, 0, 0.25}}, nil))))
	expectEqual(t, second, []adapters.Event{adapters.Usage{InputTokens: 5, OutputTokens: 5, CacheTokens: 0, CostUSD: price(0.5)}})
}

func TestUsageNothingForAResultWithoutNewUsageAndStartsOverAfterAReset(t *testing.T) {
	tr := newTranslator()
	usage := map[string]modelTotals{"a": {10, 5, 0, 0, 0.1}}
	tr.Handle(msg(t, result(usage, nil)))
	expectEqual(t, events(tr.Handle(msg(t, result(usage, nil)))), []adapters.Event(nil))
	reset := events(tr.Handle(msg(t, result(map[string]modelTotals{"a": {2, 1, 0, 0, 0.01}}, nil))))
	expectEqual(t, reset, []adapters.Event{adapters.Usage{InputTokens: 2, OutputTokens: 1, CostUSD: price(0.01)}})
}

func TestUsageIsExactOnlyWhenAnAPIKeyPaysForIt(t *testing.T) {
	tr := newTranslator()
	tr.Handle(msg(t, initMessage("ANTHROPIC_API_KEY")))
	got := events(tr.Handle(msg(t, result(map[string]modelTotals{"a": {1, 1, 0, 0, 0.01}}, nil))))
	expectEqual(t, got, []adapters.Event{adapters.Usage{InputTokens: 1, OutputTokens: 1, CostUSD: price(0.01), Exact: true}})
}

func limitResult(extra object) object {
	merged := object{"is_error": true, "result": "You've hit your session limit · resets 3:45pm"}
	for key, value := range extra {
		merged[key] = value
	}
	return result(nil, merged)
}

func TestARejectedRateLimitEventAndAFailedResultMakeRateLimitedWithTheResetTime(t *testing.T) {
	tr := newTranslator()
	expectEqual(t, tr.Handle(msg(t, object{"type": "rate_limit_event", "rate_limit_info": object{"status": "rejected", "resetsAt": 1_794_199_200}})), []Effect(nil))
	reset := "2026-11-09T04:40:00.000Z"
	expectEqual(t, tr.Handle(msg(t, limitResult(nil))), []Effect{
		EmitEffect{adapters.RateLimited{ResetAt: &reset}},
		RateLimitedEffect{},
		TurnEndedEffect{},
	})
}

func TestA429WithoutALimitEventIsRateLimitedWithNoResetTime(t *testing.T) {
	tr := newTranslator()
	got := events(tr.Handle(msg(t, limitResult(object{"api_error_status": 429}))))
	expectEqual(t, got, []adapters.Event{adapters.RateLimited{}})
}

func TestAnAssistantRateLimitErrorCountsAsTheLimitToo(t *testing.T) {
	tr := newTranslator()
	expectEqual(t, tr.Handle(msg(t, object{
		"type":    "assistant",
		"message": object{"content": []object{{"type": "text", "text": "You've hit your session limit"}}},
		"error":   "rate_limit",
	})), []Effect(nil))
	expectEqual(t, events(tr.Handle(msg(t, limitResult(nil)))), []adapters.Event{adapters.RateLimited{}})
}

func TestAllowedAndAllowedWarningLimitEventsAreNotLimits(t *testing.T) {
	tr := newTranslator()
	tr.Handle(msg(t, object{"type": "rate_limit_event", "rate_limit_info": object{"status": "allowed_warning", "resetsAt": 1}}))
	expectEqual(t, tr.Handle(msg(t, result(nil, nil))), []Effect{TurnEndedEffect{}})
}

func TestASignedOutErrorIsANonRetryableFailureWithClaudesReason(t *testing.T) {
	tr := newTranslator()
	tr.Handle(msg(t, object{
		"type":    "assistant",
		"message": object{"content": []object{{"type": "text", "text": "Not logged in · Please run /login"}}},
		"error":   "authentication_failed",
	}))
	got := tr.Handle(msg(t, result(nil, object{"is_error": true, "result": "Not logged in · Please run /login"})))
	expectEqual(t, got, []Effect{TurnEndedEffect{Failure: &Failure{Message: "Claude Code stopped with an error: Not logged in · Please run /login"}}})
}

func TestAnErrorResultWithoutTextNamesItsErrorsAndIsRetryable(t *testing.T) {
	tr := newTranslator()
	got := tr.Handle(msg(t, object{
		"type": "result", "subtype": "error_max_turns", "is_error": true,
		"errors": []string{"Reached maximum number of turns (3)"}, "modelUsage": object{},
	}))
	expectEqual(t, got, []Effect{TurnEndedEffect{Failure: &Failure{Message: "Claude Code stopped with an error: Reached maximum number of turns (3)", Retryable: true}}})
}

func TestAnErrorResultWithNeitherTextNorErrorsNamesItsTerminalReasonOrSubtype(t *testing.T) {
	tr := newTranslator()
	reason := tr.Handle(msg(t, object{"type": "result", "subtype": "error_during_execution", "is_error": true, "terminal_reason": "aborted"}))
	expectEqual(t, reason, []Effect{TurnEndedEffect{Failure: &Failure{Message: "Claude Code stopped with an error: aborted", Retryable: true}}})
	subtype := tr.Handle(msg(t, object{"type": "result", "subtype": "error_during_execution", "is_error": true}))
	expectEqual(t, subtype, []Effect{TurnEndedEffect{Failure: &Failure{Message: "Claude Code stopped with an error: error_during_execution", Retryable: true}}})
}

func TestAResultItCantReadStillEndsTheTurnAsARetryableFailure(t *testing.T) {
	tr := newTranslator()
	got := tr.Handle(msg(t, object{"type": "result", "subtype": 42}))
	if len(got) != 1 {
		t.Fatalf("got %#v", got)
	}
	ended, ok := got[0].(TurnEndedEffect)
	if !ok || ended.Failure == nil || !ended.Failure.Retryable || !strings.Contains(ended.Failure.Message, "couldn’t read") {
		t.Fatalf("got %#v", got[0])
	}
	// A negative count is not a usage report either.
	negative := tr.Handle(msg(t, object{"type": "result", "subtype": "success", "is_error": false, "modelUsage": object{"a": object{"outputTokens": -1}}}))
	if ended, ok := negative[0].(TurnEndedEffect); !ok || ended.Failure == nil {
		t.Fatalf("got %#v", negative)
	}
}

func TestMissingUsageFieldsCountAsZero(t *testing.T) {
	tr := newTranslator()
	got := events(tr.Handle(msg(t, object{"type": "result", "subtype": "success", "is_error": false, "modelUsage": object{"a": object{"outputTokens": 3}}})))
	expectEqual(t, got, []adapters.Event{adapters.Usage{OutputTokens: 3, CostUSD: price(0)}})
}

func toolUseMessage(id, name string, input object) object {
	return object{"type": "assistant", "message": object{"content": []object{{"type": "tool_use", "id": id, "name": name, "input": input}}}}
}

func toolResultMessage(id string, output any, isError bool) object {
	return object{
		"type":            "user",
		"message":         object{"content": []object{{"type": "tool_result", "tool_use_id": id, "is_error": isError, "content": ""}}},
		"tool_use_result": output,
	}
}

func TestABashCallThatRanIsACommandOneThatWasDeniedIsNot(t *testing.T) {
	tr := newTranslator()
	expectEqual(t, events(tr.Handle(msg(t, toolUseMessage("1", "Bash", object{"command": "pnpm test"})))), []adapters.Event{adapters.ToolCall{Tool: "Bash", Summary: "pnpm test"}})
	ran := events(tr.Handle(msg(t, toolResultMessage("1", object{"stdout": "ok", "stderr": "", "interrupted": false}, false))))
	expectEqual(t, ran, []adapters.Event{adapters.Command{Command: "pnpm test"}})
	tr.Handle(msg(t, toolUseMessage("2", "Bash", object{"command": "rm -rf /", "description": "Remove everything"})))
	denial := tr.Handle(msg(t, object{
		"type": "control_request", "request_id": "r1",
		"request": object{"subtype": "can_use_tool", "tool_name": "Bash", "input": object{}, "tool_use_id": "2"},
	}))
	expectEqual(t, denial, []Effect{DenyEffect{RequestID: "r1", ToolUseID: "2", Message: PermissionDeniedMessage}})
	expectEqual(t, events(tr.Handle(msg(t, toolResultMessage("2", "Error: denied", true)))), []adapters.Event(nil))
}

func TestACallClaudeCodeDeniedOnItsOwnIsNotACommandEither(t *testing.T) {
	tr := newTranslator()
	tr.Handle(msg(t, toolUseMessage("3", "Bash", object{"command": "curl example.com"})))
	tr.Handle(msg(t, object{"type": "system", "subtype": "permission_denied", "tool_use_id": "3", "tool_name": "Bash"}))
	expectEqual(t, events(tr.Handle(msg(t, toolResultMessage("3", "Error: denied", true)))), []adapters.Event(nil))
}

func TestWriteAndEditResultsAreFileChangesRelativeToTheWorktree(t *testing.T) {
	tr := newTranslator(workdir, "/private/runs/DIW-1-x")
	tr.Handle(msg(t, toolUseMessage("w", "Write", object{"file_path": workdir + "/src/a.ts", "content": "x"})))
	written := events(tr.Handle(msg(t, toolResultMessage("w", object{"type": "create", "filePath": workdir + "/src/a.ts"}, false))))
	expectEqual(t, written, []adapters.Event{adapters.FileChanged{Path: "src/a.ts", Change: "added"}})
	tr.Handle(msg(t, toolUseMessage("e", "Edit", object{"file_path": "/private/runs/DIW-1-x/b.ts"})))
	edited := events(tr.Handle(msg(t, toolResultMessage("e", object{"filePath": "/private/runs/DIW-1-x/b.ts", "oldString": "a"}, false))))
	expectEqual(t, edited, []adapters.Event{adapters.FileChanged{Path: "b.ts", Change: "modified"}})
	tr.Handle(msg(t, toolUseMessage("f", "Edit", object{"file_path": workdir + "/c.ts"})))
	expectEqual(t, events(tr.Handle(msg(t, toolResultMessage("f", "Error: string not found", true)))), []adapters.Event(nil))
	// A result without a path falls back to the call's own.
	tr.Handle(msg(t, toolUseMessage("n", "NotebookEdit", object{"notebook_path": workdir + "/n.ipynb"})))
	notebook := events(tr.Handle(msg(t, toolResultMessage("n", "done", false))))
	expectEqual(t, notebook, []adapters.Event{adapters.FileChanged{Path: "n.ipynb", Change: "modified"}})
	// A path outside the worktree stays as it is.
	tr.Handle(msg(t, toolUseMessage("o", "Write", object{"file_path": "/etc/hosts"})))
	outside := events(tr.Handle(msg(t, toolResultMessage("o", object{"type": "update", "filePath": "/etc/hosts"}, false))))
	expectEqual(t, outside, []adapters.Event{adapters.FileChanged{Path: "/etc/hosts", Change: "modified"}})
}

func TestToolCallsAreSummarisedFromTheirInputFallingBackToTheToolName(t *testing.T) {
	tr := newTranslator()
	summary := func(name string, input object) string {
		got := events(tr.Handle(msg(t, toolUseMessage(name, name, input))))
		if len(got) != 1 {
			t.Fatalf("%s: got %#v", name, got)
		}
		return got[0].(adapters.ToolCall).Summary
	}
	for _, c := range []struct {
		name  string
		input object
		want  string
	}{
		{"Read", object{"file_path": workdir + "/README.md"}, "README.md"},
		{"Grep", object{"pattern": "TODO"}, "TODO"},
		{"Task", object{"description": "Explore the repo", "prompt": "…"}, "Explore the repo"},
		{"Bash", object{"command": " ls ", "description": " "}, "ls"},
		{"TodoWrite", object{"todos": []any{}}, "TodoWrite"},
	} {
		if got := summary(c.name, c.input); got != c.want {
			t.Errorf("%s: summary %q, want %q", c.name, got, c.want)
		}
	}
}

func TestThinkingEmptyTextAPIErrorTextAndMessagesItDoesntKnowAreSkipped(t *testing.T) {
	tr := newTranslator()
	expectEqual(t, tr.Handle(msg(t, object{"type": "assistant", "message": object{"content": []object{
		{"type": "thinking", "thinking": ""},
		{"type": "text", "text": "  "},
	}}})), []Effect(nil))
	for _, raw := range []string{`{"type":"stream_event","event":{}}`, `{"type":"assistant"}`, `null`, `"text"`, `[1]`, ``, `not json`, `{"type":5}`} {
		if got := tr.Handle([]byte(raw)); got != nil {
			t.Errorf("%s: got %#v", raw, got)
		}
	}
	// A block without a type makes the whole message invalid.
	got := tr.Handle(msg(t, object{"type": "assistant", "message": object{"content": []object{{"type": "text", "text": "kept?"}, {"text": "no type"}}}}))
	expectEqual(t, got, []Effect(nil))
}

func TestAssistantTextIsActivity(t *testing.T) {
	tr := newTranslator()
	got := events(tr.Handle(msg(t, object{"type": "assistant", "message": object{"content": []object{{"type": "text", "text": "  Step 1 is done.  "}}}})))
	expectEqual(t, got, []adapters.Event{adapters.Activity{Summary: "Step 1 is done."}})
}

var drinks = object{"questions": []object{{
	"question": "Do you prefer tea or coffee?",
	"header":   "Drink",
	"options": []object{
		{"label": "Tea", "description": "Tea"},
		{"label": "Coffee", "description": "Strong and black"},
	},
	"multiSelect": false,
}}}

func parseAsk(t *testing.T, input object) PendingQuestion {
	t.Helper()
	raw, ok := decode[map[string]json.RawMessage](msg(t, input))
	if !ok {
		t.Fatal("not an object")
	}
	ask, ok := parseAskInput(msg(t, input))
	if !ok {
		t.Fatalf("not a valid question input: %v", input)
	}
	return PendingQuestion{Input: ask, Raw: raw}
}

func TestAnAskUserQuestionRequestIsAQuestionWithAFreshIDOtherRequestsAreDenied(t *testing.T) {
	tr := newTranslator()
	effects := tr.Handle(msg(t, object{
		"type": "control_request", "request_id": "q1",
		"request": object{"subtype": "can_use_tool", "tool_name": "AskUserQuestion", "input": drinks, "tool_use_id": "t1"},
	}))
	if len(effects) != 2 {
		t.Fatalf("got %#v", effects)
	}
	emitted, ok := effects[0].(EmitEffect)
	if !ok {
		t.Fatalf("got %#v", effects[0])
	}
	question, ok := emitted.Event.(adapters.Question)
	if !ok || question.Text != "Do you prefer tea or coffee?\n1. Tea\n2. Coffee — Strong and black" {
		t.Fatalf("got %#v", emitted.Event)
	}
	ask, ok := effects[1].(AskEffect)
	if !ok || ask.Question.RequestID != "q1" || ask.Question.ToolUseID != "t1" || ask.Question.QuestionID != question.QuestionID || question.QuestionID == "" {
		t.Fatalf("got %#v", effects[1])
	}
	other := tr.Handle(msg(t, object{
		"type": "control_request", "request_id": "q2",
		"request": object{"subtype": "can_use_tool", "tool_name": "AskUserQuestion", "input": object{"questions": []any{}}},
	}))
	expectEqual(t, other, []Effect{DenyEffect{RequestID: "q2", Message: PermissionDeniedMessage}})
	expectEqual(t, tr.Handle(msg(t, object{"type": "control_request", "request_id": "x", "request": object{"subtype": "hook_callback"}})), []Effect(nil))
	expectEqual(t, tr.Handle(msg(t, object{"type": "control_cancel_request", "request_id": "q1"})), []Effect{WithdrawnEffect{RequestID: "q1"}})
}

func TestQuestionTextListsEveryQuestionWithItsNumberedOptions(t *testing.T) {
	more := object{"questions": []object{
		drinks["questions"].([]object)[0],
		{"question": "Milk?", "options": []object{{"label": "Yes"}, {"label": "No", "description": ""}}},
	}}
	want := "Do you prefer tea or coffee?\n1. Tea\n2. Coffee — Strong and black\n\nMilk?\n1. Yes\n2. No"
	if got := QuestionText(parseAsk(t, more).Input); got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func answered(t *testing.T, question PendingQuestion, answer string) object {
	t.Helper()
	data, err := json.Marshal(AnswerInput(question, answer))
	if err != nil {
		t.Fatal(err)
	}
	var out object
	if err := json.Unmarshal(data, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func with(input object, key string, value any) object {
	out := object{}
	for k, v := range input {
		out[k] = v
	}
	out[key] = value
	// As the answer is read back from JSON.
	data, _ := json.Marshal(out)
	var normal object
	_ = json.Unmarshal(data, &normal)
	return normal
}

func TestAnAnswerIsMappedToTheQuestionTextAsIsOrOptionNumbersToTheirLabels(t *testing.T) {
	question := parseAsk(t, drinks)
	for answer, want := range map[string]string{
		" Green tea ": "Green tea",
		"2":           "Coffee",
		"1, 2":        "Tea, Coffee",
		"7":           "7",
		"0":           "0",
	} {
		expectEqual(t, answered(t, question, answer), with(drinks, "answers", object{"Do you prefer tea or coffee?": want}))
	}
}

func TestSeveralQuestionsAreAnsweredWithOneFreeReply(t *testing.T) {
	two := object{"questions": []object{drinks["questions"].([]object)[0], {"question": "Milk?", "options": []object{}}}}
	expectEqual(t, answered(t, parseAsk(t, two), "Tea, with milk"), with(two, "response", "Tea, with milk"))
}

func TestFieldsClaudeAddedToAQuestionComeBackWithTheAnswer(t *testing.T) {
	input := object{"questions": drinks["questions"], "metadata": object{"source": "future"}}
	got := answered(t, parseAsk(t, input), "Tea")
	expectEqual(t, got["metadata"], object{"source": "future"})
}

func TestIsoTimeIsMillisecondsInUTC(t *testing.T) {
	for seconds, want := range map[float64]string{0: "1970-01-01T00:00:00.000Z", 1_794_199_200.5: "2026-11-09T04:40:00.500Z"} {
		if got := isoTime(seconds); got == nil || *got != want {
			t.Errorf("isoTime(%v) = %v, want %s", seconds, got, want)
		}
	}
	if got := isoTime(1e30); got != nil {
		t.Errorf("isoTime(1e30) = %s, want none", *got)
	}
}
