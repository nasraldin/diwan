# 02 · Product requirements (PRD)

Version 0.4 · 30 December 2026 · [ADR-0033](adr/0033-diwan.md) governs the target. Older screen references describe capabilities and beta behavior only.

Requirement IDs (`FR-xx`) are referenced from the [roadmap](15-roadmap-and-tasks.md) and [screen specs](screens/README.md).

## Current architecture requirements

[Cross-domain decisions](diwan/reviews.md) · FR-524–583 link to review fixtures and proposed DIW-1035–1040. Gates identify the first test fixture, not delivery status.

| Requirement | Contract | Acceptance | Gate |
|---|---|---|---|
| FR-120 | [Local and team operation](diwan/system.md) | Reconnect from a cursor and migrate ownership without two writers | G1, G3 |
| FR-121 | [Distributed supervision](diwan/teams.md) | Resolve or delegate a blocked job while respecting device grants | G3 |
| FR-122 | [Persistent agents](diwan/runtime.md) | Keep identity across model changes and record explicit reassignment | G4 |
| FR-123 | [Durable execution](diwan/transfer.md) | Restore confirmed progress and reject stale and duplicate effects | G4 |
| FR-124 | [Organizational memory](diwan/memory.md) | Keep a verified lesson after offboarding and deny private retrieval | G5 |
| FR-125 | [User-defined presentation](diwan/workspaces.md) | Default to Majlis. Install an agent-designed style in the same selector and switch during a live run without losing drafts or changing permissions | G2 |
| FR-126 | [Replaceable modules](diwan/registries.md) | Activate and roll back compatible extensions with bounded resources | G1–G5 |
| FR-127 | [Long sessions](diwan/performance.md) | Publish comparable startup, scale, leak and recovery evidence | G6 |
| FR-128 | [Migration](diwan/delivery.md) | Replace each beta path once, fence old writers and prove deletion and recovery | G0–G6 |
| FR-129 | [Installation presets](diwan/setup.md) | Offer six editable presets plus Custom. Preselect Personal Balanced and Majlis. Allow Lite with Neo4j. | G1, G2 |
| FR-130 | [Component lifecycle](diwan/lifecycle.md) | Validate dependencies, ownership, scheduled and on-demand startup, idle drain and rollback. | G1, G5 |
| FR-131 | [Adaptive resources](diwan/lifecycle.md) | Explain hardware recommendations and reduce optional work under pressure. | G1, G6 |
| FR-132 | [Configuration migration](diwan/lifecycle.md) | Dry run and restore compatible authority, placement and graph changes without duplicate writers. | G3, G6 |
| FR-133 | [Portable preferences](diwan/setup.md) | Save custom presets, export and import without secrets, enforce organization settings. | G2, G3 |
| FR-134 | [Assisted changes](diwan/setup.md) | Review AI suggestions and marketplace components through the same permission checks. | G4, G6 |
| FR-135 | [Offline installation](diwan/setup.md) | Validate a complete platform-specific bundle without contacting a public service. | G6 |
| FR-136 | [Mission authority](diwan/supervision.md) | Reject an expired or widened mission and preserve authorized work. | G3 |
| FR-137 | [Delegation](diwan/supervision.md) | Reject cyclic delegation, excess depth and child budget expansion. | G3 |
| FR-138 | [Rolling planning](diwan/supervision.md) | Replan a blocked dependency and require real integration after a mock. | G1, G4 |
| FR-139 | [Scheduling](diwan/supervision.md) | Filter before ranking, respect WIP and prevent starvation. | G3 |
| FR-140 | [Decision journal](diwan/controls.md) | Reject changed approvals and explain a decision using scoped evidence. | G3 |
| FR-141 | [Cost controls](diwan/controls.md) | Race ten reservations, replay receipts and reconcile unknown charges. | G3 |
| FR-142 | [Independent quality](diwan/controls.md) | Reject self-review, stale tests and unilateral baseline changes. | G4, G6 |
| FR-143 | [Recovery ladder](diwan/continuity.md) | Resolve a live but stalled tool while keeping unrelated work active. | G4 |
| FR-144 | [Attempt limits](diwan/continuity.md) | Detect loops and preserve task-wide caps across transfers. | G4 |
| FR-145 | [Durable supervision](diwan/continuity.md) | Restart mid-effect and fence stale leaders without blind retries. | G1, G3 |
| FR-146 | [Learning](diwan/continuity.md) | Validate lessons before promotion and recheck access after departure. | G5 |
| FR-147 | [Operator control](diwan/continuity.md) | Show pending takeovers, stale views and emergency stop acknowledgments. | G2, G4 |
| FR-148 | [Away and notifications](diwan/continuity.md) | Route four priorities and expire a substitute without granting authority. | G3 |
| FR-149 | [Supervisor catalogue](diwan/registries.md) | Resolve S01–48 once and verify all eight ownership invariants. | G1–G5 |
| FR-150 | [Additional capabilities](diwan/continuity.md) | Exercise X1–X8 independently including negative side-effect checks. | G4–G6 |
| FR-151 | [Supervisor qualification](diwan/supervisor-benchmarks.md) | Run scale, chaos, recovery and endurance fixtures with separate personal and fleet evidence. | G6 |
| FR-152 | [Enrollment and ownership](diwan/security.md) | Deny central expansion of a local grant and reject replayed enrollment. | G3 |
| FR-153 | [Identity and trust](diwan/security.md) | Separate all twelve identities and reject stale trust evidence. | G3 |
| FR-154 | [Authorization](diwan/security.md) | Resolve grants and locked rules on both sides of an effect. | G1, G3 |
| FR-155 | [Execution isolation](diwan/isolation.md) | Verify six classes and fail closed on unavailable controls. | G4 |
| FR-156 | [Security profiles](diwan/isolation.md) | Exercise seven profiles across all installations and optional providers. | G1, G4 |
| FR-157 | [Prompt injection defenses](diwan/data-trust.md) | Deny an unauthorized proposal even when detection is unavailable. | G4 |
| FR-158 | [Credential broker](diwan/data-trust.md) | Keep personal secrets off remote runners and verify rotation. | G3, G4 |
| FR-159 | [Network controls](diwan/data-trust.md) | Reject a prohibited recipient on an otherwise permitted service. | G4 |
| FR-160 | [Data protection](diwan/data-trust.md) | Carry restrictions through summaries, model routing, exports and restore. | G5 |
| FR-161 | [Knowledge integrity](diwan/data-trust.md) | Quarantine suspect evidence and reopen affected results. | G5 |
| FR-162 | [Trusted extensions and UI](diwan/data-trust.md) | Reject expanded rights and preserve native controls during layout failure. | G2, G4 |
| FR-163 | [Containment and revocation](diwan/security-operations.md) | Withdraw offline leases and resume only verified work. | G3, G4 |
| FR-164 | [Security Center](diwan/security-operations.md) | Limit incident visibility and preserve local stop on audit failure. | G2, G6 |
| FR-165 | [Security features](diwan/security-operations.md) | Demonstrate SEC-X1–10 with positive and negative evidence. | G3–G6 |
| FR-166 | [Security catalogue](diwan/registries.md) | Verify SEC01–60 and ten authority checks without duplicating stores. | G1–G5 |
| FR-167 | [Security qualification](diwan/security-benchmarks.md) | Record compatibility, denial, performance, soak and rollback results. | G6 |
| FR-168 | [Ownership](diwan/resources.md) | Track owner, budget, lifecycle, cost and release for every allocation. | G1 |
| FR-169 | [Hierarchical budgets](diwan/resources.md) | Charge shared costs once and preserve headroom at each scope. | G1, G3 |
| FR-170 | [Admission](diwan/resources.md) | Reserve fairly across projects and recheck local capacity before dispatch. | G3 |
| FR-171 | [Performance profiles](diwan/resources.md) | Start in Adaptive and change among six profiles without altering grants or installation. | G1, G2 |
| FR-172 | [Platform enforcement](diwan/resources.md) | Report actual controls and refuse work requiring unavailable limits. | G3, G4 |
| FR-173 | [Agent residency](diwan/resource-lifecycle.md) | Hibernate, release and resume from validated state without duplicate effects. | G4 |
| FR-174 | [Demand loading](diwan/resource-lifecycle.md) | Bound memory tiers and stop unused managed services after draining. | G1, G5 |
| FR-175 | [Presentation](diwan/resource-lifecycle.md) | Window histories and verify incremental updates against DIW-1017. | G0, G2 |
| FR-176 | [Pressure](diwan/resources.md) | Exercise five states, recovery delays and control capacity under saturation. | G3, G4 |
| FR-177 | [Redistribution](diwan/resource-operations.md) | Fence the source and verify destination grants, capacity and checkpoint before resuming. | G3, G4 |
| FR-178 | [Backpressure](diwan/resource-lifecycle.md) | Bound queues, isolate slow consumers and replay durable events in order. | G1, G3 |
| FR-179 | [Storage](diwan/resource-lifecycle.md) | Budget I/O and peak storage through maintenance and low disk conditions. | G5 |
| FR-180 | [Operator features](diwan/resource-operations.md) | Qualify RM-X1–10 with local veto and scoped diagnostics. | G2–G6 |
| FR-181 | [Client parity](diwan/resource-operations.md) | Use the same typed operations, authorization and evidence across clients. | G2–G4 |
| FR-182 | [Resource catalogue](diwan/resource-registry.md) | Register and test RM-01–48 against authoritative records. | G1–G6 |
| FR-183 | [Long-run qualification](diwan/performance.md) | Compare matched workloads through 90 days and publish regression and recovery evidence. | G6 |
| FR-184 | [Authority and placement](diwan/storage.md) | Keep one operational authority per project across all seven presets. | G1, G3 |
| FR-185 | [Ownership](diwan/storage.md) | Declare lifecycle, scope, budgets, version, recovery and export across twelve domains. | G1 |
| FR-186 | [Database policy](diwan/storage.md) | Bound transactions, pools, checkpoints and maintenance. Require consent before engine changes. | G1, G3 |
| FR-187 | [Timeline and branches](diwan/storage.md) | Seek 50 previews, virtualize and fork without copying the shared prefix. | G2 |
| FR-188 | [Commit and ordering](diwan/storage.md) | Commit state, scoped event and outbox atomically. Verify ordering and idempotent replay. | G1, G3 |
| FR-189 | [Streaming durability](diwan/storage.md) | Bound live chunks, recover acknowledged text and persist effect intent before execution. | G4 |
| FR-190 | [Temperature](diwan/data-lifecycle.md) | Promote on demand and honor pins, holds and active work across four tiers. | G5 |
| FR-191 | [Object storage](diwan/data-lifecycle.md) | Verify content, isolate deduplication and reconcile interrupted publication. | G1, G3 |
| FR-192 | [Retention](diwan/data-lifecycle.md) | Track withdrawal and purge through derivatives, devices and restore horizons. | G3, G5 |
| FR-193 | [Portable packages](diwan/data-lifecycle.md) | Export permitted data, verify staging and remap identities without importing authority. | G4 |
| FR-194 | [Recovery](diwan/data-lifecycle.md) | Drill promotion, rollback and isolated recovery against declared RPO and RTO. | G6 |
| FR-195 | [Team sync](diwan/synchronization.md) | Start in Adaptive Sync and exercise all six modes on authorized projections. | G2, G3 |
| FR-196 | [Offline conflict handling](diwan/synchronization.md) | Resume from scoped cursors or snapshots and preserve conflicting drafts. | G3 |
| FR-197 | [Withdrawal](diwan/synchronization.md) | Expire offline grants and refuse stale writes after departure or deletion. | G3 |
| FR-198 | [Unified search](diwan/retrieval.md) | Test twelve query families, Arabic and English, access, freshness and source links. | G5 |
| FR-199 | [Context assembly](diwan/retrieval.md) | Rebudget on model change without losing policy, evidence or recovery capacity. | G4, G5 |
| FR-200 | [Operator features](diwan/storage-operations.md) | Exercise DS-X1–10 and bounded maintenance under pressure. | G2–G6 |
| FR-201 | [Storage commands](diwan/storage-operations.md) | Verify typed CLI parity, plans, progress, cancellation and authorization. | G2–G6 |
| FR-202 | [Data catalogue](diwan/storage-registry.md) | Register DS-01–48 with owner, scope, lifecycle and evidence. | G1–G6 |
| FR-203 | [Storage qualification](diwan/storage-benchmarks.md) | Test historic growth to one billion events, saturation, faults and recovery. | G6 |
| FR-204 | [Identity and AI engine](diwan/ai-providers.md) | Separate eight entities and preserve agent identity across binding changes. | G1, G4 |
| FR-205 | [Entitlement](diwan/ai-providers.md) | Verify eight access methods and deny credential transfer or unverified automation. | G3 |
| FR-206 | [Provider contracts](diwan/ai-providers.md) | Qualify typed adapters, deadlines, cancellation and unsupported operations. | G1, G4 |
| FR-207 | [Capability evidence](diwan/ai-providers.md) | Resolve versions and distinguish declared, probed, observed, estimated, unknown and stale fields. | G4 |
| FR-208 | [Routing modes](diwan/ai-routing.md) | Start in Balanced, wait on Fixed and apply Local Only to all nine modes. | G2, G4 |
| FR-209 | [Route selection](diwan/ai-routing.md) | Filter before scoring, reserve before dispatch and explain decisions safely. | G3, G4 |
| FR-210 | [Phase routing](diwan/ai-routing.md) | Keep deterministic work native and preserve independent review. | G4 |
| FR-211 | [Context engineering](diwan/ai-context.md) | Build seven layers progressively with source references and mandatory policy. | G4, G5 |
| FR-212 | [Prompt reuse](diwan/ai-context.md) | Isolate reuse, verify hits and separate cache write and read costs. | G3, G5 |
| FR-213 | [Local inference](diwan/ai-context.md) | Check memory fit, license and consent, then load on demand and drain before eviction. | G4 |
| FR-214 | [Accepted cost](diwan/ai-economics.md) | Include failed attempts, QA, transfer and rework in comparable outcomes. | G3 |
| FR-215 | [Usage accounting](diwan/ai-economics.md) | Normalize counters, pin pricing and reconcile late charges once. | G1, G3 |
| FR-216 | [Provider health](diwan/ai-economics.md) | Bound probes, shared quota, cooldown, retries and gradual recovery. | G4 |
| FR-217 | [Model handoff](diwan/ai-economics.md) | Resume checkpoint 28 with one writer, confirmed evidence and remaining budget. | G4 |
| FR-218 | [Operator features](diwan/ai-operations.md) | Exercise AI-X1–10 with scoped evidence and no silent rollout. | G2–G6 |
| FR-219 | [Quality evaluation](diwan/ai-benchmarks.md) | Compare matched cohorts, attribute faults and qualify upgrades in isolation. | G5, G6 |
| FR-220 | [Client parity](diwan/ai-operations.md) | Verify CLI contracts, redacted explain, simulation and approved live operations. | G2, G4 |
| FR-221 | [AI catalogue](diwan/ai-registry.md) | Register AI-01–48 with canonical ownership and acceptance tests. | G1–G6 |
| FR-222 | [Platform overhead](diwan/ai-benchmarks.md) | Measure ten p95 targets independently from inference and end-to-end delay. | G6 |
| FR-223 | [AI resilience](diwan/ai-benchmarks.md) | Test load, transfers, counters, incidents and 90-day stability. | G6 |
| FR-224 | [Extension contracts](diwan/extensions.md) | Keep fourteen capabilities replaceable behind public APIs. | G1 |
| FR-225 | [Hybrid runtime](diwan/extensions.md) | Enforce host boundaries and refuse isolation downgrade. | G3, G4 |
| FR-226 | [Distribution](diwan/extensions.md) | Stage six source classes with offline verification and no unsolicited lookup. | G3 |
| FR-227 | [Extension admission](diwan/extensions.md) | Pin reviewed content and refuse silent permission growth. | G3 |
| FR-228 | [Dependency resolution](diwan/extensions.md) | Lock dependencies and reject cycles or unsafe removal. | G1, G4 |
| FR-229 | [Demand activation](diwan/extensions.md) | Release dormant resources and isolate failures. | G4 |
| FR-230 | [Extension continuity](diwan/extensions.md) | Drain old work and verify schema-safe rollback and uninstall. | G4 |
| FR-231 | [Tool mediation](diwan/tooling.md) | Authorize each effect and reconcile uncertain writes. | G3, G4 |
| FR-232 | [Progressive discovery](diwan/tooling.md) | Limit context to relevant authorized schemas. | G4 |
| FR-233 | [Bidirectional MCP](diwan/tooling.md) | Qualify client and server over stdio and Streamable HTTP. | G1, G4 |
| FR-234 | [MCP integrity](diwan/tooling.md) | Stop on identity, schema, description or scope drift. | G3 |
| FR-235 | [Skill portability](diwan/skills.md) | Load assets progressively with separate script grants. | G4 |
| FR-236 | [Scope resolution](diwan/skills.md) | Compile nine scopes without repository edits or escalation. | G3, G4 |
| FR-237 | [Extension builder](diwan/skills.md) | Reuse first and test generated packages before owner approval. | G2, G4 |
| FR-238 | [Reviewed learning](diwan/skills.md) | Retain approved knowledge while protecting personal drafts. | G5 |
| FR-239 | [Extension SDK](diwan/extensions.md) | Verify versioned bindings across three desktop systems. | G1, G6 |
| FR-240 | [Extension operations](diwan/extension-operations.md) | Exercise EXT-X1–10 and planned CLI parity. | G2–G6 |
| FR-241 | [Extension catalogue](diwan/extension-registry.md) | Verify EXT-01–48 against canonical owners. | G1–G6 |
| FR-242 | [Extension overhead](diwan/extension-benchmarks.md) | Measure twelve p95 budgets and qualify WASM hosts. | G6 |
| FR-243 | [Extension endurance](diwan/extension-benchmarks.md) | Test load, lifecycle churn, faults and 90-day retention. | G6 |
| FR-244 | [Communication core](diwan/communication.md) | Apply one Rust domain boundary to typed local and remote operations. | G1 |
| FR-245 | [Local communication](diwan/communication.md) | Verify embedded lifetime, socket and named pipe access and service independence. | G1, G4 |
| FR-246 | [Client parity](diwan/communication.md) | Exercise allowed and denied fixtures across clients and scoped MCP. | G2, G3 |
| FR-247 | [Runner transport](diwan/communication.md) | Test outbound enrollment, multiplexing, proxy fallback and revocation. | G3, G4 |
| FR-248 | [Event backbone](diwan/communication.md) | Recover durable outbox delivery without compulsory cluster services. | G1, G4 |
| FR-249 | [High availability](diwan/communication.md) | Fence leaders and recover from a reconnect storm. | G4, G6 |
| FR-250 | [Execution health](diwan/network-recovery.md) | Distinguish five signals and emit structured blockers immediately. | G4 |
| FR-251 | [Operation delivery](diwan/network-recovery.md) | Track ten states and reconcile unknown writes before retry. | G3, G4 |
| FR-252 | [Self-healing communication](diwan/network-recovery.md) | Reassign task 482 with current grants and reject stale commits. | G4 |
| FR-253 | [View subscriptions](diwan/network-streams.md) | Bound interest by active style and preserve mandatory control. | G2 |
| FR-254 | [Event continuity](diwan/network-streams.md) | Commit scoped cursors with data and stop at unhandled required events. | G1, G4 |
| FR-255 | [Backpressure](diwan/network-streams.md) | Isolate four planes and four priorities with fair bounded scheduling. | G4, G6 |
| FR-256 | [Agent messaging](diwan/network-streams.md) | Test twelve message types with scoped membership and loop limits. | G3, G4 |
| FR-257 | [Artifact transport](diwan/network-streams.md) | Resume verified ranges and dispatch cancellation during bulk transfer. | G4 |
| FR-258 | [Adaptive networking](diwan/network-operations.md) | Exercise eight profiles and independent health, expiry and renewal clocks. | G3, G4 |
| FR-259 | [Network operations](diwan/network-operations.md) | Verify NET-X1–10 and CLI parity with redacted evidence. | G2–G6 |
| FR-260 | [Session continuity](diwan/network-benchmarks.md) | Verify expiry, lock and revocation during continuous event flow. | G3 |
| FR-261 | [Communication registry](diwan/network-registry.md) | Map NET-01–48 to owners and canonical records. | G1–G6 |
| FR-262 | [Transport qualification](diwan/network-benchmarks.md) | Measure twelve p95 targets and compare optional transports and brokers. | G6 |
| FR-263 | [Network endurance](diwan/network-benchmarks.md) | Run scale, fault, integrity, cleanup and 90-day gates. | G6 |
| FR-264 | [Local observability](diwan/observability.md) | Keep ten responsibilities available offline without AI or graph access. | G1 |
| FR-265 | [Health contracts](diwan/observability.md) | Check twelve domains, freshness and four axes without waking sleeping services. | G1, G4 |
| FR-266 | [Independent supervision](diwan/observability.md) | Assign one restart owner and bound crash loops across restarts. | G4 |
| FR-267 | [Telemetry placement](diwan/telemetry.md) | Use native counters and optional OpenTelemetry integration without mandatory exporters. | G1 |
| FR-268 | [Diagnostic profiles](diwan/telemetry.md) | Default to Adaptive and expire all scoped increases across six profiles. | G4 |
| FR-269 | [Trace integrity](diwan/telemetry.md) | Correlate attempts, bound labels and avoid overlapping span double counts. | G1, G3 |
| FR-270 | [Retention and pressure](diwan/telemetry.md) | Apply class limits and expose dropped data independently of audit. | G3, G4 |
| FR-271 | [Flight recording](diwan/telemetry.md) | Bound pre/post capture and recover partial crash evidence. | G4 |
| FR-272 | [Private bundles](diwan/telemetry.md) | Redact before persistence and recheck exact export and destination consent. | G3 |
| FR-273 | [Stall diagnosis](diwan/self-healing.md) | Separate hard cycles, ordinary waits and process freezes. | G4 |
| FR-274 | [Cause analysis](diwan/self-healing.md) | Rank hypotheses with evidence and scoped dependencies when available. | G4 |
| FR-275 | [Recovery playbooks](diwan/self-healing.md) | Fence, protect and reconcile before repair. Verify sustained progress. | G3, G4 |
| FR-276 | [Safe modes](diwan/self-healing.md) | Exercise seven modes and restore Majlis without losing independent work. | G2, G4 |
| FR-277 | [Reliability memory](diwan/self-healing.md) | Review shared solutions, remove personal data and verify applicability. | G5 |
| FR-278 | [Operator experience](diwan/reliability-operations.md) | Exercise OBS-X1–10, CLI parity and five incident severities. | G2–G6 |
| FR-279 | [Service objectives](diwan/reliability-operations.md) | Calibrate SLOs, denominator coverage and error budgets. | G6 |
| FR-280 | [Operating cost](diwan/reliability-operations.md) | Reconcile canonical charges for diagnostics, recovery and rework. | G1, G4 |
| FR-281 | [Reliability catalogue](diwan/reliability-registry.md) | Verify OBS-01–48 and reuse existing evidence and ownership. | G1–G6 |
| FR-282 | [Performance Inspector](diwan/reliability-benchmarks.md) | Gate changes on overhead, retention, shutdown and twelve p95 budgets. | G2, G6 |
| FR-283 | [Endurance and chaos](diwan/reliability-benchmarks.md) | Exercise twenty fault classes and independent 90-day campaigns. | G6 |
| FR-284 | [Installation planning](diwan/distribution.md) | Verify bootstrap detection, consent, license and disk checks. | G1, G2 |
| FR-285 | [Topology and role](diwan/distribution.md) | Exercise eight roles and seven presets with independent Adaptive limits. | G2 |
| FR-286 | [Package boundaries](diwan/distribution.md) | Verify eleven units and supported platform formats. | G1, G6 |
| FR-287 | [Hosting](diwan/distribution-deployment.md) | Qualify native, Compose and isolated runner placement. | G4 |
| FR-288 | [Distributed deployment](diwan/distribution-deployment.md) | Fence leadership through zone loss and rolling upgrades. | G4 |
| FR-289 | [OCI and GitOps](diwan/distribution-deployment.md) | Verify minimal images and a single reconciliation authority. | G3, G4 |
| FR-290 | [Disconnected supply](diwan/distribution-deployment.md) | Rehearse complete offline media and client verification on mirror hits. | G3, G6 |
| FR-291 | [Update policy](diwan/distribution-updates.md) | Enforce channels, deadlines and ownership without privilege changes. | G3 |
| FR-292 | [Transactional update](diwan/distribution-updates.md) | Interrupt all thirteen steps and verify reconstructed bytes. | G4 |
| FR-293 | [Work continuity](diwan/distribution-updates.md) | Drain scoped components and reconcile unknown effects before dispatch. | G4 |
| FR-294 | [Release trust](diwan/distribution-updates.md) | Reject expired, untrusted and revoked artifacts including rollback. | G3 |
| FR-295 | [Progressive release](diwan/distribution-updates.md) | Promote identical digests only with sufficient cohort evidence. | G6 |
| FR-296 | [Recovery boundaries](diwan/distribution-migration.md) | Prove data compatibility and write coverage before any restore. | G4 |
| FR-297 | [Schema evolution](diwan/distribution-migration.md) | Fence resumable batches and gate destructive contraction. | G4 |
| FR-298 | [Installation transfer](diwan/distribution-migration.md) | Verify source fencing, privacy, reenrollment and history integrity. | G3, G4 |
| FR-299 | [Safe removal](diwan/distribution-migration.md) | Keep data by default and verify explicit purge scope. | G2, G3 |
| FR-300 | [Operator features](diwan/distribution-operations.md) | Test DIST-X1–10 and non-interactive consent behavior. | G2–G6 |
| FR-301 | [Distribution catalogue](diwan/distribution-registry.md) | Check DIST-01–48 against canonical owners. | G1–G6 |
| FR-302 | [Footprint and speed](diwan/distribution-benchmarks.md) | Measure ten size budgets, thirteen latency targets and idle CPU. | G6 |
| FR-303 | [Release resilience](diwan/distribution-benchmarks.md) | Exercise interruptions, scale and 90-day campaigns. | G6 |
| FR-304 | [Recovery boundaries](diwan/recovery.md) | Verify twelve responsibilities and independent offline startup. | G1, G2 |
| FR-305 | [Protected data](diwan/recovery.md) | Classify P0–P3 and preserve authorized local changes. | G1, G3 |
| FR-306 | [Backup modes](diwan/recovery.md) | Exercise twelve modes and reject incomplete dependency chains. | G4 |
| FR-307 | [Consistent points](diwan/recovery.md) | Match snapshots, objects and audit cursors before publication. | G1, G4 |
| FR-308 | [Backup efficiency](diwan/recovery.md) | Bound compression, streaming and compaction within one protection domain. | G4 |
| FR-309 | [Destinations](diwan/recovery.md) | Test adapters, failure independence and 3-2-1-1-0 coverage. | G3, G6 |
| FR-310 | [Recovery profiles](diwan/recovery-profiles.md) | Verify six objectives and all seven installation mappings. | G2, G6 |
| FR-311 | [Site continuity](diwan/recovery-profiles.md) | Test single authority through failure, partition and return. | G4 |
| FR-312 | [Backup permissions](diwan/recovery-trust.md) | Reject unauthorized restore, deletion and cross-user disclosure. | G3 |
| FR-313 | [Key custody](diwan/recovery-trust.md) | Recover from independent kit and test rotation and missing keys. | G3 |
| FR-314 | [Recovery drills](diwan/recovery-trust.md) | Prove eight exercises, isolation, teardown and overdue visibility. | G3, G6 |
| FR-315 | [Selective restore](diwan/recovery-continuity.md) | Recover one project at a covered instant and compare newer work. | G4 |
| FR-316 | [Progressive recovery](diwan/recovery-continuity.md) | Admit verified dependencies and measure full hydration separately. | G4 |
| FR-317 | [Portable agents](diwan/recovery-continuity.md) | Restore identity and checkpoint with fresh authorization. | G3, G4 |
| FR-318 | [Effect reconciliation](diwan/recovery-continuity.md) | Reconcile missing deployment outcomes and canonical charges. | G4 |
| FR-319 | [Recovery Center](diwan/recovery-operations.md) | Test DR-X1–10, readiness blockers and shared CLI plans. | G2–G5 |
| FR-320 | [Recovery catalogue](diwan/recovery-registry.md) | Check DR-01–48 against canonical sources. | G1–G6 |
| FR-321 | [Adaptive backup](diwan/recovery-benchmarks.md) | Reserve journal capacity and measure all eleven resource gates. | G4, G6 |
| FR-322 | [Scale and endurance](diwan/recovery-benchmarks.md) | Exercise 10 GB through 100 TB and 90 days of mixed operation. | G6 |
| FR-323 | [Disaster qualification](diwan/recovery-benchmarks.md) | Exercise twenty fault cases and eight release blockers. | G6 |
| FR-324 | [Independent identity](diwan/identity.md) | Verify twelve identity boundaries across self-hosted servers. | G1 |
| FR-325 | [Account linking](diwan/identity.md) | Require both proofs and reject email-only merges. | G3 |
| FR-326 | [Provider integration](diwan/identity.md) | Exercise sign-in, directory mapping, SCIM replay and outages. | G3 |
| FR-327 | [Organization structure](diwan/identity.md) | Share projects across teams without crossing tenant boundaries. | G1 |
| FR-328 | [Agent ownership](diwan/identity-sharing.md) | Test four forms, explicit transfer and preserved exclusions. | G3, G4 |
| FR-329 | [Sharing modes](diwan/identity-sharing.md) | Require consent and test all ten sharing modes. | G3 |
| FR-330 | [Binding isolation](diwan/identity-sharing.md) | Enforce independent grants, 12 GB device ceiling and tenant billing. | G4 |
| FR-331 | [Memory release](diwan/identity-sharing.md) | Check nine memory scopes and approved provenance across derivatives. | G5 |
| FR-332 | [Authorization](diwan/identity-access.md) | Enforce six policy inputs and local veto before effects. | G3 |
| FR-333 | [Tenant context](diwan/identity-access.md) | Reject stale sessions, policy revisions and foreign selectors. | G3 |
| FR-334 | [Tenant placement](diwan/identity-access.md) | Test three placements, pools, caches, graphs and background jobs. | G3, G6 |
| FR-335 | [Administrative roles](diwan/identity-administration.md) | Retain four installation roles and constrain fifteen templates. | G3 |
| FR-336 | [Onboarding](diwan/identity-administration.md) | Validate invitation and group mapping without implicit sharing. | G3 |
| FR-337 | [Offboarding](diwan/identity-administration.md) | Reconcile ten steps and outstanding offline copies. | G4 |
| FR-338 | [Administration Center](diwan/identity-administration.md) | Scope twenty modules and keep ordinary collaboration in Community. | G2, G3 |
| FR-339 | [Identity features](diwan/identity-operations.md) | Verify IAM-X1–10 and explicit CLI targets. | G2 |
| FR-340 | [Context switching](diwan/identity-operations.md) | Isolate windows, stale replies, drafts and federated search. | G2, G3 |
| FR-341 | [Identity catalogue](diwan/identity-registry.md) | Map IAM-01–48 to canonical owners and evidence. | G1–G6 |
| FR-342 | [Identity performance](diwan/identity-benchmarks.md) | Qualify twelve targets and twelve independent scale campaigns. | G6 |
| FR-343 | [Isolation qualification](diwan/identity-benchmarks.md) | Exercise twenty scenarios and eight release blockers. | G6 |
| FR-344 | [Workspace styles](diwan/ui-design.md) | Keep Majlis default and verify equivalent actions across all renderers. | G2 |
| FR-345 | [Customization levels](diwan/ui-design.md) | Validate eight levels and bounded composition with sixteen primitives. | G2 |
| FR-346 | [Design tokens](diwan/ui-design.md) | Resolve overrides, contrast, localized type and motion policies. | G2 |
| FR-347 | [Responsive parity](diwan/ui-design.md) | Verify pen, touch, keyboard and accessible alternatives on each client. | G2 |
| FR-348 | [Agent design](diwan/ui-packages.md) | Build a private Saha preview with sanitized inputs and no effects. | G3 |
| FR-349 | [Style installation](diwan/ui-packages.md) | Install once, update by revision and remove during a live run. | G2 |
| FR-350 | [Widget contracts](diwan/ui-packages.md) | Reject executable payloads and isolate reviewed behaviors. | G3 |
| FR-351 | [Client state](diwan/ui-runtime.md) | Preserve edits, selection, terminal identity and contiguous streams. | G4 |
| FR-352 | [Live activation](diwan/ui-runtime.md) | Stage within budget and recover from first frame failure. | G2, G4 |
| FR-353 | [Incremental rendering](diwan/ui-runtime.md) | Window rows and invalidate only affected projections. | G2 |
| FR-354 | [UI resource governor](diwan/ui-runtime.md) | Throttle heavy widgets and verify disposal after switching. | G6 |
| FR-355 | [Trusted controls](diwan/ui-runtime.md) | Preserve stop, consent and safe reset through failed activation. | G3 |
| FR-356 | [Workspace features](diwan/ui-operations.md) | Exercise UI-X1–12 with synthetic fixtures. | G2 |
| FR-357 | [Style resolution](diwan/ui-operations.md) | Test scoped preferences and opt-in routing with interruption guards. | G2 |
| FR-358 | [Workspace scenes](diwan/ui-operations.md) | Restore multiple windows after a missing display without replay. | G4 |
| FR-359 | [Workspace CLI](diwan/ui-operations.md) | Check target commands against the same policy and selection rules. | G3 |
| FR-360 | [Workspace publication](diwan/ui-packages.md) | Review sharing separately and require recipient opt-in. | G5 |
| FR-361 | [UI catalogue](diwan/ui-registry.md) | Trace UI-01–48 to authoritative records and checks. | G1–G6 |
| FR-362 | [UI performance](diwan/ui-benchmarks.md) | Qualify sixteen objectives and thirteen scale campaigns. | G6 |
| FR-363 | [UI release gates](diwan/ui-benchmarks.md) | Require eighteen checks and measured impact evidence. | G6 |
| FR-364 | [Session identity](diwan/sessions.md) | Detach and replace providers without duplicating history or execution. | G1 |
| FR-365 | [Session types](diwan/sessions.md) | Verify twelve compositions and explicit capability limits. | G1 |
| FR-366 | [Typed chat content](diwan/session-chat.md) | Render allowed blocks and invalidate edited action cards. | G2, G3 |
| FR-367 | [Conversation branching](diwan/session-chat.md) | Fork by revision and replay without effects. | G1, G5 |
| FR-368 | [Context management](diwan/session-chat.md) | Retokenize eight levels and remove revoked sources. | G5 |
| FR-369 | [Streaming fairness](diwan/session-streams.md) | Preserve P0 capacity under queue pressure and deduplicate chunks. | G2 |
| FR-370 | [Session residency](diwan/session-streams.md) | Bound six states and retain scroll anchors without full-history work. | G2 |
| FR-371 | [History placement](diwan/session-streams.md) | Rotate segments under quotas without losing required evidence. | G4 |
| FR-372 | [Device synchronization](diwan/session-streams.md) | Rebuild expired cursors and preserve divergent drafts. | G4 |
| FR-373 | [Terminal host](diwan/session-terminal.md) | Compare Unix PTY and ConPTY screens and read-only console behavior. | G2 |
| FR-374 | [Terminal authority](diwan/session-terminal.md) | Verify seven sharing levels, fourteen permissions and one writer epoch. | G3 |
| FR-375 | [Interactive adapters](diwan/session-terminal.md) | Identify blockers across four interfaces without trusting prompt text. | G3 |
| FR-376 | [Session continuity](diwan/session-recovery.md) | Exercise six recovery levels and disclose lost state. | G4 |
| FR-377 | [Execution handoff](diwan/session-recovery.md) | Fence old attempts, reconcile receipts and verify checkpoint contents. | G4 |
| FR-378 | [Session Center](diwan/session-operations.md) | Check cross-style visibility and scoped CLI targets. | G2, G3 |
| FR-379 | [Session profiles](diwan/session-operations.md) | Keep Balanced default and validate all six sets of limits. | G1, G6 |
| FR-380 | [Session features](diwan/session-operations.md) | Exercise SES-X1–12 with scoped synthetic fixtures. | G2–G6 |
| FR-381 | [Session catalogue](diwan/session-registry.md) | Map SES-01–48 to canonical authorities and checks. | G1–G6 |
| FR-382 | [Session performance](diwan/session-benchmarks.md) | Qualify twenty objectives and seventeen campaigns. | G6 |
| FR-383 | [Session endurance](diwan/session-benchmarks.md) | Compare days 1, 7, 30 and 90 and inject recovery failures. | G6 |
| FR-384 | [Project scope](diwan/projects.md) | Create repository-free work and register sixteen extensible item types. | G1 |
| FR-385 | [Task identity](diwan/projects.md) | Preserve scope, acceptance and spend across attempt and PR replacements. | G1 |
| FR-386 | [Board projections](diwan/projects.md) | Verify twelve views against shared commands and scoped state. | G2 |
| FR-387 | [Workflow policy](diwan/projects.md) | Exercise eight methods and validate transitions, sprint carry-over and WIP. | G1 |
| FR-388 | [Project scheduling](diwan/projects.md) | Reject dependency cycles and concurrent duplicate reservations. | G1 |
| FR-389 | [Repository adapters](diwan/project-git.md) | Check host capabilities, offline work and field ownership on sync. | G3, G4 |
| FR-390 | [Git safety](diwan/project-git.md) | Protect user refs and enforce branch, signing and publication policy. | G3 |
| FR-391 | [Change sets](diwan/project-git.md) | Reconcile partial multi-repository delivery and compatibility evidence. | G4 |
| FR-392 | [Workspace ownership](diwan/project-worktrees.md) | Isolate each writing attempt and fence stale agents. | G3 |
| FR-393 | [Workspace reclamation](diwan/project-worktrees.md) | Verify nine pool states, trusted caches and dirty-root preservation. | G4 |
| FR-394 | [Conflict prediction](diwan/project-conflicts.md) | Evaluate ten overlap levels and show incomplete impact coverage. | G5 |
| FR-395 | [Conflict repair](diwan/project-conflicts.md) | Retain both sides and requalify all six repair classes. | G4 |
| FR-396 | [Review independence](diwan/project-integration.md) | Bind twenty quality gates to current evidence and reviewers. | G3 |
| FR-397 | [Integration queue](diwan/project-integration.md) | Reject stale candidates and verify published tree and lineage. | G4 |
| FR-398 | [Project rollback](diwan/project-integration.md) | Exercise seven recovery boundaries without erasing user work. | G4 |
| FR-399 | [Project profiles](diwan/project-operations.md) | Apply Balanced and constrain all six profiles under current authority. | G1 |
| FR-400 | [Project features](diwan/project-operations.md) | Exercise PM-X1–12 and scoped CLI parity. | G2–G6 |
| FR-401 | [Project catalogue](diwan/project-registry.md) | Trace PM-01–48 to canonical owners and acceptance checks. | G1–G6 |
| FR-402 | [Project scale](diwan/project-benchmarks.md) | Measure twenty objectives, eighteen campaigns and Git CLI versus gix reads. | G6 |
| FR-403 | [Project resilience](diwan/project-benchmarks.md) | Inject sixteen failures and report continuous 90-day evidence. | G6 |
| FR-404 | [Execution boundaries](diwan/environments.md) | Match operations to L0–L5 and verify zero eager guest starts. | G1, G3 |
| FR-405 | [Provider readiness](diwan/environment-providers.md) | Prove guest, command, tool and driver readiness independently. | G4 |
| FR-406 | [Platform matrix](diwan/environment-providers.md) | Verify versioned host, guest, ISA and enforcement combinations. | G4 |
| FR-407 | [Marsa Bridge](diwan/environment-providers.md) | Test independent operation and brokered opt-in without global context changes. | G4 |
| FR-408 | [Execution placement](diwan/environment-providers.md) | Filter mandatory controls and recheck after atomic reservation. | G3 |
| FR-409 | [Environment declarations](diwan/environment-provisioning.md) | Detect inert inputs and validate platform locks and policy diffs. | G1 |
| FR-410 | [Environment pools](diwan/environment-provisioning.md) | Exercise five readiness stages and cancel stale predictions. | G4 |
| FR-411 | [Environment caches](diwan/environment-provisioning.md) | Validate ten caches and prevent cross-trust promotion. | G3 |
| FR-412 | [Environment admission](diwan/environment-resources.md) | Verify enforced limits, pressure recovery and accounting. | G3 |
| FR-413 | [Service broker](diwan/environment-resources.md) | Test six binding modes and isolated retirement. | G3 |
| FR-414 | [Environment connectivity](diwan/environment-resources.md) | Exercise eight network modes, preview expiry and secret revocation. | G3 |
| FR-415 | [Lifecycle ownership](diwan/environment-continuity.md) | Replay transitions and preserve resources of all five owners. | G4 |
| FR-416 | [Execution transfers](diwan/environment-continuity.md) | Verify four modes and rejection of stale writers. | G4 |
| FR-417 | [Environment Center](diwan/environment-continuity.md) | Test read-only attach, takeover and last detach. | G2, G4 |
| FR-418 | [Environment cleanup](diwan/environment-continuity.md) | Reconcile all three paths and quarantine uncertain resources. | G4 |
| FR-419 | [Environment profiles](diwan/environment-operations.md) | Exercise six profiles with Adaptive as default. | G1 |
| FR-420 | [Environment features](diwan/environment-operations.md) | Verify ENV-X1–12 and CLI parity under scoped grants. | G2–G6 |
| FR-421 | [Environment catalogue](diwan/environment-registry.md) | Trace ENV-01–48 to existing authority and checks. | G1–G6 |
| FR-422 | [Environment scale](diwan/environment-benchmarks.md) | Measure 22 objectives and 18 campaigns across qualified providers. | G6 |
| FR-423 | [Environment resilience](diwan/environment-benchmarks.md) | Inject 20 faults and report continuous 90-day evidence. | G6 |
| FR-424 | [Quality authority](diwan/quality.md) | Separate builders, reviewers, evidence collectors and publication rights. | G1, G3 |
| FR-425 | [Independent verification](diwan/quality.md) | Exercise V0–V5 and reject delegated self-approval across model changes. | G3 |
| FR-426 | [Requirement-first testing](diwan/quality.md) | Version oracles and preserve manual observations and unresolved cases. | G1 |
| FR-427 | [Test integrity](diwan/quality-integrity.md) | Exercise sixteen signals and independently review proposed repairs. | G4 |
| FR-428 | [Mutation testing](diwan/quality-integrity.md) | Detect surviving critical behavior and distinguish inconclusive outcomes. | G4 |
| FR-429 | [Failure recovery](diwan/quality-integrity.md) | Preserve failing witnesses, classify six failure types and bound retries. | G4 |
| FR-430 | [Verified baselines](diwan/quality-regression.md) | Compare twelve regression categories under matched conditions. | G4 |
| FR-431 | [Test execution levels](diwan/quality-regression.md) | Exercise six stages independently of isolation levels. | G4 |
| FR-432 | [Impact selection](diwan/quality-regression.md) | Expand uncertain impact and compare selections against full runs. | G5 |
| FR-433 | [Specialist review](diwan/quality-review.md) | Select sixteen specialties by actual changes and retain dispositions. | G3 |
| FR-434 | [Evidence receipts](diwan/quality-review.md) | Validate source, attempt, inventory, candidate, scope and freshness. | G3 |
| FR-435 | [Gate evaluation](diwan/quality-review.md) | Reuse GQ-01–20 and invalidate dependent evidence on change. | G3, G4 |
| FR-436 | [Queued verification](diwan/quality-review.md) | Reject stale groups and prove required checks on the combined result. | G4, G6 |
| FR-437 | [Test adapters](diwan/quality-platforms.md) | Validate framework discovery, cancellation and normalized results. | G4 |
| FR-438 | [Real application checks](diwan/quality-platforms.md) | Exercise GPUI, four visual checks and required platform cells. | G2, G4 |
| FR-439 | [Quality profiles](diwan/quality-operations.md) | Apply six profiles and protect required evidence across budgets. | G1, G3 |
| FR-440 | [Quality Center](diwan/quality-operations.md) | Verify QA-X1–12, scoped drilldown and client parity. | G2–G6 |
| FR-441 | [Quality registry](diwan/quality-registry.md) | Trace QA-01–48 to canonical records and acceptance checks. | G1–G6 |
| FR-442 | [Quality performance](diwan/quality-benchmarks.md) | Measure fourteen objectives and sixteen campaigns including 90 days. | G6 |
| FR-443 | [Verification correctness](diwan/quality-benchmarks.md) | Inject ten prohibited outcomes and measure misses and false alarms. | G6 |
| FR-444 | [Delivery authority](diwan/devops.md) | Verify separation across eighteen modules and control-plane responsibilities. | G1 |
| FR-445 | [Stage bindings](diwan/devops.md) | Bind twelve stage types to mixed targets and retain partial status. | G1 |
| FR-446 | [CI orchestration](diwan/devops-pipelines.md) | Exercise native, external and hybrid pipelines with deduplicated receipts. | G4 |
| FR-447 | [Pipeline plans](diwan/devops-pipelines.md) | Round-trip YAML and visual definitions and reject unbounded graphs. | G1, G2 |
| FR-448 | [Immutable promotion](diwan/devops-pipelines.md) | Prove per-platform digest continuity and invalidate material changes. | G4 |
| FR-449 | [Release lifecycle](diwan/devops-pipelines.md) | Track channel, approvals and partial distribution independently. | G4 |
| FR-450 | [Target adapters](diwan/devops-infrastructure.md) | Prove private connections, GitOps ownership and optional Marsa operation. | G3, G4 |
| FR-451 | [Infrastructure planning](diwan/devops-infrastructure.md) | Check cost limits, version drift and manual changes before apply. | G3 |
| FR-452 | [Deployment permissions](diwan/devops-authority.md) | Test seventeen scopes and globally locked production Ask. | G3 |
| FR-453 | [Recovery authorization](diwan/devops-authority.md) | Reject expired, consumed or out-of-scope recovery and reconcile lost replies. | G3, G4 |
| FR-454 | [Rollout strategies](diwan/devops-recovery.md) | Exercise ten strategies including isolated shadow traffic. | G4 |
| FR-455 | [Health evaluation](diwan/devops-recovery.md) | Validate seven layers and block expansion on absent or unreliable signals. | G4 |
| FR-456 | [Deployment recovery](diwan/devops-recovery.md) | Verify ten recovery types and stop oscillation after failed recovery. | G4 |
| FR-457 | [Migration safety](diwan/devops-recovery.md) | Enforce six classes and preserve newer writes across schema changes. | G4 |
| FR-458 | [Incident response](diwan/devops-recovery.md) | Rehearse INC-2048 and separate recovery from root cause closure. | G4, G5 |
| FR-459 | [Deployment profiles](diwan/devops-operations.md) | Apply six profiles without relaxing authority and default to Balanced. | G1, G3 |
| FR-460 | [Deployment Center](diwan/devops-operations.md) | Test CD-X1–12 and equivalent CLI and UI authority. | G2–G6 |
| FR-461 | [Delivery registry](diwan/devops-registry.md) | Trace CD-01–48 to canonical records and acceptance checks. | G1–G6 |
| FR-462 | [Delivery performance](diwan/devops-benchmarks.md) | Measure seventeen objectives and seventeen campaigns including 90 days. | G6 |
| FR-463 | [Delivery failures](diwan/devops-benchmarks.md) | Inject eighteen faults and reject false or unauthorized outcomes. | G6 |
| FR-464 | [Continuous operations](diwan/infrastructure.md) | Verify separation of 24 modules and existing owners. | G1 |
| FR-465 | [Authorized sources](diwan/infrastructure-inventory.md) | Exercise three connection modes and partial coverage. | G1 |
| FR-466 | [Resource lifecycle](diwan/infrastructure-inventory.md) | Separate recreated names, scope, provenance and time. | G1 |
| FR-467 | [Living graph](diwan/infrastructure-inventory.md) | Verify twelve edge types and rebuild with current permissions. | G4 |
| FR-468 | [Impact analysis](diwan/infrastructure-inventory.md) | Withhold hidden paths and block on incomplete coverage. | G4 |
| FR-469 | [Diwan Node](diwan/infrastructure-platforms.md) | Prove independent modules and monitoring without execution. | G2 |
| FR-470 | [Host monitoring](diwan/infrastructure-platforms.md) | Test scoped sensors across Linux, Windows and macOS. | G2 |
| FR-471 | [Kubernetes observation](diwan/infrastructure-platforms.md) | Recover expired watches and detach on revocation. | G3 |
| FR-472 | [Controller ownership](diwan/infrastructure-platforms.md) | Respect GitOps, autoscaler and IaC field authority. | G3 |
| FR-473 | [Cloud integrations](diwan/infrastructure-platforms.md) | Qualify provider versions, limits, privacy and costs. | G3 |
| FR-474 | [Infrastructure predictions](diwan/infrastructure-intelligence.md) | Backtest twelve forecasts and suppress stale estimates. | G4 |
| FR-475 | [Service budgets](diwan/infrastructure-intelligence.md) | Distinguish request and time budgets and gate releases. | G4 |
| FR-476 | [FinOps and simulation](diwan/infrastructure-intelligence.md) | Balance costs and isolate digital twin scenarios. | G5 |
| FR-477 | [Operations authority](diwan/infrastructure-authority.md) | Verify O0 default, six modes, sixteen scopes and locked production Ask. | G3 |
| FR-478 | [Runbook safety](diwan/infrastructure-authority.md) | Fence writers, reconcile uncertain outcomes and verify independently. | G5 |
| FR-479 | [Infrastructure profiles](diwan/infrastructure-operations.md) | Exercise six profiles and default to Adaptive. | G2 |
| FR-480 | [Infrastructure Center](diwan/infrastructure-operations.md) | Verify INF-X1–12 and equivalent CLI and UI decisions. | G2–G6 |
| FR-481 | [Infrastructure registry](diwan/infrastructure-registry.md) | Trace INF-01–48 to canonical owners and acceptance checks. | G1–G6 |
| FR-482 | [Infrastructure performance](diwan/infrastructure-benchmarks.md) | Measure 21 objectives and 18 campaigns including 90 days. | G6 |
| FR-483 | [Operations failures](diwan/infrastructure-benchmarks.md) | Inject twenty faults and reject unauthorized outcomes. | G6 |
| FR-484 | [Interaction routing](diwan/interaction.md) | Exercise six methods and preserve denial across fallback. | G1 |
| FR-485 | [Worker lifecycle](diwan/interaction.md) | Prove lazy Rust orchestration and qualified worker boundaries. | G2 |
| FR-486 | [Browser automation](diwan/interaction-surfaces.md) | Verify eight modes, context separation and origin revalidation. | G2 |
| FR-487 | [Computer use](diwan/interaction-surfaces.md) | Test six modes across Windows, macOS and Linux without stealing input. | G2 |
| FR-488 | [Session isolation](diwan/interaction-surfaces.md) | Prove guest containment, reset and quarantine. | G2 |
| FR-489 | [Interaction authority](diwan/interaction-authority.md) | Test 24 scopes separately from business permissions. | G1 |
| FR-490 | [Protected authentication](diwan/interaction-authority.md) | Prove broker entry and private human handoff without secret exposure. | G1 |
| FR-491 | [Information flow](diwan/interaction-authority.md) | Reject injected instructions and block uncertain redaction. | G3 |
| FR-492 | [Exclusive control](diwan/interaction-authority.md) | Fence former controllers, private entry and emergency stop. | G4 |
| FR-493 | [Semantic screen](diwan/interaction-vision.md) | Exercise twelve visual responsibilities and reject stale references. | G3 |
| FR-494 | [Incremental vision](diwan/interaction-vision.md) | Validate dirty regions, cache invalidation and local routing. | G3 |
| FR-495 | [Visual QA](diwan/interaction-vision.md) | Protect baselines and verify supported layout combinations. | G5 |
| FR-496 | [Interaction verification](diwan/interaction-continuity.md) | Check IV0–IV5 independently of the executing actor. | G4 |
| FR-497 | [Durable interaction journal](diwan/interaction-continuity.md) | Reconcile lost Save responses without duplicating effects. | G1, G4 |
| FR-498 | [Session mobility](diwan/interaction-continuity.md) | Reattach, restore or reopen without transferring personal state. | G4 |
| FR-499 | [Workflow learning](diwan/interaction-operations.md) | Review demonstrations and stop healing on semantic change. | G5 |
| FR-500 | [Interaction Center](diwan/interaction-operations.md) | Verify INT-X1–12, six profiles and parity across CLI and layouts. | G5 |
| FR-501 | [Interaction registry](diwan/interaction-registry.md) | Trace INT-01–48 to existing contracts and acceptance checks. | G1–G6 |
| FR-502 | [Interaction performance](diwan/interaction-benchmarks.md) | Measure 20 objectives and 17 campaigns including 90 days. | G6 |
| FR-503 | [Interaction safety](diwan/interaction-benchmarks.md) | Inject 24 faults and verify eight release blockers. | G6 |
| FR-504 | [Workflow ownership](diwan/workflows.md) | Verify one execution authority and independent owners. | G0 |
| FR-505 | [Authoring](diwan/workflow-authoring.md) | Round-trip five authoring paths without changing plan identity. | G1 |
| FR-506 | [Natural language](diwan/workflow-authoring.md) | Require review of compiled intent, permissions, ambiguity and cost. | G5 |
| FR-507 | [Visual studio](diwan/workflow-authoring.md) | Verify accessible large-graph editing and layout isolation. | G5 |
| FR-508 | [Node contracts](diwan/workflow-authoring.md) | Validate 16 groups, typed ports and bounded control flow. | G3 |
| FR-509 | [Triggers](diwan/workflow-events.md) | Exercise 24 triggers and correlate composite gates by digest. | G3 |
| FR-510 | [Event delivery](diwan/workflow-events.md) | Verify inbox, outbox, cursors, backpressure and loop suppression. | G3 |
| FR-511 | [Scheduling](diwan/workflow-scheduling.md) | Validate twelve schedule types, DST, clock jumps and missed starts. | G2 |
| FR-512 | [Concurrent runs](diwan/workflow-scheduling.md) | Prove six overlap policies and fenced occurrence claims. | G2 |
| FR-513 | [Durable execution](diwan/workflow-runtime.md) | Release workers on waits and rotate history without losing signals. | G2 |
| FR-514 | [Workflow versions](diwan/workflow-runtime.md) | Validate five policies and preserve pending effects through migration. | G5 |
| FR-515 | [Effect identity](diwan/workflow-recovery.md) | Reconcile lost invoice responses at four identity boundaries. | G2 |
| FR-516 | [Automatic recovery](diwan/workflow-recovery.md) | Preserve retry budgets and verify compensation across reassignment. | G4 |
| FR-517 | [Workflow authority](diwan/workflow-authority.md) | Verify 24 scopes and revoke personal bindings on departure. | G5 |
| FR-518 | [Human approvals](diwan/workflow-authority.md) | Invalidate changed artifacts and preserve production Ask. | G5 |
| FR-519 | [Workflow operations](diwan/workflow-operations.md) | Verify WF-X1–12, six profiles and side-effect-free replay. | G6 |
| FR-520 | [Workflow registry](diwan/workflow-registry.md) | Trace WF-01–48 to authoritative records and checks. | G1–G6 |
| FR-521 | [Backend experiment](diwan/workflow-benchmarks.md) | Disqualify unsafe candidates before weighted comparison. | G4 |
| FR-522 | [Workflow performance](diwan/workflow-benchmarks.md) | Measure 21 objectives and 18 campaigns including 90 days. | G6 |
| FR-523 | [Workflow safety](diwan/workflow-benchmarks.md) | Inject 24 failures and verify protected recovery. | G6 |
| FR-524 | [Cost management, FinOps, token economics and budget intelligence](diwan/review-intelligence.md#p01) | Reconcile a timeout, late invoice, cache hit and duplicate charge against one cap. | G3 |
| FR-525 | [Agent intelligence, learning and continuous improvement](diwan/review-intelligence.md#p02) | Retract a bad lesson without exposing private examples. | G5 |
| FR-526 | [Agent performance, evaluation and leaderboards](diwan/review-intelligence.md#p03) | Compare blind reruns and flag small samples or manipulated scores. | G5 |
| FR-527 | [Agent creation, configuration and personality](diwan/review-intelligence.md#p04) | Clone, edit and retire an agent without inheriting secrets. | G1 |
| FR-528 | [Prompt engineering, prompt registry and versioning](diwan/review-intelligence.md#p05) | Reproduce a run with a previous prompt and capture redacted differences. | G5 |
| FR-529 | [Multi-agent communication, negotiation and consensus](diwan/review-intelligence.md#p06) | Partition peers and converge on one authorized assignment. | G5 |
| FR-530 | [Planning, reasoning and problem-solving strategies](diwan/review-intelligence.md#p07) | Invalidate a dependency mid-run and preserve valid completed work. | G4 |
| FR-531 | [Human-in-the-loop, feedback and intervention](diwan/review-intelligence.md#p08) | Race an expired approval against a user takeover. | G3 |
| FR-532 | [Knowledge retrieval, RAG, embeddings and semantic search](diwan/review-intelligence.md#p09) | Measure multilingual recall and revoked-source exclusion after reindexing. | G5 |
| FR-533 | [Local AI, GPU, inference and model management](diwan/review-intelligence.md#p10) | Run under memory pressure with no permitted cloud fallback. | G4 |
| FR-534 | [File management and workspace file system](diwan/review-tools.md#p11) | Rename a large tree during reconnect and verify scope and changes. | G2 |
| FR-535 | [Universal file viewer and preview engine](diwan/review-tools.md#p12) | Preview a malformed file within isolation and memory limits. | G2 |
| FR-536 | [Documents, artifacts and media management](diwan/review-tools.md#p13) | Delete a shared reference while preserving another authorized version. | G2 |
| FR-537 | [Code editor, IDE and language intelligence](diwan/review-tools.md#p14) | Interrupt a multi-file rename and recover unsaved edits. | G2 |
| FR-538 | [Codebase intelligence and architecture analysis](diwan/review-tools.md#p15) | Change one package and verify incremental impact against a clean scan. | G5 |
| FR-539 | [Database Studio and data management](diwan/review-tools.md#p16) | Cancel a large query and verify transaction outcome. | G3 |
| FR-540 | [API Studio, HTTP, GraphQL and gRPC testing](diwan/review-tools.md#p17) | Replay a collection with redacted secrets and blocked unauthorized calls. | G4 |
| FR-541 | [Requirements, specifications and product planning](diwan/review-tools.md#p18) | Trace one edit through plans, tests and acceptance. | G3 |
| FR-542 | [Documentation generation and release notes](diwan/review-tools.md#p19) | Generate notes from a release diff excluding unreleased changes. | G5 |
| FR-543 | [Universal search, command palette and navigation](diwan/review-tools.md#p20) | Search large histories after a grant change and measure latency. | G2 |
| FR-544 | [Notifications, attention and escalation management](diwan/review-connections.md#p21) | Route one unacknowledged alert during an outage without a storm. | G3 |
| FR-545 | [Telegram, WhatsApp, email and messaging integration](diwan/review-connections.md#p22) | Reject spoofed replies and duplicate callbacks. | G3 |
| FR-546 | [Voice, speech and multimodal interaction](diwan/review-connections.md#p23) | Demonstrate consent withdrawal and transcript deletion. | G3 |
| FR-547 | [External integrations and connector SDK](diwan/review-connections.md#p24) | Rotate credentials during a throttled sync and resume. | G3 |
| FR-548 | [Jira, Linear, ClickUp and project system integration](diwan/review-connections.md#p25) | Resolve simultaneous edits without sync loops. | G3 |
| FR-549 | [GitHub, GitLab, Bitbucket and code host integration](diwan/review-connections.md#p26) | Handle a force update, stale status and redelivered hook. | G3 |
| FR-550 | [Import, export and external data migration](diwan/review-connections.md#p27) | Interrupt and repeat an import, then verify a round trip. | G3 |
| FR-551 | [Real-time human collaboration and discussions](diwan/review-connections.md#p28) | Reconnect offline participants after membership changes. | G3 |
| FR-552 | [Calendar, meetings and time management](diwan/review-connections.md#p29) | Reschedule across daylight saving changes without leaking private events. | G3 |
| FR-553 | [Reports, dashboards and business intelligence](diwan/review-connections.md#p30) | Reconcile a filtered dashboard with its underlying authorized records. | G5 |
| FR-554 | [Desktop application and native OS integration](diwan/review-clients.md#p31) | Resume active work on all three systems and test keyboard focus. | G2 |
| FR-555 | [Web application and remote access](diwan/review-clients.md#p32) | Reconnect through a proxy after revocation and client upgrade. | G2 |
| FR-556 | [iOS, iPadOS and mobile companion](diwan/review-clients.md#p33) | Recover after suspension and reject expired push actions. | G2 |
| FR-557 | [Android and tablet architecture](diwan/review-clients.md#p34) | Rotate, suspend and reconnect a tablet during handoff. | G2 |
| FR-558 | [Diwan Notch, floating assistant and quick access](diwan/review-clients.md#p35) | Check screen sharing, focus restoration and unsupported displays. | G2 |
| FR-559 | [Settings, preferences and configuration center](diwan/review-clients.md#p36) | Explain a locked value and restore defaults across devices. | G2 |
| FR-560 | [Onboarding, setup wizard and first run](diwan/review-clients.md#p37) | Resume an offline Personal Lite install and opt into Neo4j. | G2 |
| FR-561 | [Accessibility, internationalization and RTL](diwan/review-clients.md#p38) | Complete approvals with keyboard and screen reader in Arabic and English. | G2 |
| FR-562 | [Design identity, branding and iconography](diwan/review-clients.md#p39) | Check legibility, contrast and icon variants at native sizes. | G2 |
| FR-563 | [Client feature parity and adaptive UX](diwan/review-clients.md#p40) | Map one end-to-end task to each client and expose gaps. | G2 |
| FR-564 | [Enterprise architecture and Community boundaries](diwan/review-governance.md#p41) | Run Community offline and verify documented boundaries. | G3 |
| FR-565 | [Licensing, entitlements and offline activation](diwan/review-governance.md#p42) | Exercise expiry and recovery while preserving data access. | G3 |
| FR-566 | [Marketplace and extension distribution](diwan/review-governance.md#p43) | Revoke a package, notify users and restore a safe version. | G3 |
| FR-567 | [Secrets, credentials, vault and key management](diwan/review-governance.md#p44) | Rotate during execution and verify logs and backups remain safe. | G3 |
| FR-568 | [Compliance, privacy and data governance](diwan/review-governance.md#p45) | Trace deletion through indexes, exports and restored backups. | G3 |
| FR-569 | [Audit, evidence and accountability](diwan/review-governance.md#p46) | Reconstruct a disputed action after access changes. | G3 |
| FR-570 | [Distributed systems, clustering and high availability](diwan/review-governance.md#p47) | Partition the leader and verify a single writer after failover. | G3 |
| FR-571 | [Device management and fleet administration](diwan/review-governance.md#p48) | Revoke an offline runner and reject stale work on return. | G3 |
| FR-572 | [Public SDKs, developer platform and API governance](diwan/review-governance.md#p49) | Run contract fixtures against independently versioned clients. | G3 |
| FR-573 | [Open-source governance and contribution model](diwan/review-governance.md#p50) | Walk an external contribution through review and release ownership. | G0 |
| FR-574 | [Architecture consistency and dependency audit](diwan/review-integration.md#p51) | Publish a dependency map with dispositions for conflicts. | G0 |
| FR-575 | [Registry consolidation and ownership audit](diwan/review-integration.md#p52) | Map every view to its owner and resolve duplicate writers. | G0 |
| FR-576 | [Technology stack and dependency finalization](diwan/review-integration.md#p53) | Record measured tradeoffs, licenses and rollback decisions. | G0 |
| FR-577 | [Monorepo, Rust workspace and package boundaries](diwan/review-integration.md#p54) | Build a vertical slice and reject forbidden dependency edges. | G0 |
| FR-578 | [Unified domain model and data contracts](diwan/review-integration.md#p55) | Round-trip fixtures across storage, API, CLI and UI. | G1 |
| FR-579 | [Global performance and resource budget audit](diwan/review-integration.md#p56) | Measure combined workloads, resource slopes and post-load recovery. | G6 |
| FR-580 | [Threat modeling and security architecture audit](diwan/review-integration.md#p57) | Map threats to controls, negative tests and residual risk owners. | G6 |
| FR-581 | [End-to-end integration and failure scenarios](diwan/review-integration.md#p58) | Replay a disconnect, takeover, restore and ambiguous external effect together. | G6 |
| FR-582 | [Implementation roadmap and development sequencing](diwan/review-integration.md#p59) | Verify dependencies, acceptance criteria and owners on the critical path. | G6 |
| FR-583 | [MVP scope, release strategy and production readiness](diwan/review-integration.md#p60) | Record explicit exclusions, release evidence and a rollback rehearsal. | G6 |

## 1. Scope and delivery

The product vision now includes a complete Community engineering platform and optional Enterprise governance modules ([ADR-0016](adr/0016-community-and-enterprise.md)). The [edition matrix](23-editions-and-commercial-boundary.md#2-feature-allocation) owns the allocation; this PRD owns requirements. The [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) owns current source status.

The table below describes the existing foundation delivery scope, not permanent exclusions from Community. The [Community expansion](#217-community-platform-expansion) after the existing requirements adds the broader product scope. New requirements do not change current contracts or APIs.

### Initial delivery scope

| Initial delivery | Later work or continuing non-goal |
|---|---|
| Owner account with password + passkey, first-run setup | Team membership, sharing and project RBAC are planned Community work |
| Workspaces → projects → board (Agentic Scrumban) | Additional-user access follows the collaboration/auth design |
| Projects created/imported on **GitHub, GitLab (cloud or self-hosted) or local only**, with Diwan-managed clones | Azure DevOps is planned Community integration scope; Bitbucket remains unscheduled |
| Diwan Assistant (chat, actions, provider fallback, basic mode) | |
| Multi-provider agent execution with failover | Training foundation models; mandatory hosted inference |
| Supervisor (dispatcher + planner agent) | Non-code project management |
| Policies, approvals, audit | Android app |
| Usage, credits and cost tracking | Billing |
| Notifications: in-app, push, Telegram, WhatsApp, email, webhook | Slack/Discord (later, via webhook) |
| Desktop app (macOS, Windows and Linux), iOS & iPadOS app, web client | Android app — Phase 6, on hold |
| Arabic + English built in, full RTL; owner-added languages and custom text ([21](21-languages-and-text.md), planned) | Diwan shipping and maintaining languages other than English and Arabic |

## 2. Functional requirements

### 2.1 Workspaces & projects
- **FR-01** Create, rename, archive workspaces (e.g. *Work*, *Home*). Each workspace has a colour, an icon and default policies.
- **FR-02** Create projects inside a workspace through the New project wizard ([S15](screens/S15-new-project.md)): **new** (Diwan creates the repository), **import** (existing GitHub/GitLab repo) or **local folder**. A project has one primary repository, a default branch, CI, context (summary, stack, commands, environments, sensitive paths, rules), default agents, gate rules and budget. Details: [17 §6](17-first-run-and-project-lifecycle.md).
- **FR-03** Projects can be paused (no new runs dispatched; running runs finish or pause per policy).
- **FR-04** Switch projects through the active style and an accessible command palette.

### 2.2 Board & work items
- **FR-05** Work items of type **Epic, Story, Task, Bug**, with title, description, acceptance criteria (checklist), labels, priority (P0–P3), estimate (S/M/L), dependencies, assignee profile (optional), linked branch/PR.
- **FR-06** Board columns per [05 · Agentic Scrumban](05-agentic-scrumban.md): Backlog → Ready → In Progress → Review → QA → Awaiting You → Done, with WIP limits.
- **FR-07** Dependencies: a task is *dependency-ready* only when all blockers are Done. Blocked tasks show what they wait for.
- **FR-08** Definition of Ready check before a task can enter Ready (criteria present, dependencies known, size ≤ M).
- **FR-09** Quick capture: create a backlog item from anywhere (⌘K, iOS share sheet, voice dictation, Telegram message to the bot).
- **FR-10** "Plan this" on an Epic/Story invokes the Planner agent, which proposes child tasks with acceptance criteria and dependencies; the user accepts, edits or rejects the proposal.

### 2.3 Agents, providers & runs
- **FR-11** [Provider connections](diwan/ai-providers.md) require verified entitlements. Track Active, Cooling, Exhausted, Disabled, Error and Unknown. Discovery never grants access.
- **FR-12** Agent profiles: name, role, instructions, skills, allowed tools, provider fallback chain, concurrency limit, budget. Built-in profiles ship for every role in [06](06-agents-and-providers.md).
- **FR-13** A logical run binds an agent to a task. Each placement has a fenced attempt with isolated state and ordered events. Preserve beta run identifiers during migration.
- **FR-14** Live run view: plain-language activity line, progress against acceptance criteria, cost so far, full log, optional live terminal.
- **FR-15** Controls on a run: pause, resume, stop, redirect (send a message), hand off to another agent.
- **FR-16** Agents can ask the human a question; the run waits (or continues on other work) until answered from any client or channel.
- **FR-17** Detect limits and optional reset times, checkpoint and cool the affected scope. Fixed waits. Reconcile effects and recheck all constraints before any authorized alternative.
- **FR-18** Resume from a verified portable checkpoint. Git commits and HANDOFF.md are supporting evidence for repository tasks. Only publish through authorized actions.

### 2.4 Supervisor

FR-136–151 refine these core behaviors. Apply the [mission exercise](diwan/supervision.md#a-21-day-acceptance-exercise) and [recovery drills](diwan/supervisor-benchmarks.md#failure-matrix) before enabling unattended work.
- **FR-19** Dispatcher assigns dependency-ready tasks to agent profiles by role match, provider availability, budget, concurrency and WIP limits.
- **FR-20** Planner/manager agent is invoked on demand for: breaking down work, re-planning after failure, triaging blocked tasks, daily catch-up summary, weekly retro.
- **FR-21** A planner never owns project state. On failure apply [authorized recovery](diwan/ai-economics.md), preserving Fixed and Local Only restrictions.

### 2.5 Review, QA & delivery
- **FR-22** Every implementation produces a change request (GitHub PR, GitLab MR, or Diwan review for local-only projects). Review agent comments on it; QA agent maps each acceptance criterion to evidence (test, log line, screenshot).
- **FR-23** CI status is ingested from the code host (GitHub checks, GitLab pipelines) or from the local test run for local-only projects; CI is the source of truth for "tests pass".
- **FR-24** Gate rules decide what needs human approval (e.g. merge to main, migrations, infra paths, new dependencies).
- **FR-25** Merge happens through the code host (or locally for local-only projects) — by the user, or by Diwan when the policy for that action is Auto.

### 2.6 Settings & policies
- **FR-26** Every setting is schema-defined and editable from desktop, iOS (subset), web and CLI with the same API.
- **FR-27** Scopes with inheritance and locks; "explain" shows the effective value and where it comes from.
- **FR-28** Action catalog with modes Off/Ask/Notify/Auto and conditions (paths, labels, diff size, cost, branch, time).
- **FR-29** Presets (Supervised, Balanced, Autopilot), Away mode, quiet hours, kill switches.
- **FR-30** Every setting change and every decision is audited, versioned and reversible; dry-run of policies against past runs.

### 2.7 Approvals
- **FR-31** Approval request shows what, why (policy that triggered it), evidence, cost and risk, with actions: Approve once · Always allow here · Deny (with note) · Edit & approve.
- **FR-32** "Always allow here" creates a scoped rule (shown before saving).
- **FR-33** Approvals can be answered from desktop, iOS (Face ID for high-risk), web, Telegram (low/medium risk only by default), email link.
- **FR-34** Expiry closes an approval without execution. Deny or escalate to a new request. Restart, replay and late responses must never grant permission.

### 2.8 Notifications
- **FR-35** In-app notification centre (desktop panel, iOS inbox, web) with Needs you / Updates / Info, grouped per task, read state synced everywhere.
- **FR-36** Channels: APNs push, Telegram bot, WhatsApp Business, email, webhook. Routing rules by severity, workspace, project and event, with escalation and digests.
- **FR-37** Delivery log for every notification.

### 2.9 Usage & credits
- **FR-38** Tokens and cost recorded per run; rolled up per task, project, workspace, agent and provider account.
- **FR-39** Show reported subscription usage separately from API equivalents. Mark estimated remaining allowance with source and confidence or show Unknown.
- **FR-40** [Reserve project, agent and daily limits](diwan/controls.md#reserve-before-dispatch) before dispatch. `budget.exceed` requests a separately authorized change.

### 2.10 Skills & plugins
- **FR-41** Skills registry with scopes (global, workspace, project, agent) compiled to each agent's native format by the runner.

### 2.11 Clients
- **FR-42** Native desktop across macOS, Linux and Windows with terminals, review, user-defined layouts and independent service lifetime.
- **FR-43** iOS: Home, Inbox, approvals, questions, live runs, board (read + move), usage, key settings, Live Activities, widgets.
- **FR-44** Responsive React web client shares versioned commands, authorization and presentation semantics. Report unsupported capabilities explicitly.
- **FR-44a** iPadOS (same app as iOS): sidebar + content layout, multi-column Board with drag and drop, Task detail as split view, Assistant side panel, keyboard shortcuts (⌘K, ⌘J, J/K, A/D), Split View / Stage Manager. No terminal; no agent hosting.
- **FR-44b** Android phone & tablet (Phase 6, on hold): feature parity with iOS & iPadOS using Material 3 patterns.
- **FR-45** CLI `diwan`: status, config get/set/explain, approve, pause, logs, policy test.

### 2.12 Language
- **FR-46** Arabic and English across all clients and notification channels; per-device language choice; full RTL mirroring per [12](12-design-system-and-brand.md).
- **FR-46b** *(planned, [21](21-languages-and-text.md))* The owner can change the text of any string in any language, add a language by translating the standard file or by asking Diwan to translate it, preview changes on the real screens, publish them to every client and channel, and revert them.

### 2.13 Owner account & first run
- **FR-47** [First launch](diwan/setup.md#first-launch) supports personal setup, hosting and joining. Existing [S12](screens/S12-onboarding.md) remains beta evidence. Apply FR-129–135 without changing existing preferences on upgrade.
- **FR-48** Initial single-owner account (current implementation; team access follows FR-64): full name, preferred name, email, password (≥ 12, breach check), passkey/Touch ID, 10 recovery codes, optional TOTP 2FA. No further sign-ups.
- **FR-49** Sign-in required on every client; idle auto-lock (desktop 30 min default); new-device sign-in raises a Critical notification; device list with revoke.
- **FR-50** Owner profile (timezone, working hours, update preference) drives greetings, quiet hours and default routing.
- **FR-51** Embedded control plane on the Mac, or a self-hosted server; "Move to server" migration later.

### 2.14 Workspace setup & machines
- **FR-52** Workspace Overview hosts a resumable setup checklist (C1–C6) that unlocks items in order of need and becomes the workspace dashboard when complete ([S14](screens/S14-workspace-overview.md)).
- **FR-53** Discover installed tools, sign-in status, Git and helpers. Before every dispatch require current owner consent, entitlement and eligibility for the selected identity, enrollment, project and destination. Scanning, reauthentication or switching accounts never grants authority.
- **FR-54** Each machine has a Diwan home folder (default `~/Diwan`) with the layout in [17 §5](17-first-run-and-project-lifecycle.md); main clones are never modified by agents; writing agents use per-attempt worktrees for Git tasks under `.diwan/worktrees`.
- **FR-55** Add machines with a one-time enrollment command; assign machines to workspaces.

### 2.15 Code hosts & project lifecycle
- **FR-56** Connect GitHub (Diwan GitHub App), GitLab (gitlab.com or self-hosted URL + token) and/or Local only; workspace defaults for host, owner/group, visibility, default branch.
- **FR-57** Provisioning workflow creates the repository (if new), initial files (README, .gitignore, license, AGENTS.md, CLAUDE.md, CI), branch protection, labels and webhooks, clones into the home folder, verifies commands, and shows every step live with retry.
- **FR-58** Clones on other machines are created on demand; main clones fast-forwarded after merges.
- **FR-59** Daily drift check of host settings with one-click fix; generic "change request" for PR/MR; local-only projects reviewed and merged inside Diwan.

### 2.16 Diwan Assistant
- **FR-60** Assistant reachable from ⌘J/⌘K, panel, iOS (text + voice) and Telegram; answers from live data with source chips; acts via catalogued actions with confirmation cards ([18](18-diwan-assistant.md), [S16](screens/S16-assistant.md)).
- **FR-61** Use Balanced routing by default, quick/deep effort hints and visible, authorized fallback. Fixed waits. Identify the answering route.
- **FR-62** Basic mode without any model (EN/AR intent grammar) for core commands. Community supports local models for offline answers; installing a compatible model is optional for the user. Cloud-provider fallback must never be required for core operation (FR-72).
- **FR-63** During setup the Assistant can explain, recommend and fill checklist forms and the project wizard; it never submits and never handles auth or secrets.

### 2.17 Community platform expansion

These requirements extend FR-01–63 and are planned. They do not imply a completed design or implementation. Each needs the listed acceptance evidence before it can be called available.

| ID | Requirement | Detail and acceptance evidence |
|---|---|---|
| FR-64 | Team collaboration, project roles and shared authority across local/remote nodes, without a commercial quota | [Collaboration](platform/collaboration-and-authority.md): two-user project access, denied unauthorised operations, revocation, reconnect and duplicate-assignment/stale-approval checks |
| FR-65 | Isolated execution through containers, VMs and remote runners, with supported platform tooling | [Environments](platform/quality-and-environments.md#1-isolated-execution): host/guest matrix, sandbox isolation, reproducible setup and cleanup |
| FR-66 | Code graph, vector search, architecture explorer and impact analysis | [Intelligence](platform/intelligence-and-databases.md#1-code-intelligence): revision-linked results, stale-index handling, access isolation and local operation |
| FR-67 | Database Studio: SQL/NoSQL connections and browsing, ER diagrams and schema diffs | [Database Studio](platform/intelligence-and-databases.md#2-database-studio): scoped connections, denied writes, accurate schema comparisons and secret protection |
| FR-68 | QA Engine with automated E2E and manual cases across web, desktop and mobile | [QA](platform/quality-and-environments.md#2-qa-engine): criteria-to-execution evidence, failed/retried history and stale-result rejection |
| FR-69 | Unlimited named delivery environments, deployments and quality gates, including DEV/QA/PP/PROD | [Delivery](platform/quality-and-environments.md#3-dev-qa-pp-and-prod): revision-bound promotion, denied production changes and connector-specific recovery |
| FR-70 | Ordinary connectors, full import/migration, two-way sync and conflict resolution for external work and knowledge systems | [Integrations](platform/integrations-sync-and-migration.md): repeatable import, authority mappings, concurrent edits, reconnect and reconciliation |
| FR-71 | Code/text editing, office integration, PDF/media viewers, diffs and project artifacts | [Files](platform/documents-and-artifacts.md): access checks, safe previews, original preservation and portable export |
| FR-72 | Local, on-premises and air-gapped Community operation with no required hosted or commercial service | [Distributions](24-extensions-and-distributions.md#5-local-and-air-gapped-deployment): offline install/operation, local inference when prepared, honest unavailable cloud features |
| FR-73 | Independent Community builds and public extension APIs for optional Enterprise modules | [Extensions](24-extensions-and-distributions.md): build without private code, backend authorisation, offline licensing and safe expiry/export |
| FR-74 | Logs, metrics, traces and export in Community | Record project/run/source context and redact secrets; verify an export and self-hosted collection path without Enterprise analytics |
| FR-75 | Optional sprints alongside native boards, epics, tasks and dependencies | [Workflow](05-agentic-scrumban.md#9-team-planning-and-sprints): team planning must not force timeboxed dispatch or reset unfinished work |

Enterprise adds the modules in [23 §3](23-editions-and-commercial-boundary.md#3-enterprise-modules). Their detailed schemas, policy scopes, operational targets and acceptance plans follow after Community foundations. Enterprise does not redefine FR-64–75 as paid features.

## 3. Key user stories

| ID | As the user I want to… | So that… | Acceptance |
|---|---|---|---|
| US-01 | Write a feature request and press "Plan this" | the planner breaks it into ready tasks | Proposal shows tasks with criteria + dependencies; accepted tasks land in Ready |
| US-02 | See at a glance what needs me | I act on the 2–3 things that matter | Home lists all pending approvals, questions and failures first |
| US-03 | Continue eligible work when Claude reaches a limit | Avoid a project-wide stall | For an authorized alternative with confirmed state, target resume within two minutes and notify. Fixed or ineligible work waits. |
| US-04 | Approve a merge from my phone in the car park | I don't need my laptop | Push → approval sheet → Face ID → merged; audit shows device |
| US-05 | Answer an agent's question from Telegram | the run continues | Reply in Telegram reaches the run; in-app item marked answered |
| US-06 | Set "never auto-merge to main" for everything | I'm safe by default | Global lock; no lower scope can override; explain shows the lock |
| US-07 | Turn on Away mode | I'm only disturbed for critical items | Routing switches; quiet hours respected except Critical |
| US-08 | See what each provider has cost me this month | I can choose plans wisely | Usage view by provider/project with exact vs estimated values |
| US-09 | Add a skill once and have every agent use it | consistency | Runner compiles skill into each agent format on next run |
| US-10 | Use the whole app in Arabic | it feels native | All screens mirrored; code stays LTR; no truncated labels |
| US-11 | Pause everything with one button | I stay in control | All runs pause within 10 s; banner shows paused state on all clients |
| US-12 | Review a PR with evidence for every criterion | I trust "done" | Awaiting-you view shows CI, review, criteria-evidence table |
| US-13 | Protect my dashboard with my own account | nobody else can approve merges | Sign-in required; passkey works; new-device sign-in alerts me |
| US-14 | Finish first-run setup in ~10 minutes | I start working quickly | Owner + workspace in < 3 min; checklist resumable |
| US-15 | Create a new project and have Diwan create a private GitHub (or GitLab) repo | I don't do repo admin by hand | Repo created, protected, CI + AGENTS.md committed, cloned to `~/Diwan/<ws>/<project>` |
| US-16 | Import my existing GitLab repo | agents work on it safely | Repo linked, webhooks set, clone created, Architect study offered |
| US-17 | Tell the Assistant "create a project for my booking app on GitHub" | setup by conversation | Wizard filled, review shown, nothing created until I confirm |
| US-18 | Ask "what needs me?" when all providers are out of credit | I'm never stuck | Basic mode answers instantly |

## 4. Quality requirements

| Area | Requirement |
|---|---|
| Latency | Run events visible on desktop < 1 s, on iOS < 2 s after emission |
| Reliability | Restore acknowledged progress after failure. Expose unsynced work and reconcile uncertain operations before retrying. |
| Availability | Initial deployment: single node, restart < 1 min, runners reconnect automatically. Distributed authority and HA targets need a separate design; they are not Enterprise entitlements. |
| Security | See [14](14-security-and-privacy.md): current private deployment controls remain; target Community adds project RBAC and private-network/offline support. High-risk approvals require appropriate authentication. |
| Accessibility | WCAG AA contrast, keyboard-first desktop, Dynamic Type on iOS, VoiceOver labels |
| i18n | 100% of UI strings externalised; RTL snapshot tests per screen |

## 5. Success criteria for v1

1. A full week of personal development where no terminal is opened just to check on an agent.
2. At least one provider limit handled automatically without the user intervening.
3. Every merge in that week passed through an Approval card with evidence.
4. Diwan's own backlog is planned, built and reviewed inside Diwan.

## 6. Success criteria for the expanded platform

- A team can complete planning, isolated execution, independent review, QA and delivery using Community alone.
- Two authorised users can collaborate across nodes while unauthorised and stale actions are refused.
- A prepared disconnected installation completes local work without a Diwan-hosted service or Enterprise licence.
- A project can move from an external work system into Diwan with a reconciliation report and portable data.
- Enterprise modules can be absent or expire without removing basic project access or Community export.

These are later milestone gates, separate from the initial daily-use criteria above.

## 2.18 Approved detailed platform requirements

These extend FR-64–75; all remain planned runtime work. Each linked domain owns its full acceptance behaviour.

| ID | Requirement | Acceptance and specification |
|---|---|---|
| FR-76 | Autonomous nodes | A node can operate alone, coordinate a project and join another with private credentials retained. [Spec](platform/collaboration-and-authority.md) |
| FR-77 | Isolated development | Coding/build/test/package installation defaults to managed isolation; persist before cleanup. [Spec](platform/execution-environments.md) |
| FR-78 | Provider capability routing | Preferences cannot override required guest/architecture/isolation/automation capability. [Spec](platform/execution-environments.md) |
| FR-79 | Managed offline toolchains | Verify/import toolpacks and validate readiness without hidden network or user-resource deletion. [Spec](platform/devices-and-toolchains.md) |
| FR-80 | QA planning | Manual, suggested and natural-language plans link requirements to cases/runs/defects. [Spec](platform/quality-engine.md) |
| FR-81 | Automation presets | Supervised, Balanced (default) and Autopilot, independent of installation profiles, resolve through existing action modes plus mandatory restrictions. [Spec](07-settings-and-policies.md) |
| FR-82 | Evidence gates | Missing/stale/unsupported required verification blocks completion; bounded waiver is explicit. [Spec](platform/quality-engine.md) |
| FR-83 | Agent browser tools | Playwright and optional ego-lite share scoped sessions/actions/evidence/cancellation controls. [Spec](platform/quality-and-environments.md#browser-automation-tools) |
| FR-84 | [Knowledge graph](diwan/graph.md) | Deliver Neo4j from the first graph slice, with a lightweight relational option. Verify scoped traversal, bounded local and remote operation, incremental sync, outage handling, rebuild and revocation. [ADR-0034](adr/0034-knowledge-graph.md) |
| FR-85 | Hybrid retrieval | Exact/vector/graph results preserve permissions, model version, source and uncertainty. [Spec](platform/knowledge-and-retrieval.md) |
| FR-86 | Database discovery | Secret-safe offline discovery precedes scoped live inspection and schema drift analysis. [Spec](platform/database-studio.md) |
| FR-87 | Universal file access | Authorised revision/range reads, checked writes, isolated previews and preserved originals. [Spec](platform/documents-and-artifacts.md) |
| FR-88 | Real infrastructure | Logical stages bind components to scoped targets/connections/strategies and respect GitOps ownership. [Spec](platform/deployment-and-releases.md) |
| FR-89 | Integration lifecycle | Five modes, field-owned three-way sync, polling and reconciled approved cutover preserve source data. [Spec](platform/connector-sync-and-migration.md) |
| FR-90 | Run details and context usage | Approved 11 November 2026; planned. Every run shows its environment, the model it reports, how full its context is, what it loaded, what it changed, and each step's state and duration; a value an agent does not report is shown as not reported, never estimated silently. [Spec](platform/run-details-and-context.md) |
| FR-91 | Sharing a run | Approved 11 November 2026; planned. The owner can give someone outside the installation a read-only, redacted copy of a run as a self-contained file. An expiring, revocable link on their own server is deferred. Nothing is shared without the owner's confirmation; no agent can share. [Spec](platform/run-sharing.md) |
| FR-92 | Composer | Approved 11 November 2026; planned. One message box for the Assistant and for runs, with controls for model and effort, the account's limits, where the work runs, scope, attachments, commands, connections and the autonomy in effect. Models, effort levels and limits are those the owner's own provider accounts report; nothing vendor-specific is built in, and the composer can narrow what is used but never grant more. [Spec](platform/composer.md) |
| FR-93 | Settings | Approved 11 November 2026; planned. Settings is a modal with search, organised as You (this person and device) and Workspace (everything with a scope). It adds account, sign-in management, appearance (built-in and custom themes) and accessibility, keyboard, Assistant, agents and runs, machines and keys, skills and connections, privacy and data, lockdown and preview features. The settings model, scopes and locks are unchanged. [Spec](platform/settings.md) |
| FR-94 | Activity and insights | Approved 11 November 2026; planned. Usage shows a twelve-month activity calendar, lifetime totals, streaks and a counted summary of how the owner works; nothing is estimated or scored by a model. [Spec](platform/activity-and-library.md) |
| FR-95 | Library | Approved 11 November 2026; planned. One screen lists every file: attachments, run outputs and exports, each linked to where it came from. It is a view over existing stores. [Spec](platform/activity-and-library.md#the-library-fr-95) |
| FR-96 | Extensions and marketplaces | Approved in direction 11 November 2026; planned. Skills, connectors, commands, rules and plugins in the formats the market already uses, installed from existing marketplaces, a Git repository or a folder; every install is reviewed, approved and pinned; connector tools are policy actions; extensions can be built, packaged and published; Diwan's own store is later and optional. [Spec](platform/extensions.md) |
| FR-97 | Security of built projects | Approved in direction 11 November 2026; planned. Every change is scanned for vulnerable dependencies, secrets, insecure code and licences with open-source, self-hosted scanners; a found secret blocks the push; findings are tracked, become work and close gates; each release has a bill of materials. [Spec](platform/project-security.md) |
| FR-98 | Automations | Approved in direction 11 November 2026; planned. The owner defines schedules and event triggers that create work, start runs, run tests or scans, or notify, each under policy with a budget, visible, stoppable and protected against loops. [Spec](platform/automations.md) |
| FR-99 | Specifications | Approved in direction 11 November 2026; planned. Specifications live in the project's repository, are drafted with the Assistant, approved by a person, turned into linked work, and flag that work when a requirement changes; coverage shows work and tests per requirement. [Spec](platform/specifications.md) |
| FR-100 | Operating the delivered product | Approved in direction 11 November 2026; planned. Diwan reads health and alerts from deployed targets, opens incidents tied to a release, links the fix as work, follows runbooks under policy and drafts a review from the record. [Spec](platform/operations.md) |
| FR-101 | Documentation, change logs and release notes | Approved in direction 11 November 2026; planned. Documentation that matches the change is a Definition of Done criterion; a change log is generated per release; release notes are drafted from it and approved by a person. [Spec](platform/documentation-and-release-notes.md) |
| FR-102 | Agent performance | Approved in direction 11 November 2026; planned. Counted figures per profile, model and kind of work, with sample sizes, and suggestions for a profile's chain that change nothing until accepted. [Spec](platform/agent-performance.md) |
| FR-103 | Discussion | Approved in direction 11 November 2026; planned. Threads, comments and mentions on work items, runs, change requests, specifications and incidents; mentioning an agent has no more power than its author; code host comments sync both ways. [Spec](platform/discussion.md) |
| FR-104 | Design handoff | Approved in direction 11 November 2026; planned. A design frame is attached to work with its version and image, given to the run, and the built screen is compared with it as evidence. [Spec](platform/design-handoff.md) |
| FR-105 | Estimating and forecasting | Approved in direction 11 November 2026; planned. Forecasts as ranges from the project's own history by a fixed method, with the capacity assumed; no forecast when history is too short; size suggestions. [Spec](platform/forecasting.md) |
| FR-106 | Automation interface | Approved in direction 11 November 2026; planned. Scoped, expiring access tokens, a command line, signed outgoing webhooks and a written compatibility rule for the `/v1` API. [Spec](platform/automation-interface.md) |
| FR-107 | Terminal | Approved in direction 11 November 2026; planned beyond the read-only run transcript. A terminal the owner can open in a project, a run's workspace or on a machine, with their own shell and plugins; its frame stays left to right in every language while Arabic text is typed, joined and ordered correctly; it follows the theme. [Spec](platform/terminal.md) |
| FR-108 | Companion tools | Direction stated 11 November 2026; packaging undecided. Tools the main app uses, the terminal and the Notch first, also work by themselves: one implementation, no second authority. [Spec](platform/companion-tools.md) |
| FR-109 | Desktop windows | Native system controls, adaptable regions, independent style and theme, safe recovery shell. [Contract](diwan/workspaces.md) |
| FR-110 | Shell panels | Notifications, browser, terminal and chat may be docked or detached. Keep focus, subscriptions and command authority stable. |
| FR-111 | Project navigation | Stable project routes, deep links, keyboard launcher and module discovery across all styles. No required sidebar. |
| FR-112 | SEO for a project | Placeholder, 16 November 2026: the owner named SEO as an area a project should have. No specification; DIW-916 writes it or records that it is dropped. Off by default as a project section ([project navigation](platform/project-navigation.md#sections)) |
| FR-113 | Headless node and command-line parity | Approved 22 November 2026 (DIW-948); not built. The system is one program that runs with no window, installed as a service, with server, runner and command-line roles; every client reaches it through one API; every API method has a command; services outlive every client ([node service](platform/node-service.md), ADR-0023–0026). Widens FR-106 |
| FR-114 | Modules | Approved 22 November 2026 (DIW-948); not built. Anyone can add a tool, a provider or a service without rebuilding the platform; one manifest describes every managed component; modules run out of process with scoped, policy-checked access ([modules](platform/modules.md), ADR-0027). Extends FR-96 |
| FR-115 | System: Processes | Approved 22 November 2026 (DIW-948); not built. See and control every program the platform runs, linked to its project, task and run, including when the node is down ([Processes](platform/system-processes.md), ADR-0028) |
| FR-116 | System: Resources | Approved 22 November 2026 (DIW-948); not built. Sizes proposed from the hardware for personal use and changeable by the user for every managed component, with enforcement stated per system ([Resources](platform/system-resources.md), ADR-0028) |
| FR-117 | System: Licences | Approved 22 November 2026 (DIW-948); not built. One place to add and apply a licence the user owns for any licensed component; offline first; expiry deletes nothing ([Licences](platform/system-licences.md), ADR-0028) |
| FR-118 | Thin desktop | Share typed actions and render GPUI workspaces under [measured budgets](diwan/performance.md). Closing views does not stop the service. |
| FR-119 | Companion | Optional background status and quick actions use the same protected command surface regardless of layout. |
