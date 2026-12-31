// Package supervisor manages the local PostgreSQL service and records the
// process identity, data-folder lock, chosen ports and logs.
//
// The lifetime rule is the inverse of the desktop's embedded control plane (ADR-0023 point 3):
// services outlive every client and a crash of the node itself. A node that starts adopts a
// service still running from its record, or cleans it up when the record no longer proves what
// it is, and never starts a second copy. Identity (the exact command line and the start time,
// not only a process id) is checked before every signal.
package supervisor
