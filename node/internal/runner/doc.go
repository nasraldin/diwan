// Package runner is the runner role: this machine's identity and its connection to the server.
//
// Enroll registers the machine with a one-time token; Start runs the daemon that keeps the
// runner channel open, sends the outbox and answers the server's commands. Run lifecycle is the
// Runs option, which a later task fills (docs/superpowers/plans/2026-11-21-go-node-migration.md,
// DIW-963 onwards); until then the daemon has no adapter and says so to the server. The tool scan
// is the Scan option, which `appnode runner start` sets to the scan package.
//
// The sub-packages are the parts: identity (the key pair), keystore (where the private key
// lives), transport (which server URLs are safe), home (the home folder, machine.json and the
// sandboxes), git (the only way the runner runs Git), scan (the tools on this machine), redact
// (secrets kept out of events and the log), outbox (durable run events), connection (the channel)
// and wsclient (WebSocket).
package runner
