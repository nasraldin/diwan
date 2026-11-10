# Handoff · Documentation and edition vision

## Status
Owner approved the platform plan and requested publication to PR #49. Completed canonical domain specifications, accepted target ADR-0017–0019, FR-76–89, DIW-701–744 and main-document links. Documentation only; no application/test/build/lint/type-check run. Current work is being published as logical commits, not merged.

Completed the implementation-status corrections and adoption of the owner-provided Community/Enterprise vision. Added the owner-requested Test plan section to the PR template in a local-only follow-up. No application, dependency, deployment, CI workflow or migration changes.

Branch: `docs/implementation-status-alignment` in `/tmp/diwan-docs-status`. The original checkout remains clean on main; its Git metadata is read-only. Source-status baseline: `aceb2d0`.

## Done
- Added ego-lite as a selected optional browser-automation integration target alongside Playwright. Updated the QA domain and P17 plan with shared browser-tool capabilities, profile/session permissions, evidence and cancellation/recovery acceptance. No installation or runtime dependency was added; this is an approved integration target.
- Clarified Temporal production/licensing in README, architecture, tech stack and all platform implementation plans: MIT-licensed self-hosted Temporal is valid for production without a paid licence; Temporal Cloud is optional; `start-dev` is the current development configuration, not a licence-restricted edition. Documentation only; no deployment certification or runtime change. These updates are included in the owner-authorised PR publication.
- Wrote the full platform implementation plan requested after the 52-message review: master plan plus 10 subsystem plans in `docs/superpowers/plans/2026-11-10-platform-expansion/`, with 44 provisional delivery tasks covering all 46 review groups. Plans contain proposed file/interface ownership, dependencies, acceptance cases, migration/recovery gates and existing DIW mappings. Runtime implementation and pending architecture decisions remain unapproved. Plans were initially local-only; the owner has now authorised publication with the approved canonical documentation.
- Added Test plan immediately before Notes for the reviewer in `.github/pull_request_template.md`, with guidance to record results and explain checks not run. This follow-up is committed locally only; PR #49 has not been updated with it.
- Corrected stale README and Notch foundation claims; added a source-backed roadmap snapshot (commit 3507a93).
- Recorded the accepted edition decision in ADR-0016; retained earlier ADRs as historical records and updated their index.
- Added docs/23 for feature allocation and commercial/licence policy, and docs/24 for independent builds, public extensions, distribution, offline licensing and safe expiry.
- Split Community expansion requirements into five platform documents covering collaboration/authority, intelligence/databases, QA/environments, integration/sync/migration, and documents/artifacts.
- Linked the new material from README and PRD; added FR-64–75 and the Community-first delivery track without renumbering existing DIW tasks.
- Aligned vision, architecture, domain, workflow, agents, policies, UX, stack, security, lifecycle, Assistant, contributor/agent instructions, glossary guidance and first-run scope.
- Preserved the current single-owner implementation and clearly separated it from planned team access and engineering capabilities.

## Verification
- Planning follow-up: checked 46/46 review-group coverage, task/dependency identifiers, proposed versus existing file paths, local plan links, Markdown structure and diff whitespace. No application/test/build/lint/type-check command was run.
- Reviewed changed documents against the supplied edition history; independent review returned no important findings.
- Checked all 97 added local Markdown file/heading destinations: all resolve.
- `git diff --check` is clean.
- No app, tests, build, lint, type-check or CI run, as requested. Markdown is excluded from repository formatting checks.

## Decisions
- Owner update, 10 November 2026: keep PostgreSQL and the embedded Temporal development-server foundation; select Neo4j for architecture/project knowledge. Updated the implementation plans to remove SQLite/local-executor replacement work and add PostgreSQL-to-Neo4j durable projection/rebuild and outage acceptance cases. PostgreSQL remains operational authority. Temporal production deployment, Neo4j edition/version/packaging and pgvector remain explicitly scoped follow-up details. Historical conversation review is preserved as history.
- Community stays complete, Apache-2.0, self-hostable and free of commercial user/project/environment/node/runner quotas.
- Enterprise adds organisational governance and support; commercial implementation stays outside this repository.
- Both editions target local/on-premises and air-gapped use; local AI requires prepared local models/runtimes. Core deterministic controls need no model or hosted service.
- Existing scheduling, policy and runtime choices remain. No speculative package tree or runtime schema was created.
- Glossary UI tables/catalog keys remain unchanged; new product/planning terms are explanatory prose until their UI/contracts are designed together.

## Next
- Review the updated PR; runtime tasks DIW-701–744 remain planned. No GitHub implementation issues were created.
- Review the full implementation plan, then begin P01/P02 decision/specification work. Do not treat proposed storage/executor changes or additional dependencies as accepted merely because the plan exists.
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
