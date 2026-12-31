// The shell tests run the shipped runner and Claude adapter. Only the external
// CLI and the local owner's consent program are fixtures.
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

const claudeVersion = "2.1.319"

func main() {
	exe, err := os.Executable()
	if err != nil {
		panic(err)
	}
	dir := filepath.Dir(exe)
	switch {
	case strings.EqualFold(strings.TrimSuffix(filepath.Base(exe), filepath.Ext(exe)), "authorize"):
		authorize(dir)
	case slices.Contains(os.Args, "--version"):
		fmt.Println(claudeVersion + " (Claude Code)")
	case slices.Contains(os.Args, "auth"):
		fmt.Println(`{"loggedIn":true}`)
	case slices.Contains(os.Args, "--input-format"):
		run(dir)
	default:
		os.Exit(1)
	}
}

func authorize(dir string) {
	var scope, attempt struct{ ServerURL, RunnerID, Adapter, Folder string }
	data, err := os.ReadFile(filepath.Join(dir, "scope.json"))
	if err != nil || json.Unmarshal(data, &scope) != nil ||
		json.NewDecoder(os.Stdin).Decode(&attempt) != nil ||
		scope.RunnerID == "" || scope.Folder == "" || attempt != scope {
		os.Exit(1)
	}
}

func run(dir string) {
	input := bufio.NewScanner(os.Stdin)
	var user struct{ Message struct{ Content string } }
	if !input.Scan() || json.Unmarshal(input.Bytes(), &user) != nil {
		os.Exit(1)
	}
	prompt := user.Message.Content
	task, _, resumed := strings.Cut(prompt, "\n\n")
	source, summary := "user", "Working on task"
	if task == "record a subscription cost estimate" {
		source = "none"
	}
	limited := prompt == "reach the account limit"
	if limited {
		summary = "Checking account capacity"
	}
	handoff := "# Handoff\n\nThe fixture task is complete.\n"
	if resumed {
		handoff += "Continued from the previous checkpoint.\n"
	}
	if err := os.WriteFile("HANDOFF.md", []byte(handoff), 0600); err != nil {
		panic(err)
	}
	fmt.Printf(`{"type":"system","subtype":"init","session_id":"shell","claude_code_version":%q,"apiKeySource":%q}`+"\n", claudeVersion, source)
	fmt.Printf(`{"type":"assistant","message":{"content":[{"type":"text","text":%q},{"type":"tool_use","id":"test","name":"Bash","input":{"command":"pnpm test"}}]}}`+"\n", summary)
	fmt.Println(`{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"test","is_error":false}]}}`)
	switch {
	case limited:
		waitFor(dir, "trigger-limit")
		fmt.Printf(`{"type":"rate_limit_event","rate_limit_info":{"status":"rejected","resetsAt":%d}}`+"\n", time.Now().Unix()-60)
		fmt.Println(`{"type":"result","subtype":"error_during_execution","is_error":true,"api_error_status":429}`)
		return
	case task == "fail on purpose":
		fmt.Println(`{"type":"result","subtype":"error_during_execution","is_error":true,"result":"fixture failed"}`)
		return
	case task == "report changes":
		file("first", "notes.txt", "create")
		file("second", "notes.txt", "update")
		file("third", "other.txt", "create")
	case task == "record ranked usage before and after resuming":
		if resumed {
			result(3.45)
		} else {
			result(2.70)
			// The adapter closes stdin on result. Keep the process alive until
			// the test has asked the runner to checkpoint this turn.
			waitFor(dir, "finish-ranked")
		}
		return
	case task == "complete the task" || strings.HasPrefix(task, "record "):
		result(0.42)
		return
	}
	// Stay live until Claude receives its interrupt or the runner disconnects.
	input.Scan()
}

func file(id, path, change string) {
	fmt.Printf(`{"type":"assistant","message":{"content":[{"type":"tool_use","id":%q,"name":"Write","input":{"file_path":%q}}]}}`+"\n", id, path)
	fmt.Printf(`{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":%q}]},"tool_use_result":{"type":%q,"filePath":%q}}`+"\n", id, change, path)
}

func result(cost float64) {
	fmt.Printf(`{"type":"result","subtype":"success","is_error":false,"modelUsage":{"fixture":{"inputTokens":1200,"outputTokens":340,"costUSD":%.2f}}}`+"\n", cost)
}

func waitFor(dir, name string) {
	deadline := time.Now().Add(time.Minute)
	for time.Now().Before(deadline) {
		if _, err := os.Stat(filepath.Join(dir, name)); err == nil {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	os.Exit(1)
}
