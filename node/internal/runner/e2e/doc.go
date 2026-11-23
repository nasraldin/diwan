// Package e2e holds the runner role's end-to-end tests: a real server in its own process on a
// real PostgreSQL, killed with SIGKILL, and runners that enrol and reconnect against it
// (DIW-961). It has no code of its own.
package e2e
