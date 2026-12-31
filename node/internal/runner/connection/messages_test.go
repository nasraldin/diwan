package connection

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func message(t *testing.T, fields map[string]any) []byte {
	t.Helper()
	data, err := json.Marshal(fields)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func validSpec() map[string]any {
	return map[string]any{
		"runId": uuid.NewString(), "adapter": "claude-code", "providerAccountId": uuid.NewString(),
		"workspace": "acme", "project": "web", "taskKey": "DIW-12", "slug": "fix-it",
		"baseBranch": "main", "prompt": "do it", "secrets": []any{}, "folder": nil,
	}
}

func with(spec map[string]any, key string, value any) map[string]any {
	out := map[string]any{}
	for k, v := range spec {
		out[k] = v
	}
	out[key] = value
	return out
}

func TestEveryServerMessageOfThePlanParses(t *testing.T) {
	id := uuid.NewString
	for name, fields := range map[string]map[string]any{
		"challenge":     {"kind": "challenge", "nonce": strings.Repeat("a", 43)},
		"welcome":       {"kind": "welcome", "runnerId": id(), "heartbeatSeconds": 15},
		"heartbeat.ack": {"kind": "heartbeat.ack"},
		"run.ack":       {"kind": "run.ack", "runId": id(), "seq": 0},
		"run.refused":   {"kind": "run.refused", "runId": id()},
		"run.start":     {"kind": "run.start", "commandId": id(), "spec": validSpec()},
		"run.send":      {"kind": "run.send", "commandId": id(), "runId": id(), "message": "go"},
		"run.pause":     {"kind": "run.pause", "commandId": id(), "runId": id()},
		"run.stop":      {"kind": "run.stop", "commandId": id(), "runId": id()},
		"scan.request":  {"kind": "scan.request", "commandId": id()},
	} {
		if _, err := parseServerMessage(message(t, fields)); err != nil {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestServerMessagesThatDoNotFitAreRefused(t *testing.T) {
	id := uuid.NewString
	for name, fields := range map[string]map[string]any{
		"unknown kind":            {"kind": "shell", "command": "rm -rf /"},
		"no kind":                 {},
		"short nonce":             {"kind": "challenge", "nonce": "abc"},
		"nonce with a bad letter": {"kind": "challenge", "nonce": strings.Repeat("a", 42) + "!"},
		"welcome without runner":  {"kind": "welcome", "heartbeatSeconds": 15},
		"welcome, no heartbeat":   {"kind": "welcome", "runnerId": id(), "heartbeatSeconds": 0},
		"ack with a bad run":      {"kind": "run.ack", "runId": "nope", "seq": 1},
		"ack missing seq":         {"kind": "run.ack", "runId": id()},
		"ack with a negative seq": {"kind": "run.ack", "runId": id(), "seq": -1},
		"refused without a run":   {"kind": "run.refused"},
		"start without a spec":    {"kind": "run.start", "commandId": id()},
		"start without a command": {"kind": "run.start", "spec": validSpec()},
		"send without a message":  {"kind": "run.send", "commandId": id(), "runId": id(), "message": ""},
		"stop without a run":      {"kind": "run.stop", "commandId": id()},
		"scan without a command":  {"kind": "scan.request"},
	} {
		if _, err := parseServerMessage(message(t, fields)); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	for _, text := range []string{"", "not json", "[]", "null"} {
		if _, err := parseServerMessage([]byte(text)); err == nil {
			t.Errorf("%q: accepted", text)
		}
	}
}

func TestARunSpecThatDoesNotFitIsRefused(t *testing.T) {
	long := strings.Repeat("x", 256)
	secrets := func(env, ref string) []any { return []any{map[string]any{"env": env, "ref": ref}} }
	tooMany := make([]any, 33)
	for i := range tooMany {
		tooMany[i] = map[string]any{"env": "KEY", "ref": "ref"}
	}
	for name, spec := range map[string]map[string]any{
		"bad run id":        with(validSpec(), "runId", "x"),
		"no adapter":        with(validSpec(), "adapter", ""),
		"bad account":       with(validSpec(), "providerAccountId", "x"),
		"upper-case slug":   with(validSpec(), "slug", "Fix"),
		"path in project":   with(validSpec(), "project", "../web"),
		"bad task key":      with(validSpec(), "taskKey", "diw-1"),
		"zero task number":  with(validSpec(), "taskKey", "DIW-0"),
		"empty branch":      with(validSpec(), "baseBranch", ""),
		"long branch":       with(validSpec(), "baseBranch", long),
		"empty prompt":      with(validSpec(), "prompt", ""),
		"reserved PATH":     with(validSpec(), "secrets", secrets("PATH", "ref")),
		"reserved prefix":   with(validSpec(), "secrets", secrets("GIT_SSH_COMMAND", "ref")),
		"reserved LD":       with(validSpec(), "secrets", secrets("LD_PRELOAD", "ref")),
		"lower-case env":    with(validSpec(), "secrets", secrets("key", "ref")),
		"bad reference":     with(validSpec(), "secrets", secrets("KEY", "has space")),
		"too many secrets":  with(validSpec(), "secrets", tooMany),
		"relative folder":   with(validSpec(), "folder", "repo"),
		"empty folder":      with(validSpec(), "folder", ""),
		"folder with a NUL": with(validSpec(), "folder", "/a\u0000b"),
	} {
		data := message(t, map[string]any{"kind": "run.start", "commandId": uuid.NewString(), "spec": spec})
		if _, err := parseServerMessage(data); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func TestARunSpecOnAWindowsDriveIsAccepted(t *testing.T) {
	for _, folder := range []string{`C:\work\repo`, `d:/work/repo`} {
		t.Run(folder, func(t *testing.T) {
			spec := with(validSpec(), "folder", folder)
			data := message(t, map[string]any{"kind": "run.start", "commandId": uuid.NewString(), "spec": spec})
			if _, err := parseServerMessage(data); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestARunSpecOnALocalFolderAndWithSecretsIsAccepted(t *testing.T) {
	spec := with(with(validSpec(), "folder", "/Users/me/repo"), "secrets", []any{map[string]any{"env": "ANTHROPIC_API_KEY", "ref": "claude:acct-1"}})
	spec["newBranch"] = true
	data := message(t, map[string]any{"kind": "run.start", "commandId": uuid.NewString(), "spec": spec})
	m, err := parseServerMessage(data)
	if err != nil {
		t.Fatal(err)
	}
	if m.Spec.Folder == nil || *m.Spec.Folder != "/Users/me/repo" || len(m.Spec.Secrets) != 1 || m.Spec.NewBranch == nil || !*m.Spec.NewBranch {
		t.Errorf("spec = %+v", m.Spec)
	}
}
