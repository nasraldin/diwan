package service

import (
	"encoding/xml"
	"strings"
)

// plist is the agent's property list.
func plist(def Definition) string {
	esc := func(s string) string {
		var b strings.Builder
		_ = xml.EscapeText(&b, []byte(s))
		return b.String()
	}
	var args strings.Builder
	for _, a := range append([]string{def.Executable}, def.Args...) {
		args.WriteString("\t\t<string>" + esc(a) + "</string>\n")
	}
	return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>` + esc(serviceLabel()) + `</string>
	<key>ProgramArguments</key>
	<array>
` + args.String() + `	</array>
	<key>RunAtLoad</key>
	<true/>
	<key>KeepAlive</key>
	<dict>
		<key>SuccessfulExit</key>
		<false/>
	</dict>
	<key>AbandonProcessGroup</key>
	<true/>
	<key>ProcessType</key>
	<string>Background</string>
	<key>StandardOutPath</key>
	<string>` + esc(def.OutputLog) + `</string>
	<key>StandardErrorPath</key>
	<string>` + esc(def.OutputLog) + `</string>
</dict>
</plist>
`
}

// unit is the systemd unit file. The arguments are quoted for systemd's command-line rules.
func unit(def Definition) string {
	quote := func(s string) string {
		return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`, "%", "%%").Replace(s) + `"`
	}
	parts := []string{quote(def.Executable)}
	for _, a := range def.Args {
		parts = append(parts, quote(a))
	}
	return `[Unit]
Description=The node (` + Name + `)
After=network.target

[Service]
ExecStart=` + strings.Join(parts, " ") + `
Restart=on-failure
RestartSec=2
KillMode=process
TimeoutStopSec=90
StandardOutput=append:` + def.OutputLog + `
StandardError=append:` + def.OutputLog + `

[Install]
WantedBy=default.target
`
}
