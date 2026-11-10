# Project discovery, Database Studio and architecture intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build revision-aware project knowledge, safe database inspection and evidence-backed impact reports.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** TypeScript analysis/driver interfaces; selected parsers, symbol indexes and storage adapters after evaluation.

**Spec:** [FR-64–89](../../../02-product-requirements.md#218-approved-detailed-platform-requirements), [ADR-0016–0019](../../../adr/README.md) and the [platform specifications](../../../platform/), and the [master plan](README.md).

**Plan status:** approved for documentation and staged delivery on 10 November 2026. Runtime support and remaining task-level design choices are not implied. Permanent task keys: DIW-701–744, mapped in docs/15.

## Global constraints

- Owner decision, 10 November 2026: keep PostgreSQL and Temporal as the core, and use Neo4j for graph knowledge. Open-source Temporal can be self-hosted in production without a paid licence; Temporal Cloud is optional. The current embedded start-dev configuration is for development; production service configuration is separate operational work, not an Enterprise licence upgrade. SQLite migration and a replacement local executor are removed from scope. Other pending decisions and runtime implementation remain separate.
- Current source baseline: `aceb2d0`; documentation branch before this plan: `d40450f`. Rebase/read current source before executing any task.
- Preserve Node `>=26.13.0`, pnpm `12.18.0`, current TypeScript/catalog pins and existing package names unless a separately accepted decision changes them.
- Community is Apache-2.0, independently buildable/self-hostable and has no commercial user/project/runner/test quota. Enterprise implementation remains in a separate repository.
- Use TypeScript except the existing SwiftUI client; any new guest language needs an accepted exception.
- Natural British English and natural Modern Standard Arabic; glossary terms, logical CSS, accessible EN-LTR/AR-RTL light/dark states; code/IDs/data retain correct direction.
- Existing `AutonomyMode` values remain `off`, `ask`, `notify`, `auto`. Proposed `AutomationPreset` values are `assisted`, `supervised`, `autonomous`.
- Existing policy scope resolution uses specific overrides with locks/floors. Add mandatory restriction intersection explicitly; do not silently change `decide()` semantics.
- Current board columns and RunState remain unchanged unless a separately reviewed migration is accepted. Agent completion is not business acceptance.
- Mandatory Community infrastructure must have an approved open-source/self-hosted path. Optional external tools/SDKs retain their own terms; no unverified bundling or silent licence acceptance.
- Commands below are instructions for the implementation stage, not recorded results. Each task records the commands it actually ran, and their results, as evidence; `pnpm verify` must pass before a task is done.
- Work only on the task branch, update/commit root HANDOFF, sign off commits, keep accepted ADR history, never expose secrets and never push to main.
- Dependencies, runtime migrations, `.github/**`, `deploy/**` and `infra/**` require explicit task scope. They are not authorised by generic scaffolding steps.

## Review focus

1. A user loses connectivity midway through an external write: preserve uncertain outcome and reconcile before retry (P15/P37/P44).
2. A disposable environment holds the only copy of work: block deletion until export is verified (P08).
3. Access is revoked after preview/index data was cached: recheck access and invalidate derived caches (P21/P28/P30/P36).
4. A required device/test environment is unavailable: report unsupported/not-run and fail the required gate (P17/P18/P20).
5. A narrow child rule/preset conflicts with a mandatory local restriction: deterministic denial at the side-effect boundary (P03/P18).

---

## Domain boundary

Build revision-aware project knowledge, safe database inspection and evidence-backed impact reports. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P24: Import projects with secret-safe staged discovery

**Task key:** DIW-724

**Depends on:** P04, P08, P21
**Traceability:** REV-29; DIW-205/511; FR-66/67
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/discovery/inventory.ts`
- `apps/runner/src/discovery/configuration.ts`
- `apps/runner/src/discovery/discovery.test.ts`
- `apps/server/src/discovery/jobs.ts`
- `apps/desktop/src/renderer/projects/discovery.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Project revision, explicitly granted configuration inputs and file access.
- **Produces:** discoverProject(input: ProjectDiscoveryRequest): Promise<ProjectDiscoveryReport>; discoverConnections(input: ConfigurationScan): ConnectionCandidate[].
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- offline_import_needs_no_live_db: source inventory/schema inference still completes.
- env_secret_never_in_report: passwords/tokens become secret references before model/index ingestion.
- repository_script_not_executed_during_scan: manifest hooks remain inert.
- container_localhost_is_not_host_localhost: connection candidate records network context.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Inventory packages/languages/builds/tests/docs/ORM/migrations/deployment files with bounded traversal and ignore rules.
- [ ] **4.** Parse explicitly authorised sensitive config locally; redact before any model or semantic index.
- [ ] **5.** Create candidates with environment-unconfirmed status; require scope approval before live access.
- [ ] **6.** Persist cancellable resumable job progress, extraction coverage, failures and revision.
- [ ] **7.** Summarise found services/databases/APIs/tests with links and uncertainty, not invented architecture.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/discovery/discovery.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P25: Provide Database Studio connections, browsing and query control

**Task key:** DIW-725

**Depends on:** P03, P24
**Traceability:** REV-30/31; FR-67
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/database.ts`
- `apps/runner/src/databases/driver.ts`
- `apps/runner/src/databases/postgres.ts`
- `apps/runner/src/databases/sqlite.ts`
- `apps/runner/src/databases/query.test.ts`
- `apps/server/src/databases/connections.ts`
- `apps/desktop/src/renderer/databases/studio.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Approved ConnectionCandidate, secretRef, eligible network node and scoped database grants.
- **Produces:** DatabaseDriver.introspect(input: SchemaRequest): Promise<SchemaSnapshot>; query(input: DatabaseQuery): Promise<QueryPage>; cancel(queryId: string): Promise<void>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- read_only_credential_blocks_side_effects: string-prefix SELECT classification is insufficient.
- query_timeout_and_row_limit_enforced: query cannot monopolise database/runner.
- node_without_route_does_not_expose_public_port: user receives eligible routing options.
- inferred_nosql_relation_labelled: renderer never presents it as a declared foreign key.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Implement PostgreSQL and snapshot/read-only SQLite first; define MySQL/MongoDB/Redis adapter admission tests and stage separately.
- [ ] **4.** Separate connection test/schema read/row read/query/write/migration scopes; use database-level restrictions.
- [ ] **5.** Add paginated data/schema navigator, Monaco query editor, cancellation, masked results and query history without secrets.
- [ ] **6.** Render ER diagrams from snapshot metadata and connection/environment context.
- [ ] **7.** Add per-engine capability forms and native key/document UI; avoid promising SQL semantics for NoSQL.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/databases/query.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P26: Store immutable artifacts and reproducible evidence

**Task key:** DIW-726

**Depends on:** P03, P08
**Traceability:** REV-21/26; FR-68/71; DIW-406
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/artifact.ts`
- `apps/server/src/artifacts/store.ts`
- `apps/server/src/artifacts/store.test.ts`
- `apps/runner/src/artifacts/export.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Project/source/run/attempt/environment identity and bounded file stream.
- **Produces:** putArtifact(input: ArtifactUpload): Promise<ArtifactRef>; getArtifact(ref: ArtifactRef, principal: Principal): Promise<ArtifactStream>; attachEvidence(input: EvidenceAttachment): Promise<EvidenceRef>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- wrong_hash_rejected_before_attachment: uploaded bytes must match digest.
- access_revocation_applies_to_download: signed/view handles are scoped and expire.
- partial_upload_not_published: crash before commit leaves no valid evidence reference.
- retention_does_not_remove_required_release_evidence: policy/legal holds are respected.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define ArtifactRef as immutable id/digest/size/media type and owning project; attach revision/run/environment separately through evidence records.
- [ ] **4.** Stream to local storage with atomic publication and quotas; S3-compatible storage remains optional.
- [ ] **5.** Bind evidence to exact source, tool/configuration, producer and result; record redaction status.
- [ ] **6.** Provide resumable transfer and export manifests; keep data out of model context unless explicitly needed/authorised.
- [ ] **7.** Run `pnpm --filter @diwan/server exec vitest run src/artifacts/store.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P27: Compare declared and live database schemas

**Task key:** DIW-727

**Depends on:** P25, P26
**Traceability:** REV-32; FR-67/69
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/databases/schema-diff.ts`
- `apps/server/src/databases/schema-diff.test.ts`
- `apps/server/src/databases/migration-plan.ts`
- `apps/desktop/src/renderer/databases/schema-diff.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Declared schema from P24, observed/historical SchemaSnapshot and deployment target identity.
- **Produces:** compareSchemas(input: SchemaComparison): SchemaDiff; proposeMigration(diff: SchemaDiff, policy: MigrationPolicy): MigrationProposal.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- missing_qa_column_links_source_migration: drift finding references both snapshots.
- unverified_schema_not_labelled_live: offline inference stays declared.
- destructive_production_plan_never_auto_applies: approval and native driver capability required.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Normalise engine-specific schema metadata without discarding unsupported object types.
- [ ] **4.** Generate additive/destructive/ambiguous changes with compatibility and data-loss notes.
- [ ] **5.** Render exact source/target environment/revision and SQL proposal where supported.
- [ ] **6.** Link approved application migration execution to release governance; no generic universal rollback promise.
- [ ] **7.** Run `pnpm --filter @diwan/server exec vitest run src/databases/schema-diff.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P28: Build a revision-aware source evidence graph

**Task key:** DIW-728

**Depends on:** P24, P26; P01 for Neo4j data ownership and projection
**Traceability:** REV-33/35; DIW-511; FR-66
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/architecture.ts`
- `apps/runner/src/intelligence/index.ts`
- `apps/runner/src/intelligence/scip.ts`
- `apps/runner/src/intelligence/parse.ts`
- `apps/server/src/intelligence/graph-store.ts`
- `apps/server/src/intelligence/neo4j.ts`
- `apps/server/src/intelligence/graph-projector.ts`
- `apps/server/src/intelligence/graph.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Repository/revision inventory, parser/indexer output and source permissions.
- **Produces:** indexRevision(input: IndexRevisionRequest): Promise<GraphSnapshot>; upsertGraphDelta(input: GraphDelta): Promise<GraphSnapshot>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- reference_resolves_to_exact_source: symbol/edge opens indexed commit and path.
- unresolved_call_is_preserved: unsupported dynamic reference is not treated as absent.
- private_branch_does_not_replace_baseline: accepted graph changes only on integration.
- deleted_source_invalidates_edges: incremental refresh removes obsolete evidence.
- neo4j_outage_preserves_operational_work: indexing/projection is delayed, graph-dependent answers show unavailable/stale status and PostgreSQL work state remains intact.
- projection_replay_is_idempotent: duplicate outbox delivery creates no duplicate graph entities; rebuild preserves source identity and access restrictions.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define typed nodes/edges/evidence, verification class and coverage/unresolved records.
- [ ] **4.** Prototype Tree-sitter/SCIP index ingestion on a fixture monorepo; benchmark Enola separately before adoption.
- [ ] **5.** Implement a Neo4j graph repository behind the existing graph service contract. PostgreSQL stores durable indexing/projection jobs and graph snapshot status; an outbox projects idempotent updates into Neo4j. Track projector cursor/lag, delete/revocation events, batch retries and replay/rebuild from source evidence.
- [ ] **6.** Implement stable snapshot identity based on repository revision and extractor configuration.
- [ ] **7.** Checkpoint incremental jobs and enforce membership on every graph traversal and cache.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/intelligence/graph.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P29: Analyse changes and display architecture evidence

**Task key:** DIW-729

**Depends on:** P28, P27, P16 for test links
**Traceability:** REV-34; FR-66
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/intelligence/impact.ts`
- `apps/server/src/intelligence/impact.test.ts`
- `apps/desktop/src/renderer/architecture/explorer.tsx`
- `apps/server/src/routes/architecture.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** GraphSnapshot, change symbols/contracts/schema deltas and known test links.
- **Produces:** analyseChange(input: ChangeImpactRequest): Promise<ImpactReport>; traceDependency(input: DependencyTrace): Promise<DependencyPath[]>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- api_change_finds_consumers_and_tests: expected paths in fixture are returned with evidence.
- stale_or_partial_graph_reports_unknown_impact: no false no-dependents conclusion.
- traversal_budget_returns_truncation: large graph remains bounded without hiding incompleteness.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Implement deterministic forward/reverse bounded traversal with typed relationship filters.
- [ ] **4.** Classify confirmed/potential/unknown impact and include migration/deployment/test implications.
- [ ] **5.** Build hierarchical/query-driven graph views with progressive loading; never render the whole symbol graph by default.
- [ ] **6.** Link exact code, schema, requirements, ADRs and evidence; let the supervisor interpret the report rather than fabricate dependencies.
- [ ] **7.** Run `pnpm --filter @diwan/server exec vitest run src/intelligence/impact.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P30: Add permission-aware hybrid retrieval and local embeddings

**Task key:** DIW-730

**Depends on:** P28, P05 model configuration; P01 selected PostgreSQL/Neo4j boundary
**Traceability:** REV-36; DIW-509/511; FR-66
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/intelligence/retrieve.ts`
- `apps/server/src/intelligence/retrieve.test.ts`
- `apps/runner/src/intelligence/embeddings.ts`
- `apps/server/src/intelligence/index-version.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Canonical graph/entity/source IDs, authorised query scope and embedding model/version.
- **Produces:** retrieveKnowledge(input: KnowledgeQuery): Promise<KnowledgeResult>; rebuildSemanticIndex(input: SemanticIndexRequest): Promise<IndexJob>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- similarity_is_not_dependency_proof: vector result alone has no confirmed edge.
- revoked_project_removed_from_search: exact/vector/graph caches respect membership changes.
- embedding_model_change_invalidates_index: mixed vector spaces are never queried together.
- missing_model_keeps_exact_graph_search: offline retrieval degrades honestly.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Implement exact/full-text retrieval first with shared source IDs and revision filters.
- [ ] **4.** Add approved local embedding provider and optional external provider with explicit data scope.
- [ ] **5.** Use Neo4j for graph traversal and evaluate pgvector in PostgreSQL for semantic vectors; pgvector remains proposed, not newly approved. Remove sqlite-vec/local SQLite from platform storage scope. Keep exact/full-text retrieval and graph queries available independently of embeddings.
- [ ] **6.** Combine ranked candidates and bounded graph expansion, returning source evidence and coverage.
- [ ] **7.** Benchmark Neo4j traversal/projection and the proposed vector path on representative repositories. Set supported local graph size/resource budgets from evidence; do not keep AGE/JanusGraph/ArcadeDB as competing default graph selections.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/intelligence/retrieve.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and the real DIW key allocated by P02. Do not use this provisional P identifier as if it were an existing issue.

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.
