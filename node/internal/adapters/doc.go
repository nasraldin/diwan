// Package adapters holds the agent adapter contract: one agent CLI behind a uniform interface
// (docs/03 §2.5, docs/06 §3). Each adapter has a package of its own (claudecode, codex), uses the
// process package to run its CLI, and passes the shared contract suite in the contract package.
package adapters
