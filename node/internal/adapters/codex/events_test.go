package codex_test

import (
	"encoding/json"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"node/internal/adapters"
	"node/internal/adapters/codex"
)

const workdir = "/home/owner/project/worktrees/codex-adapter"

type object = map[string]any

// mapAll maps events that must all be Codex events.
func mapAll(t *testing.T, lines ...object) (*codex.TurnMapper, []adapters.Event) {
	t.Helper()
	mapper := codex.NewTurnMapper([]string{workdir}, nil)
	var events []adapters.Event
	for _, line := range lines {
		data, err := json.Marshal(line)
		if err != nil {
			t.Fatal(err)
		}
		event, ok := codex.ParseLine(string(data))
		if !ok {
			t.Fatalf("not a Codex event: %s", data)
		}
		events = append(events, mapper.Map(event)...)
	}
	return mapper, events
}

func item(id, kind string, fields object) object {
	fields["id"], fields["type"] = id, kind
	return fields
}

func completed(it object) object { return object{"type": "item.completed", "item": it} }

func activity(summary string) adapters.Event { return adapters.Activity{Summary: summary} }

func TestParseLineParsesEveryLineOfEveryRealTranscript(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("fixtures", codex.SupportedVersion, "*.jsonl"))
	if err != nil || len(files) < 3 {
		t.Fatalf("%d transcripts: %v", len(files), err)
	}
	for _, file := range files {
		text := readFile(t, filepath.Dir(file), filepath.Base(file))
		for _, line := range strings.Split(string(text), "\n") {
			if line == "" {
				continue
			}
			if _, ok := codex.ParseLine(line); !ok {
				t.Errorf("%s: %.120s", file, line)
			}
		}
	}
}

func TestParseLineSkipsWhatItDoesNotKnowInsteadOfFailing(t *testing.T) {
	for _, line := range []string{
		"not json",
		`{"type":"thread.archived"}`,
		`{"type":"turn.completed"}`,
		`{"type":"turn.completed","usage":{"input_tokens":-1,"cached_input_tokens":0,"output_tokens":0}}`,
		`{"type":"thread.started","thread_id":""}`,
		`{"type":"turn.failed"}`,
		`{"type":"item.completed"}`,
		`{"type":"item.completed","item":{"id":"x"}}`,
		`{"type":"error"}`,
		`[]`,
		`{"type":7}`,
	} {
		if event, ok := codex.ParseLine(line); ok {
			t.Errorf("ParseLine(%s) = %+v; want it skipped", line, event)
		}
	}
	_, events := mapAll(t, completed(item("item_9", "hologram", object{"beam": 1})))
	check(t, events, []adapters.Event(nil))
}

func TestParseLineIgnoresFieldsItDoesNotDeclare(t *testing.T) {
	event, ok := codex.ParseLine(`{"type":"turn.completed","extra":[1],"usage":{"input_tokens":5,"cached_input_tokens":2,"output_tokens":1,"future":{"a":1}}}`)
	if !ok || event.Usage != (codex.Usage{InputTokens: 5, CachedInputTokens: 2, OutputTokens: 1}) {
		t.Fatalf("got %+v, %v", event, ok)
	}
}

func TestTurnMapperSkipsAnItemThatLacksAFieldTheAdapterReads(t *testing.T) {
	_, events := mapAll(t,
		completed(item("a", "command_execution", object{"status": "completed"})),
		completed(item("b", "file_change", object{"changes": []object{{"path": "a", "kind": "rename"}}, "status": "completed"})),
		completed(item("c", "mcp_tool_call", object{"server": "s", "tool": "t"})),
		completed(item("d", "web_search", object{})),
		completed(item("e", "todo_list", object{"items": []object{{"text": "x"}}})),
	)
	check(t, events, []adapters.Event(nil))
}

func TestTurnMapperMapsCommandsFileChangesAndToolsAndHoldsBackTheLastMessageAsTheFinalAnswer(t *testing.T) {
	todo := item("item_7", "todo_list", object{"items": []object{
		{"text": "Write the test", "completed": true},
		{"text": "Fix the bug", "completed": false},
	}})
	mapper, events := mapAll(t,
		object{"type": "thread.started", "thread_id": "019a0000-0000-7000-8000-000000000001"},
		object{"type": "turn.started"},
		completed(item("item_0", "reasoning", object{"text": "**Reading the tests**\n\nI look at…"})),
		completed(item("item_1", "agent_message", object{"text": "I'll check the tests first."})),
		object{"type": "item.started", "item": item("item_2", "command_execution", object{"command": "/bin/zsh -lc 'pnpm test'", "aggregated_output": "", "status": "in_progress"})},
		completed(item("item_2", "command_execution", object{"command": "/bin/zsh -lc 'pnpm test'", "aggregated_output": "ok", "exit_code": 0, "status": "completed"})),
		completed(item("item_3", "file_change", object{"changes": []object{
			{"path": workdir + "/src/a.ts", "kind": "update"},
			{"path": workdir + "/src/b.ts", "kind": "add"},
			{"path": "/etc/hosts", "kind": "delete"},
		}, "status": "completed"})),
		completed(item("item_4", "mcp_tool_call", object{"server": "github", "tool": "get_issue", "arguments": object{}, "status": "failed", "error": object{"message": "not found"}})),
		completed(item("item_5", "web_search", object{"query": "zod 4 loose object", "action": object{"type": "search"}})),
		completed(item("item_6", "collab_tool_call", object{"tool": "spawn_agent", "sender_thread_id": "a", "receiver_thread_ids": []string{}, "prompt": nil, "agents_states": object{}, "status": "completed"})),
		object{"type": "item.updated", "item": todo},
		object{"type": "item.updated", "item": todo},
		completed(item("item_8", "error", object{"message": "model rerouted: a -> b"})),
		object{"type": "error", "message": "Reconnecting... 1/5 (stream disconnected)"},
		completed(item("item_9", "agent_message", object{"text": `{"status":"done","message":"Fixed it."}`})),
		object{"type": "turn.completed", "usage": object{
			"input_tokens": 1200, "cached_input_tokens": 1000, "cache_write_input_tokens": 0,
			"output_tokens": 80, "reasoning_output_tokens": 30,
		}},
	)
	check(t, events, []adapters.Event{
		activity("Reading the tests"),
		activity("I'll check the tests first."),
		activity("Running /bin/zsh -lc 'pnpm test'"),
		adapters.Command{Command: "/bin/zsh -lc 'pnpm test'", ExitCode: intPtr(0)},
		adapters.FileChanged{Path: "src/a.ts", Change: "modified"},
		adapters.FileChanged{Path: "src/b.ts", Change: "added"},
		adapters.FileChanged{Path: "/etc/hosts", Change: "deleted"},
		adapters.ToolCall{Tool: "github.get_issue", Summary: "github.get_issue failed: not found"},
		adapters.ToolCall{Tool: "web_search", Summary: "Searched the web: zod 4 loose object"},
		adapters.ToolCall{Tool: "spawn_agent", Summary: "Started a sub-agent"},
		activity("Plan: 1 of 2 steps done; next: Fix the bug"),
	})
	check(t, mapper.ThreadID, "019a0000-0000-7000-8000-000000000001")
	if mapper.LastError == nil || *mapper.LastError != "Reconnecting... 1/5 (stream disconnected)" {
		t.Fatalf("the last error is %v", mapper.LastError)
	}
	final := `{"status":"done","message":"Fixed it."}`
	check(t, mapper.End, &codex.TurnEnd{FinalMessage: &final})
	check(t, codex.UsageEvent(*mapper.Usage), adapters.Usage{InputTokens: 200, OutputTokens: 80, CacheTokens: 1000})
}

func TestTurnMapperAFailedTurnKeepsItsMessageAndReportsTheInterimAnswerAsActivity(t *testing.T) {
	mapper, events := mapAll(t,
		completed(item("item_0", "agent_message", object{"text": "Starting."})),
		object{"type": "turn.failed", "error": object{"message": "boom"}},
	)
	check(t, events, []adapters.Event{activity("Starting.")})
	check(t, mapper.End, &codex.TurnEnd{Failed: true, Message: "boom"})
}

func TestTurnMapperReportsAPatchThatCouldNotBeAppliedAndSkipsEmptyText(t *testing.T) {
	_, events := mapAll(t,
		completed(item("item_0", "file_change", object{"changes": []object{{"path": "a", "kind": "add"}}, "status": "failed"})),
		completed(item("item_1", "reasoning", object{"text": "   "})),
		completed(item("item_2", "command_execution", object{"command": "", "aggregated_output": "", "exit_code": 1, "status": "failed"})),
	)
	check(t, events, []adapters.Event{
		activity("A change to the files could not be applied"),
		adapters.Command{Command: "(empty command)", ExitCode: intPtr(1)},
	})
}

func TestSummariseCollapsesWhitespaceAndBoundsLength(t *testing.T) {
	check(t, codex.Summarise("  a\n\n**b**  c ", codex.SummaryMax), "a b c")
	long := []rune(codex.Summarise(strings.Repeat("x", 5_000), codex.SummaryMax))
	if len(long) != 1_000 || long[len(long)-1] != '…' {
		t.Fatalf("%d characters, ending in %q", len(long), long[len(long)-1])
	}
	// Characters, not bytes: a cut never splits one.
	check(t, codex.Summarise("ééééé", 3), "éé…")
}

func TestRealTranscriptsFileChangeJSONLAnApplyPatchEditBecomesFileChangedRelativeToTheWorktree(t *testing.T) {
	mapper, events := replay(t, "file-change", "/tmp/diwan-codex-real")
	check(t, events, []adapters.Event{adapters.FileChanged{Path: "hello.txt", Change: "added"}})
	final := `{"status":"done","message":"Created hello.txt containing hi."}`
	check(t, mapper.End, &codex.TurnEnd{FinalMessage: &final})
}

// replay maps a transcript as it was captured, its paths unchanged.
func replay(t *testing.T, name, root string) (*codex.TurnMapper, []adapters.Event) {
	t.Helper()
	text := readFile(t, filepath.Join("fixtures", codex.SupportedVersion), name+".jsonl")
	mapper := codex.NewTurnMapper([]string{root}, nil)
	var events []adapters.Event
	for _, line := range strings.Split(string(text), "\n") {
		if event, ok := codex.ParseLine(line); ok {
			events = append(events, mapper.Map(event)...)
		}
	}
	return mapper, events
}

func TestRealTranscriptsCommandJSONLCommandsWithExitCodesInterimMessagesAsActivity(t *testing.T) {
	_, events := replay(t, "command", "/tmp/diwan-codex-real")
	index := slices.IndexFunc(events, func(e adapters.Event) bool { return e.EventType() == "command" })
	if index < 0 {
		t.Fatalf("no command in %+v", events)
	}
	check(t, events[index], adapters.Command{Command: "/bin/zsh -lc 'ls -1'", ExitCode: intPtr(0)})
	check(t, events[0], activity("I’ll run `ls` in the current folder and count its entries without changing anything."))
}

func TestRealTranscriptsUsageSinceAResumedThreadsRunningTotalBecomesThatTurnsShare(t *testing.T) {
	first := codex.Usage{InputTokens: 10, CachedInputTokens: 4, OutputTokens: 3, ReasoningOutputTokens: 1}
	total := codex.Usage{InputTokens: 25, CachedInputTokens: 9, OutputTokens: 5, ReasoningOutputTokens: 1}
	check(t, codex.UsageSince(total, &first), codex.Usage{InputTokens: 15, CachedInputTokens: 5, OutputTokens: 2})
	check(t, codex.UsageSince(first, nil), first)
	check(t, codex.UsageSince(first, &total).InputTokens, 0)
}

// A made-up secret that no scanner takes for a real one, built in pieces.
func secret() string { return "test-" + "secret-" + "0123456789-" + "abcdefghij" }

func TestRedactionBeforeShorteningNeverLeavesAFragmentOfASecretWhereASummaryIsCut(t *testing.T) {
	redactor := func(text string) string { return strings.ReplaceAll(text, secret(), "[redacted]") }
	mapper := codex.NewTurnMapper([]string{workdir}, redactor)
	// The secret straddles the 1,000-character summary bound.
	body := strings.Repeat("x", 970) + secret() + " tail"
	var summaries []string
	for _, line := range []object{
		completed(item("item_0", "agent_message", object{"text": body})),
		completed(item("item_1", "reasoning", object{"text": body})),
		{"type": "item.started", "item": item("item_2", "command_execution", object{"command": strings.Repeat("y", 170) + secret(), "status": "in_progress"})},
		{"type": "turn.failed", "error": object{"message": "stop"}},
	} {
		data, err := json.Marshal(line)
		if err != nil {
			t.Fatal(err)
		}
		event, _ := codex.ParseLine(string(data))
		for _, mapped := range mapper.Map(event) {
			if a, ok := mapped.(adapters.Activity); ok {
				summaries = append(summaries, a.Summary)
			}
		}
	}
	if len(summaries) != 3 {
		t.Fatalf("%d summaries: %q", len(summaries), summaries)
	}
	fragments := regexp.MustCompile(`secret-0|test-secret|abcdefghij`)
	for _, summary := range summaries {
		if fragments.MatchString(summary) {
			t.Errorf("a fragment of the secret is in %.80q…", summary[len(summary)-80:])
		}
	}
}
