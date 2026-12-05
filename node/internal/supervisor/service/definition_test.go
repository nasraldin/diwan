package service

import (
	"strings"
	"testing"
)

func TestTheLaunchdAgentStartsAtLoginAndKeepsItsServicesOnACrash(t *testing.T) {
	p := plist(Definition{Executable: "/Users/a b/app<node>", Args: []string{"serve", "--config", "/x/node.json"}, OutputLog: "/x/service.log"})
	for _, want := range []string{
		"<key>RunAtLoad</key>\n\t<true/>",
		"<key>SuccessfulExit</key>\n\t\t<false/>",
		"<key>AbandonProcessGroup</key>\n\t<true/>",
		"<string>/Users/a b/app&lt;node&gt;</string>",
		"<string>" + LaunchdLabel + "</string>",
	} {
		if !strings.Contains(p, want) {
			t.Errorf("the plist lacks %q:\n%s", want, p)
		}
	}
}

func TestTheSystemdUnitLeavesPostgreSQLToTheNode(t *testing.T) {
	u := unit(Definition{
		Executable: `/home/a b/node`,
		Args:       []string{"serve", "--config", `/c/50%"x".json`},
		OutputLog:  "/x/service.log",
	})
	for _, want := range []string{
		`ExecStart="/home/a b/node" "serve" "--config" "/c/50%%\"x\".json"`,
		"KillMode=process",
		"Restart=on-failure",
		"WantedBy=default.target",
		"StandardOutput=append:/x/service.log",
		"StandardError=append:/x/service.log",
	} {
		if !strings.Contains(u, want) {
			t.Errorf("the unit lacks %q:\n%s", want, u)
		}
	}
}
