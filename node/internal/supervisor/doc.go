// Package supervisor starts, watches and stops the node's managed services (PostgreSQL first;
// the knowledge graph later; Temporal runs inside the node), and keeps what is needed to find
// them again: process records, the data-folder lock, the chosen ports, the logs.
//
// The lifetime rule is the inverse of the desktop's embedded control plane (ADR-0023 point 3):
// services outlive every client and a crash of the node itself. A node that starts adopts a
// service still running from its record, or cleans it up when the record no longer proves what
// it is, and never starts a second copy. Identity (the exact command line and the start time,
// not only a process id) is checked before every signal.
package supervisor
