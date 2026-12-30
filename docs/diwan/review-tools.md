# Workspace tools and authoring

[Review index](reviews.md) · [ADR-0057](../adr/0057-review-tools.md) · FR-534–543 · [DIW-1036](../15-roadmap-and-tasks.md#active-direction) · Accepted design, qualification pending

A user opens a remote workbook while a runner renames its directory. An editor buffer, a generated preview and a persistent artifact have different owners and lifetimes.

Resolve authorized references on the owning node. Separate temporary views from immutable artifacts and version-checked writes. Tools use the existing project module boundary. Accept API Studio as an optional Community tool after the first release.

Copying the whole workspace simplifies local reads but leaks unrelated files and creates stale edits. Remote ranges cost round trips. Prefetch only adjacent visible ranges under the same authorization and memory budget.

## One revision across four tools

```mermaid
flowchart TD
 A[Project file reference] --> B{Current scope and revision}
 B -->|Denied| C[Discard cached ranges]
 B -->|Valid| D[Bounded stream]
 D --> E[Isolated viewer]
 D --> F[Editor buffer]
 E --> G[Derived preview]
 F --> H{Expected version}
 H -->|Changed| I[Three-way comparison]
 H -->|Matches| J[New revision]
 J --> K[Invalidate derived views]
```

| Input | Allowed default | Extra capability or limit |
|---|---|---|
| Source and diff | Escaped text and syntax | Monaco in a bounded optional surface. Language servers run in the project environment. |
| Workbook | Isolated LibreOffice conversion | Label flattened output. Cell extraction needs independent fidelity checks. |
| Archive or installer | Metadata | Explicit bounded extraction into a disposable root. No execution. |
| Query result | Paged, masked grid | Export requires a fresh grant and independent row cap. |

Retain the [Office contract](../platform/documents-and-artifacts.md). PDF.js and UNO remain candidates until fidelity and resource fixtures pass. Do not promise collaborative Office editing or lossless round trips.

## Verification matrix

Each review below defines an independently testable slice. Gate numbers identify the first fixture, including simulated dependencies. Live qualification waits for the owning services and [integrated checks](reviews.md#qualification-protocol). All examples are synthetic.

## P11

**File management and workspace file system** · R69 · FR-534 · G2 · [Git branches and worktrees](project-git.md) · [Execution environments](environments.md)

_How do remote roots, watchers, symlinks and conflicts work?_

**Workspace file service.** Bind project, node, root, path, revision and requested range to each read. Revalidate the opened handle under the permitted root. Coalesce watchers per root and expose a cursor, never a client-supplied absolute path.

**Failure and recovery.** A dropped watcher range triggers a scoped rescan. Refuse changed links, case collisions and replaced parents. Reopen edits against the new revision instead of overwriting.

**Acceptance.** Rename a large tree during reconnect and verify scope and changes. Race a root change during save and assert zero writes outside the root. Count scans and memory per visible directory.

## P12

**Universal file viewer and preview engine** · R70 · FR-535 · G2 · [Prior specification](../platform/documents-and-artifacts.md)

_Which renderers handle untrusted, huge and unsupported formats?_

**Preview broker.** Detect content from bounded bytes and declared type. Select a versioned renderer by capability. Use read-only input, private scratch space, no ambient network and limits on pages, pixels, expanded bytes and time.

**Failure and recovery.** Terminate a stalled worker, delete scratch data and fall back to metadata. Cache by scope, revision and renderer version. Check rights even on a hit.

**Acceptance.** Preview a malformed file within isolation and memory limits. A macro, embedded URL and nested archive must produce zero external actions. Measure peak memory and time to first page.

## P13

**Documents, artifacts and media management** · R71 · FR-536 · G2 · [Prior specification](../platform/documents-and-artifacts.md)

_Who owns versions, annotations, access and retention?_

**Artifact service.** Store immutable blobs scoped by tenant and digest. A versioned manifest owns provenance, MIME, size, retention and review links. An annotation targets an exact page, cell or time range. Derivatives inherit restrictions.

**Failure and recovery.** Stage uploads before publication, verify lengths and digest, then attach atomically. Sweep abandoned chunks after a grace period. Recheck references, pins and holds before reclaiming content.

**Acceptance.** Delete a shared reference while preserving another authorized version. Restore a pinned version and verify comments remain attached to the correct revision.

## P14

**Code editor, IDE and language intelligence** · R72 · FR-537 · G2 · [Prior specification](../platform/project-tools.md)

_Where do indexing, language servers and edits run?_

**Editor host.** Run optional Monaco views on demand behind the shell boundary. Share a language service only within one trust root and toolchain. Negotiate capabilities, sequence buffer versions and stage multi-file edits as a reviewed patch.

**Failure and recovery.** Reject stale diagnostics. Preserve an encrypted local draft where permitted, journal applied files and restore only matching revisions. Disable failed language services while retaining plain text access.

**Acceptance.** Interrupt a multi-file rename and recover unsaved edits. Reopen Arabic and Unicode paths, verify diagnostic positions and prove no user changes are lost on partial failure.

## P15

**Codebase intelligence and architecture analysis** · R73 · FR-538 · G5 · [Prior specification](../platform/architecture-intelligence.md)

_How are dependency and symbol maps scoped and refreshed?_

**Code indexer.** Key symbols by repository, revision, language, qualified name and extractor version. Mark declared, inferred and observed edges separately. Recompute changed inputs and reverse dependents. Project only permitted relationships into Neo4j.

**Failure and recovery.** Treat dynamic imports, missing parsers and stale projections as unknown impact. Expand test coverage to the enclosing package or full project. Retain the last known revision with a stale label.

**Acceptance.** Change one package and verify incremental impact against a clean scan. Measure incremental versus clean results, including removed symbols and generated files. Reject missed required tests.

## P16

**Database Studio and data management** · R74 · FR-539 · G3 · [Prior specification](../platform/database-studio.md)

_How are connection roles, result limits and write reviews separated?_

**Database connector.** Discover definitions statically. Start with read-only PostgreSQL roles and SQLite snapshots of project databases. Mask data at source, cap execution, page rows and separate schema inspection from export. Keep Diwan operational storage inaccessible.

**Failure and recovery.** A later write-capable driver must bind preview, transaction and approval to exact statements and target. Unknown commit status requires server reconciliation. Cancel and discard unsafe pooled sessions.

**Acceptance.** Cancel a large query and verify transaction outcome. Verify a cancelled query releases its connection and an ambiguous commit never auto-repeats.

## P17

**API Studio, HTTP, GraphQL and gRPC testing** · R75 · FR-540 · G4 · [API, RPC and real-time events](network-streams.md) · [Execution environments](environments.md)

_Should Diwan provide request collections and scoped environments?_

**Request runner.** Store versioned HTTP templates, GraphQL operations and pinned gRPC descriptors. Resolve environment secrets by reference. Bound stream frames, redirects and response bytes. Bind policy to resolved destination and operation, including mutations over HTTP POST.

**Failure and recovery.** Deny unapproved destinations after redirects. Strip credentials across origins. An ambiguous mutation requires a receipt or explicit reconciliation. Use mock targets by default.

**Acceptance.** Replay a collection with redacted secrets and blocked unauthorized calls. Compare response schemas, cap a streaming response and confirm exported collections contain no active credentials.

## P18

**Requirements, specifications and product planning** · R76 · FR-541 · G3 · [Prior specification](../platform/specifications.md)

_How does a changed requirement invalidate dependent work?_

**Specification owner.** Adopt one configurable project folder with stable FR identifiers in headings or tables, ordered criteria and versioned links to tests and tasks. Require an explicit owner and baseline digest before planning.

**Failure and recovery.** Reject duplicate identifiers. Mark dependent evidence stale when criteria change, preserve old results and replan only the affected work. A deleted requirement leaves a traceable disposition.

**Acceptance.** Trace one edit through plans, tests and acceptance. Reorder text without renumbering and verify a changed criterion blocks only related acceptance.

## P19

**Documentation generation and release notes** · R77 · FR-542 · G5 · [Prior specification](../platform/documentation-and-release-notes.md)

_Which evidence supports published claims and translations?_

**Release editor.** Generate a reviewed repository changelog and release record from the same frozen manifest. Group added, changed, fixed, security and removed items. Bind translations to source revision and evidence IDs.

**Failure and recovery.** Omit private or embargoed detail. Block unsupported claims. Reconcile a partial publication by manifest ID and publish corrections as revisions.

**Acceptance.** Generate notes from a release diff excluding unreleased changes. Confirm the repository and published record resolve to the same artifact set and stale translations remain unpublished.

## P20

**Universal search, command palette and navigation** · R78 · FR-543 · G2 · [Prior specification](../platform/project-navigation.md)

_How are results ranked and actions authorized across clients?_

**Navigation service.** Fan out a cancellable query to authorized providers. Merge bounded results by exact match, prefix, relevance and stable ID. Distinguish navigation from command execution. Scope recents per identity and tenant.

**Failure and recovery.** Drop late generations and cached snippets on revocation. Show partial coverage for unavailable indexes. Resolve target and permission again before executing a command.

**Acceptance.** Search large histories after a grant change and measure latency. Check no title, count or keyboard shortcut reveals hidden objects. Record p95 first result and cancelled work.
