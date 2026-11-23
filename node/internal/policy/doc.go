// Package policy is the policy engine (docs/07, ADR-0005, DIW-967): decide the autonomy mode of
// a catalogued action, authorise it under mandatory constraints, and check an execution grant.
//
// decide is pure and fails closed: unknown actions, invalid context or policy, and undecidable
// combinations of unknown facts yield Off with a typed refusal. The TypeScript package
// packages/policy is the source of the vectors; the Go tests carry them by name.
package policy
