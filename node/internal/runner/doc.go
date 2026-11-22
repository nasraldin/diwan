// Package runner is the runner role: this machine's identity and its connection to the server.
//
// Enroll registers the machine with a one-time token; Start runs the daemon that keeps the
// runner channel open, sends the outbox and answers the server's commands. Run lifecycle, Git,
// the tool scan and redaction of secrets are the Runs and Scan options, which later tasks
// fill (docs/superpowers/plans/2026-11-21-go-node-migration.md, DIW-962 onwards); until then the
// daemon has no adapter and no tool, and says so to the server.
//
// The sub-packages are the parts: identity (the key pair), keystore (where the private key
// lives), transport (which server URLs are safe), home (the home folder and machine.json),
// outbox (durable run events), connection (the channel) and wsclient (WebSocket).
package runner
