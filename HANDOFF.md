# Handoff · Documentation and edition vision

## Status
Completed the implementation-status corrections and adoption of the owner-provided Community/Enterprise vision. Documentation only; no application, dependency, deployment, CI or migration changes.

Branch: `docs/implementation-status-alignment` in `/tmp/diwan-docs-status`. The original checkout remains clean on main; its Git metadata is read-only. Source-status baseline: `aceb2d0`.

## Done
- Corrected stale README and Notch foundation claims; added a source-backed roadmap snapshot (commit 3507a93).
- Recorded the accepted edition decision in ADR-0016; retained earlier ADRs as historical records and updated their index.
- Added docs/23 for feature allocation and commercial/licence policy, and docs/24 for independent builds, public extensions, distribution, offline licensing and safe expiry.
- Split Community expansion requirements into five platform documents covering collaboration/authority, intelligence/databases, QA/environments, integration/sync/migration, and documents/artifacts.
- Linked the new material from README and PRD; added FR-64–75 and the Community-first delivery track without renumbering existing DIW tasks.
- Aligned vision, architecture, domain, workflow, agents, policies, UX, stack, security, lifecycle, Assistant, contributor/agent instructions, glossary guidance and first-run scope.
- Preserved the current single-owner implementation and clearly separated it from planned team access and engineering capabilities.

## Verification
- Reviewed changed documents against the supplied edition history; independent review returned no important findings.
- Checked all 97 added local Markdown file/heading destinations: all resolve.
- `git diff --check` is clean.
- No app, tests, build, lint, type-check or CI run, as requested. Markdown is excluded from repository formatting checks.

## Decisions
- Community stays complete, Apache-2.0, self-hostable and free of commercial user/project/environment/node/runner quotas.
- Enterprise adds organisational governance and support; commercial implementation stays outside this repository.
- Both editions target local/on-premises and air-gapped use; local AI requires prepared local models/runtimes. Core deterministic controls need no model or hosted service.
- Existing scheduling, policy and runtime choices remain. No speculative package tree or runtime schema was created.
- Glossary UI tables/catalog keys remain unchanged; new product/planning terms are explanatory prose until their UI/contracts are designed together.

## Next
- Owner review: https://github.com/nasraldin/diwan/pull/49 (open, not merged).
- GitHub publishes the local snapshot through the connected service because shell networking is unavailable. Remote commit IDs differ from local history; file-tree equality was verified before opening the PR.
- Scope implementation designs/tasks for the new Community capabilities before coding.
- Remove root HANDOFF.md only once a PR is otherwise ready to merge.

## Open implementation decisions
- Team identity and membership schema; authority topology/transfer, conflicts and disconnected revocation.
- Graph/vector storage, environment/tool support matrix, database drivers and file-preview isolation.
- Public extension loading/versioning, Enterprise licence format/recovery/grace policy and downgrade behaviour for in-flight commercial workflows.
- Enterprise pricing and commercial contract terms.

These are recorded future design decisions, not blockers to adopting the supplied product vision.
