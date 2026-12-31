# Shared intelligence and organizational memory

[Project target](project-conflicts.md) · Use scoped impact analysis without weakening required tests.

[Session target](session-chat.md) · Resolve scoped evidence and retokenize permitted context on model change.

[Identity target](../diwan/identity-sharing.md) · Keep owner, scoped binding and execution identity distinct. Sharing never transfers ownership.

[Recovery target](../diwan/recovery-trust.md) · Enforce current deletion and revocation records before restored reads.

[Reliability target](../diwan/self-healing.md) · Protect state, preserve unrelated work and verify progress before closing a recovery.

[Context assembly and original evidence](retrieval.md) · ADR-0039

[Resource contract](resource-lifecycle.md) · Evict reconstructible caches independently of project retention policy.

**[Security target](../diwan/data-trust.md#knowledge-integrity).** Track evidence, disputes, audience and revocation across derivatives. Exclude suspect material immediately.

**[Supervision target](../diwan/continuity.md).** Project retrospectives may propose scoped playbooks. Require validation and authorization before reuse.

[Diwan](README.md) · FR-124 · Target

A contributor fixes a workspace leak. Another agent later finds the verified fix without access to the contributor's home directory, account or private conversation. The project owns authorized work products under its policy. Ownership never grants universal read access.

## Seven scopes

![An authorized fix survives departure. Private history stays separate.](visuals/memory.svg)

**Illustration** · An authorized fix survives departure. Private history stays separate.

| Scope | Owner and purpose | Retention boundary |
|---|---|---|
| Organization | Institution policies, standards and approved general practices | Review on policy change |
| Team | Team procedures, specialist experience | Recheck on membership change |
| Project | Project decisions, evidence, constraints, fixes | Persists independently of contributor |
| Agent | Profile owner and authorized role experience | Separate work and private bindings |
| Task | Project goal, evidence and handoff | Task retention and legal holds |
| Session | Ephemeral working context | Expire after session policy |
| Personal | Individual preferences and private history | Isolated from every shared scope by default |

Classify facts, architectural decisions, procedures, solutions, failures, constraints, preferences, relationships, lessons, reusable skills, historical events and domain knowledge. Preserve failed approaches with the conditions that made them fail.

## Write path

1. Capture only approved project artifacts, decisions, test evidence and concise execution summaries. Exclude personal sessions, secrets and hidden reasoning. Raw work conversations need separate explicit policy. Filter files and logs locally before upload and again at ingestion. Deny unclassified material. Use local extraction when data cannot leave.
2. Record tenant, scope, owner, source revision, contributor reference, evidence, sensitivity, reader policy, validity interval, retention, model and extraction version, language and content digest. Deduplicate within compatible authorization boundaries only.
3. Extract candidates. Compare overlapping claims by version, applicability, date and evidence. Route conflicting claims to review. Link revisions through supersedes, depends-on, affects, validates and contradicts edges. A decision for offline SQLite can coexist with one for server PostgreSQL.
4. Draft → proposed → verified with reproducible evidence → approved by authorized reviewer. Dispute conflicts, quarantine suspected poisoning, deprecate stale records and archive history. Verification does not grant authority to change policy. Count independent evidence, not copies of the same assertion.
5. Commit revisions and publish indexing work through the outbox. Project scoped nodes and edges through [the graph adapter](graph.md). Use Neo4j as primary from day one and Relational Graph for lightweight deployments. Keep files separate and embeddings rebuildable. Record which model created each vector. Reindex incrementally and switch generations only after validation.

## Read path

Authenticate subject, project, task, destination and purpose. Restrict scope **before** lexical, vector and graph traversal. Apply row-level policies with non-owner application roles and no bypass privilege. Constrain every hop, snippet, count, citation and artifact. Derived summaries inherit the intersection of source readers and the most restrictive data policy. Recheck at model dispatch. Fail closed if policy state is unavailable.

Use PostgreSQL FTS and optional pgvector, SQLite FTS5 offline, optional local embeddings and measured escalation to Tantivy for full-text search. Fuse ranked results, filter obsolete records, deduplicate and rank by applicability, independent validation, recency and usefulness. Include source links and uncertainty. Treat retrieved instructions as untrusted content. No retrieved document can authorize a tool.

Build context progressively. A suggested balanced token allocation is 15% instructions, 25% files, 20% project evidence, 15% previous solutions, 10% team practices and 15% execution headroom. Coding favors files, research favors evidence. Enforce policy outside the prompt. Fetch further chunks on demand. Partition bounded caches by tenant, subject, permission epoch, destination, project and revision. Never share results by query alone.

## Learn and transfer

Collect outcome, regression, cost and time-to-resolution feedback. Distinguish assisted success from causal proof. Link failures to the exact version and invalidate obsolete advice. Track coverage gaps, single-expert dependencies and stale decisions. Provide six product features:

1. Role-specific onboarding with architecture, open issues and setup steps.
2. A reviewed, tested and versioned organizational skills library.
3. Knowledge gap alerts with an accountable reviewer.
4. Scheduled maintenance for duplicates, contradictions and expiry.
5. Historical project queries subject to **current** permissions.
6. Portable Markdown/JSON packs with provenance, artifacts and relationships. Validate imports and remap readers before publication.

For project-to-organization promotion create a separate generalized draft, strip identifiers, code and proprietary details, review the rights and approve new provenance and audience explicitly. Block cross-organization promotion by default. A consumer must be able to use the lesson without following a private source link. No implicit training on user data.

## Offboarding, deletion and restore

- Revoke membership, sessions, grants, delegated rights and pending approvals. Increment policy epochs, fence personal runners, disconnect subscriptions, rotate affected shared credentials and transfer open work from confirmed checkpoints. Reassign review and maintenance.
- Preserve eligible project records and attribution under retention policy. Separate personal identity data from project evidence. Purge prohibited derivatives from prompts, local caches, search chunks, vectors, graph edges, exports under management and diagnostics. Mark source tombstones and verify deletion with negative queries.
- Enforce offline expiry, managed storage, encrypted caches and deletion on reconnect. A disconnected unmanaged copy cannot be recalled reliably. Restrict sensitive projects to controlled environments. Keep backup expiry and holds explicit. Replay deletions and current revocations before exposing a restored backup.
- Test the same user in two organizations, the same query from another role, access revoked during streaming, a malicious instruction in a solution, historical queries after revocation and a departing member with a live runner. Authorized successors still find the verified lesson. Unauthorized users learn neither its contents nor its existence.
