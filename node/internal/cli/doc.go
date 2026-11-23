// Package cli is the node's command line: every schema method as a command, plus the offline
// commands that work when the node is stopped (DIW-971; ADR-0023 point 5; ADR-0025 point 6).
//
// Method commands are named from the schema at runtime (`auth.sign-in-with-password`), so a
// new method is a command with no hand-written wiring. A parity check fails when a method has
// no command or a command has no method. Offline commands (status, start, stop, logs, doctor)
// read the service manager and the process records on disk.
package cli
