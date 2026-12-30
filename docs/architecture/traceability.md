# Traceability

## DIW-1016 · Architecture transition

[Cross-domain decisions](../diwan/reviews.md) · FR-524–583 link to review fixtures and proposed DIW-1035–1040. Gates identify the first test fixture, not delivery status.

[ADR-0033](../adr/0033-diwan.md) sets the direction with [ADR-0034](../adr/0034-knowledge-graph.md) governing the graph and [ADR-0035](../adr/0035-installation-presets.md) governing presets and activation. [ADR-0036](../adr/0036-supervision.md) governs project supervision. [ADR-0037](../adr/0037-security.md) governs security and isolation. The following are planned checks, with implementation status tracked separately.

| Requirement | Contract | Acceptance | Gate |
|---|---|---|---|
| FR-84 | [Knowledge graph](../diwan/graph.md) | DIW-992 and P28–P30 cover Neo4j from first delivery, lightweight tables, scope, replay and recovery | G1, G5 |
| FR-120 | [Local and team operation](../diwan/system.md) | Reconnect from a cursor and migrate ownership without two writers | G1, G3 |
| FR-121 | [Distributed supervision](../diwan/teams.md) | Resolve or delegate a blocked job while respecting device grants | G3 |
| FR-122 | [Persistent agents](../diwan/runtime.md) | Keep identity across model changes and record explicit reassignment | G4 |
| FR-123 | [Durable execution](../diwan/transfer.md) | Restore confirmed progress and reject stale and duplicate effects | G4 |
| FR-124 | [Organizational memory](../diwan/memory.md) | Keep a verified lesson after offboarding and deny private retrieval | G5 |
| FR-125 | [User-defined presentation](../diwan/workspaces.md) | Default to Majlis. Install an agent-designed style in the same selector and switch during a live run without losing drafts or changing permissions | G2 |
| FR-126 | [Replaceable modules](../diwan/registries.md) | Activate and roll back compatible extensions with bounded resources | G1–G5 |
| FR-127 | [Long sessions](../diwan/performance.md) | Publish comparable startup, scale, leak and recovery evidence | G6 |
| FR-128 | [Migration](../diwan/delivery.md) | Prove compatibility and recovery before retiring a beta path | G0–G6 |
| FR-129 | [Installation presets](../diwan/setup.md) | Offer six editable presets plus Custom. Preselect Personal Balanced and Majlis. Allow Lite with Neo4j. | G1, G2 |
| FR-130 | [Component lifecycle](../diwan/lifecycle.md) | Validate dependencies, ownership, scheduled and on-demand startup, idle drain and rollback. | G1, G5 |
| FR-131 | [Adaptive resources](../diwan/lifecycle.md) | Explain hardware recommendations and reduce optional work under pressure. | G1, G6 |
| FR-132 | [Configuration migration](../diwan/lifecycle.md) | Dry run and restore compatible authority, placement and graph changes without duplicate writers. | G3, G6 |
| FR-133 | [Portable preferences](../diwan/setup.md) | Save custom presets, export and import without secrets, enforce organization settings. | G2, G3 |
| FR-134 | [Assisted changes](../diwan/setup.md) | Review AI suggestions and marketplace components through the same permission checks. | G4, G6 |
| FR-135 | [Offline installation](../diwan/setup.md) | Validate a complete platform-specific bundle without contacting a public service. | G6 |
| FR-136 | [Mission authority](../diwan/supervision.md) | Reject an expired or widened mission and preserve authorized work. | G3 |
| FR-137 | [Delegation](../diwan/supervision.md) | Reject cyclic delegation, excess depth and child budget expansion. | G3 |
| FR-138 | [Rolling planning](../diwan/supervision.md) | Replan a blocked dependency and require real integration after a mock. | G1, G4 |
| FR-139 | [Scheduling](../diwan/supervision.md) | Filter before ranking, respect WIP and prevent starvation. | G3 |
| FR-140 | [Decision journal](../diwan/controls.md) | Reject changed approvals and explain a decision using scoped evidence. | G3 |
| FR-141 | [Cost controls](../diwan/controls.md) | Race ten reservations, replay receipts and reconcile unknown charges. | G3 |
| FR-142 | [Independent quality](../diwan/controls.md) | Reject self-review, stale tests and unilateral baseline changes. | G4, G6 |
| FR-143 | [Recovery ladder](../diwan/continuity.md) | Resolve a live but stalled tool while keeping unrelated work active. | G4 |
| FR-144 | [Attempt limits](../diwan/continuity.md) | Detect loops and preserve task-wide caps across transfers. | G4 |
| FR-145 | [Durable supervision](../diwan/continuity.md) | Restart mid-effect and fence stale leaders without blind retries. | G1, G3 |
| FR-146 | [Learning](../diwan/continuity.md) | Validate lessons before promotion and recheck access after departure. | G5 |
| FR-147 | [Operator control](../diwan/continuity.md) | Show pending takeovers, stale views and emergency stop acknowledgments. | G2, G4 |
| FR-148 | [Away and notifications](../diwan/continuity.md) | Route four priorities and expire a substitute without granting authority. | G3 |
| FR-149 | [Supervisor catalogue](../diwan/registries.md) | Resolve S01–48 once and verify all eight ownership invariants. | G1–G5 |
| FR-150 | [Additional capabilities](../diwan/continuity.md) | Exercise X1–X8 independently including negative side-effect checks. | G4–G6 |
| FR-151 | [Supervisor qualification](../diwan/supervisor-benchmarks.md) | Run scale, chaos, recovery and endurance fixtures with separate personal and fleet evidence. | G6 |
| FR-152 | [Enrollment and ownership](../diwan/security.md) | Deny central expansion of a local grant and reject replayed enrollment. | G3 |
| FR-153 | [Identity and trust](../diwan/security.md) | Separate all twelve identities and reject stale trust evidence. | G3 |
| FR-154 | [Authorization](../diwan/security.md) | Resolve grants and locked rules on both sides of an effect. | G1, G3 |
| FR-155 | [Execution isolation](../diwan/isolation.md) | Verify six classes and fail closed on unavailable controls. | G4 |
| FR-156 | [Security profiles](../diwan/isolation.md) | Exercise seven profiles across all installations and optional providers. | G1, G4 |
| FR-157 | [Prompt injection defenses](../diwan/data-trust.md) | Deny an unauthorized proposal even when detection is unavailable. | G4 |
| FR-158 | [Credential broker](../diwan/data-trust.md) | Keep personal secrets off remote runners and verify rotation. | G3, G4 |
| FR-159 | [Network controls](../diwan/data-trust.md) | Reject a prohibited recipient on an otherwise permitted service. | G4 |
| FR-160 | [Data protection](../diwan/data-trust.md) | Carry restrictions through summaries, model routing, exports and restore. | G5 |
| FR-161 | [Knowledge integrity](../diwan/data-trust.md) | Quarantine suspect evidence and reopen affected results. | G5 |
| FR-162 | [Trusted extensions and UI](../diwan/data-trust.md) | Reject expanded rights and preserve native controls during layout failure. | G2, G4 |
| FR-163 | [Containment and revocation](../diwan/security-operations.md) | Withdraw offline leases and resume only verified work. | G3, G4 |
| FR-164 | [Security Center](../diwan/security-operations.md) | Limit incident visibility and preserve local stop on audit failure. | G2, G6 |
| FR-165 | [Security features](../diwan/security-operations.md) | Demonstrate SEC-X1–10 with positive and negative evidence. | G3–G6 |
| FR-166 | [Security catalogue](../diwan/registries.md) | Verify SEC01–60 and ten authority checks without duplicating stores. | G1–G5 |
| FR-167 | [Security qualification](../diwan/security-benchmarks.md) | Record compatibility, denial, performance, soak and rollback results. | G6 |
| FR-168 | [Ownership](../diwan/resources.md) | Track owner, budget, lifecycle, cost and release for every allocation. | G1 |
| FR-169 | [Hierarchical budgets](../diwan/resources.md) | Charge shared costs once and preserve headroom at each scope. | G1, G3 |
| FR-170 | [Admission](../diwan/resources.md) | Reserve fairly across projects and recheck local capacity before dispatch. | G3 |
| FR-171 | [Performance profiles](../diwan/resources.md) | Start in Adaptive and change among six profiles without altering grants or installation. | G1, G2 |
| FR-172 | [Platform enforcement](../diwan/resources.md) | Report actual controls and refuse work requiring unavailable limits. | G3, G4 |
| FR-173 | [Agent residency](../diwan/resource-lifecycle.md) | Hibernate, release and resume from validated state without duplicate effects. | G4 |
| FR-174 | [Demand loading](../diwan/resource-lifecycle.md) | Bound memory tiers and stop unused managed services after draining. | G1, G5 |
| FR-175 | [Presentation](../diwan/resource-lifecycle.md) | Window histories and verify incremental updates against DIW-1017. | G0, G2 |
| FR-176 | [Pressure](../diwan/resources.md) | Exercise five states, recovery delays and control capacity under saturation. | G3, G4 |
| FR-177 | [Redistribution](../diwan/resource-operations.md) | Fence the source and verify destination grants, capacity and checkpoint before resuming. | G3, G4 |
| FR-178 | [Backpressure](../diwan/resource-lifecycle.md) | Bound queues, isolate slow consumers and replay durable events in order. | G1, G3 |
| FR-179 | [Storage](../diwan/resource-lifecycle.md) | Budget I/O and peak storage through maintenance and low disk conditions. | G5 |
| FR-180 | [Operator features](../diwan/resource-operations.md) | Qualify RM-X1–10 with local veto and scoped diagnostics. | G2–G6 |
| FR-181 | [Client parity](../diwan/resource-operations.md) | Use the same typed operations, authorization and evidence across clients. | G2–G4 |
| FR-182 | [Resource catalogue](../diwan/resource-registry.md) | Register and test RM-01–48 against authoritative records. | G1–G6 |
| FR-183 | [Long-run qualification](../diwan/performance.md) | Compare matched workloads through 90 days and publish regression and recovery evidence. | G6 |
| FR-184 | [Authority and placement](../diwan/storage.md) | Keep one operational authority per project across all seven presets. | G1, G3 |
| FR-185 | [Ownership](../diwan/storage.md) | Declare lifecycle, scope, budgets, version, recovery and export across twelve domains. | G1 |
| FR-186 | [Database policy](../diwan/storage.md) | Bound transactions, pools, checkpoints and maintenance. Require consent before engine changes. | G1, G3 |
| FR-187 | [Timeline and branches](../diwan/storage.md) | Seek 50 previews, virtualize and fork without copying the shared prefix. | G2 |
| FR-188 | [Commit and ordering](../diwan/storage.md) | Commit state, scoped event and outbox atomically. Verify ordering and idempotent replay. | G1, G3 |
| FR-189 | [Streaming durability](../diwan/storage.md) | Bound live chunks, recover acknowledged text and persist effect intent before execution. | G4 |
| FR-190 | [Temperature](../diwan/data-lifecycle.md) | Promote on demand and honor pins, holds and active work across four tiers. | G5 |
| FR-191 | [Object storage](../diwan/data-lifecycle.md) | Verify content, isolate deduplication and reconcile interrupted publication. | G1, G3 |
| FR-192 | [Retention](../diwan/data-lifecycle.md) | Track withdrawal and purge through derivatives, devices and restore horizons. | G3, G5 |
| FR-193 | [Portable packages](../diwan/data-lifecycle.md) | Export permitted data, verify staging and remap identities without importing authority. | G4 |
| FR-194 | [Recovery](../diwan/data-lifecycle.md) | Drill promotion, rollback and isolated recovery against declared RPO and RTO. | G6 |
| FR-195 | [Team sync](../diwan/synchronization.md) | Start in Adaptive Sync and exercise all six modes on authorized projections. | G2, G3 |
| FR-196 | [Offline conflict handling](../diwan/synchronization.md) | Resume from scoped cursors or snapshots and preserve conflicting drafts. | G3 |
| FR-197 | [Withdrawal](../diwan/synchronization.md) | Expire offline grants and refuse stale writes after departure or deletion. | G3 |
| FR-198 | [Unified search](../diwan/retrieval.md) | Test twelve query families, Arabic and English, access, freshness and source links. | G5 |
| FR-199 | [Context assembly](../diwan/retrieval.md) | Rebudget on model change without losing policy, evidence or recovery capacity. | G4, G5 |
| FR-200 | [Operator features](../diwan/storage-operations.md) | Exercise DS-X1–10 and bounded maintenance under pressure. | G2–G6 |
| FR-201 | [Storage commands](../diwan/storage-operations.md) | Verify typed CLI parity, plans, progress, cancellation and authorization. | G2–G6 |
| FR-202 | [Data catalogue](../diwan/storage-registry.md) | Register DS-01–48 with owner, scope, lifecycle and evidence. | G1–G6 |
| FR-203 | [Storage qualification](../diwan/storage-benchmarks.md) | Test historic growth to one billion events, saturation, faults and recovery. | G6 |
| FR-204 | [Identity and AI engine](../diwan/ai-providers.md) | Separate eight entities and preserve agent identity across binding changes. | G1, G4 |
| FR-205 | [Entitlement](../diwan/ai-providers.md) | Verify eight access methods and deny credential transfer or unverified automation. | G3 |
| FR-206 | [Provider contracts](../diwan/ai-providers.md) | Qualify typed adapters, deadlines, cancellation and unsupported operations. | G1, G4 |
| FR-207 | [Capability evidence](../diwan/ai-providers.md) | Resolve versions and distinguish declared, probed, observed, estimated, unknown and stale fields. | G4 |
| FR-208 | [Routing modes](../diwan/ai-routing.md) | Start in Balanced, wait on Fixed and apply Local Only to all nine modes. | G2, G4 |
| FR-209 | [Route selection](../diwan/ai-routing.md) | Filter before scoring, reserve before dispatch and explain decisions safely. | G3, G4 |
| FR-210 | [Phase routing](../diwan/ai-routing.md) | Keep deterministic work native and preserve independent review. | G4 |
| FR-211 | [Context engineering](../diwan/ai-context.md) | Build seven layers progressively with source references and mandatory policy. | G4, G5 |
| FR-212 | [Prompt reuse](../diwan/ai-context.md) | Isolate reuse, verify hits and separate cache write and read costs. | G3, G5 |
| FR-213 | [Local inference](../diwan/ai-context.md) | Check memory fit, license and consent, then load on demand and drain before eviction. | G4 |
| FR-214 | [Accepted cost](../diwan/ai-economics.md) | Include failed attempts, QA, transfer and rework in comparable outcomes. | G3 |
| FR-215 | [Usage accounting](../diwan/ai-economics.md) | Normalize counters, pin pricing and reconcile late charges once. | G1, G3 |
| FR-216 | [Provider health](../diwan/ai-economics.md) | Bound probes, shared quota, cooldown, retries and gradual recovery. | G4 |
| FR-217 | [Model handoff](../diwan/ai-economics.md) | Resume checkpoint 28 with one writer, confirmed evidence and remaining budget. | G4 |
| FR-218 | [Operator features](../diwan/ai-operations.md) | Exercise AI-X1–10 with scoped evidence and no silent rollout. | G2–G6 |
| FR-219 | [Quality evaluation](../diwan/ai-benchmarks.md) | Compare matched cohorts, attribute faults and qualify upgrades in isolation. | G5, G6 |
| FR-220 | [Client parity](../diwan/ai-operations.md) | Verify CLI contracts, redacted explain, simulation and approved live operations. | G2, G4 |
| FR-221 | [AI catalogue](../diwan/ai-registry.md) | Register AI-01–48 with canonical ownership and acceptance tests. | G1–G6 |
| FR-222 | [Platform overhead](../diwan/ai-benchmarks.md) | Measure ten p95 targets independently from inference and end-to-end delay. | G6 |
| FR-223 | [AI resilience](../diwan/ai-benchmarks.md) | Test load, transfers, counters, incidents and 90-day stability. | G6 |
| FR-224 | [Extension contracts](../diwan/extensions.md) | Keep fourteen capabilities replaceable behind public APIs. | G1 |
| FR-225 | [Hybrid runtime](../diwan/extensions.md) | Enforce host boundaries and refuse isolation downgrade. | G3, G4 |
| FR-226 | [Distribution](../diwan/extensions.md) | Stage six source classes with offline verification and no unsolicited lookup. | G3 |
| FR-227 | [Extension admission](../diwan/extensions.md) | Pin reviewed content and refuse silent permission growth. | G3 |
| FR-228 | [Dependency resolution](../diwan/extensions.md) | Lock dependencies and reject cycles or unsafe removal. | G1, G4 |
| FR-229 | [Demand activation](../diwan/extensions.md) | Release dormant resources and isolate failures. | G4 |
| FR-230 | [Extension continuity](../diwan/extensions.md) | Drain old work and verify schema-safe rollback and uninstall. | G4 |
| FR-231 | [Tool mediation](../diwan/tooling.md) | Authorize each effect and reconcile uncertain writes. | G3, G4 |
| FR-232 | [Progressive discovery](../diwan/tooling.md) | Limit context to relevant authorized schemas. | G4 |
| FR-233 | [Bidirectional MCP](../diwan/tooling.md) | Qualify client and server over stdio and Streamable HTTP. | G1, G4 |
| FR-234 | [MCP integrity](../diwan/tooling.md) | Stop on identity, schema, description or scope drift. | G3 |
| FR-235 | [Skill portability](../diwan/skills.md) | Load assets progressively with separate script grants. | G4 |
| FR-236 | [Scope resolution](../diwan/skills.md) | Compile nine scopes without repository edits or escalation. | G3, G4 |
| FR-237 | [Extension builder](../diwan/skills.md) | Reuse first and test generated packages before owner approval. | G2, G4 |
| FR-238 | [Reviewed learning](../diwan/skills.md) | Retain approved knowledge while protecting personal drafts. | G5 |
| FR-239 | [Extension SDK](../diwan/extensions.md) | Verify versioned bindings across three desktop systems. | G1, G6 |
| FR-240 | [Extension operations](../diwan/extension-operations.md) | Exercise EXT-X1–10 and planned CLI parity. | G2–G6 |
| FR-241 | [Extension catalogue](../diwan/extension-registry.md) | Verify EXT-01–48 against canonical owners. | G1–G6 |
| FR-242 | [Extension overhead](../diwan/extension-benchmarks.md) | Measure twelve p95 budgets and qualify WASM hosts. | G6 |
| FR-243 | [Extension endurance](../diwan/extension-benchmarks.md) | Test load, lifecycle churn, faults and 90-day retention. | G6 |
| FR-244 | [Communication core](../diwan/communication.md) | Apply one Rust domain boundary to typed local and remote operations. | G1 |
| FR-245 | [Local communication](../diwan/communication.md) | Verify embedded lifetime, socket and named pipe access and service independence. | G1, G4 |
| FR-246 | [Client parity](../diwan/communication.md) | Exercise allowed and denied fixtures across clients and scoped MCP. | G2, G3 |
| FR-247 | [Runner transport](../diwan/communication.md) | Test outbound enrollment, multiplexing, proxy fallback and revocation. | G3, G4 |
| FR-248 | [Event backbone](../diwan/communication.md) | Recover durable outbox delivery without compulsory cluster services. | G1, G4 |
| FR-249 | [High availability](../diwan/communication.md) | Fence leaders and recover from a reconnect storm. | G4, G6 |
| FR-250 | [Execution health](../diwan/network-recovery.md) | Distinguish five signals and emit structured blockers immediately. | G4 |
| FR-251 | [Operation delivery](../diwan/network-recovery.md) | Track ten states and reconcile unknown writes before retry. | G3, G4 |
| FR-252 | [Self-healing communication](../diwan/network-recovery.md) | Reassign task 482 with current grants and reject stale commits. | G4 |
| FR-253 | [View subscriptions](../diwan/network-streams.md) | Bound interest by active style and preserve mandatory control. | G2 |
| FR-254 | [Event continuity](../diwan/network-streams.md) | Commit scoped cursors with data and stop at unhandled required events. | G1, G4 |
| FR-255 | [Backpressure](../diwan/network-streams.md) | Isolate four planes and four priorities with fair bounded scheduling. | G4, G6 |
| FR-256 | [Agent messaging](../diwan/network-streams.md) | Test twelve message types with scoped membership and loop limits. | G3, G4 |
| FR-257 | [Artifact transport](../diwan/network-streams.md) | Resume verified ranges and dispatch cancellation during bulk transfer. | G4 |
| FR-258 | [Adaptive networking](../diwan/network-operations.md) | Exercise eight profiles and independent health, expiry and renewal clocks. | G3, G4 |
| FR-259 | [Network operations](../diwan/network-operations.md) | Verify NET-X1–10 and CLI parity with redacted evidence. | G2–G6 |
| FR-260 | [Session continuity](../diwan/network-benchmarks.md) | Verify expiry, lock and revocation during continuous event flow. | G3 |
| FR-261 | [Communication registry](../diwan/network-registry.md) | Map NET-01–48 to owners and canonical records. | G1–G6 |
| FR-262 | [Transport qualification](../diwan/network-benchmarks.md) | Measure twelve p95 targets and compare optional transports and brokers. | G6 |
| FR-263 | [Network endurance](../diwan/network-benchmarks.md) | Run scale, fault, integrity, cleanup and 90-day gates. | G6 |
| FR-264 | [Local observability](../diwan/observability.md) | Keep ten responsibilities available offline without AI or graph access. | G1 |
| FR-265 | [Health contracts](../diwan/observability.md) | Check twelve domains, freshness and four axes without waking sleeping services. | G1, G4 |
| FR-266 | [Independent supervision](../diwan/observability.md) | Assign one restart owner and bound crash loops across restarts. | G4 |
| FR-267 | [Telemetry placement](../diwan/telemetry.md) | Use native counters and optional OpenTelemetry integration without mandatory exporters. | G1 |
| FR-268 | [Diagnostic profiles](../diwan/telemetry.md) | Default to Adaptive and expire all scoped increases across six profiles. | G4 |
| FR-269 | [Trace integrity](../diwan/telemetry.md) | Correlate attempts, bound labels and avoid overlapping span double counts. | G1, G3 |
| FR-270 | [Retention and pressure](../diwan/telemetry.md) | Apply class limits and expose dropped data independently of audit. | G3, G4 |
| FR-271 | [Flight recording](../diwan/telemetry.md) | Bound pre/post capture and recover partial crash evidence. | G4 |
| FR-272 | [Private bundles](../diwan/telemetry.md) | Redact before persistence and recheck exact export and destination consent. | G3 |
| FR-273 | [Stall diagnosis](../diwan/self-healing.md) | Separate hard cycles, ordinary waits and process freezes. | G4 |
| FR-274 | [Cause analysis](../diwan/self-healing.md) | Rank hypotheses with evidence and scoped dependencies when available. | G4 |
| FR-275 | [Recovery playbooks](../diwan/self-healing.md) | Fence, protect and reconcile before repair. Verify sustained progress. | G3, G4 |
| FR-276 | [Safe modes](../diwan/self-healing.md) | Exercise seven modes and restore Majlis without losing independent work. | G2, G4 |
| FR-277 | [Reliability memory](../diwan/self-healing.md) | Review shared solutions, remove personal data and verify applicability. | G5 |
| FR-278 | [Operator experience](../diwan/reliability-operations.md) | Exercise OBS-X1–10, CLI parity and five incident severities. | G2–G6 |
| FR-279 | [Service objectives](../diwan/reliability-operations.md) | Calibrate SLOs, denominator coverage and error budgets. | G6 |
| FR-280 | [Operating cost](../diwan/reliability-operations.md) | Reconcile canonical charges for diagnostics, recovery and rework. | G1, G4 |
| FR-281 | [Reliability catalogue](../diwan/reliability-registry.md) | Verify OBS-01–48 and reuse existing evidence and ownership. | G1–G6 |
| FR-282 | [Performance Inspector](../diwan/reliability-benchmarks.md) | Gate changes on overhead, retention, shutdown and twelve p95 budgets. | G2, G6 |
| FR-283 | [Endurance and chaos](../diwan/reliability-benchmarks.md) | Exercise twenty fault classes and independent 90-day campaigns. | G6 |
| FR-284 | [Installation planning](../diwan/distribution.md) | Verify bootstrap detection, consent, license and disk checks. | G1, G2 |
| FR-285 | [Topology and role](../diwan/distribution.md) | Exercise eight roles and seven presets with independent Adaptive limits. | G2 |
| FR-286 | [Package boundaries](../diwan/distribution.md) | Verify eleven units and supported platform formats. | G1, G6 |
| FR-287 | [Hosting](../diwan/distribution-deployment.md) | Qualify native, Compose and isolated runner placement. | G4 |
| FR-288 | [Distributed deployment](../diwan/distribution-deployment.md) | Fence leadership through zone loss and rolling upgrades. | G4 |
| FR-289 | [OCI and GitOps](../diwan/distribution-deployment.md) | Verify minimal images and a single reconciliation authority. | G3, G4 |
| FR-290 | [Disconnected supply](../diwan/distribution-deployment.md) | Rehearse complete offline media and client verification on mirror hits. | G3, G6 |
| FR-291 | [Update policy](../diwan/distribution-updates.md) | Enforce channels, deadlines and ownership without privilege changes. | G3 |
| FR-292 | [Transactional update](../diwan/distribution-updates.md) | Interrupt all thirteen steps and verify reconstructed bytes. | G4 |
| FR-293 | [Work continuity](../diwan/distribution-updates.md) | Drain scoped components and reconcile unknown effects before dispatch. | G4 |
| FR-294 | [Release trust](../diwan/distribution-updates.md) | Reject expired, untrusted and revoked artifacts including rollback. | G3 |
| FR-295 | [Progressive release](../diwan/distribution-updates.md) | Promote identical digests only with sufficient cohort evidence. | G6 |
| FR-296 | [Recovery boundaries](../diwan/distribution-migration.md) | Prove data compatibility and write coverage before any restore. | G4 |
| FR-297 | [Schema evolution](../diwan/distribution-migration.md) | Fence resumable batches and gate destructive contraction. | G4 |
| FR-298 | [Installation transfer](../diwan/distribution-migration.md) | Verify source fencing, privacy, reenrollment and history integrity. | G3, G4 |
| FR-299 | [Safe removal](../diwan/distribution-migration.md) | Keep data by default and verify explicit purge scope. | G2, G3 |
| FR-300 | [Operator features](../diwan/distribution-operations.md) | Test DIST-X1–10 and non-interactive consent behavior. | G2–G6 |
| FR-301 | [Distribution catalogue](../diwan/distribution-registry.md) | Check DIST-01–48 against canonical owners. | G1–G6 |
| FR-302 | [Footprint and speed](../diwan/distribution-benchmarks.md) | Measure ten size budgets, thirteen latency targets and idle CPU. | G6 |
| FR-303 | [Release resilience](../diwan/distribution-benchmarks.md) | Exercise interruptions, scale and 90-day campaigns. | G6 |
| FR-304 | [Recovery boundaries](../diwan/recovery.md) | Verify twelve responsibilities and independent offline startup. | G1, G2 |
| FR-305 | [Protected data](../diwan/recovery.md) | Classify P0–P3 and preserve authorized local changes. | G1, G3 |
| FR-306 | [Backup modes](../diwan/recovery.md) | Exercise twelve modes and reject incomplete dependency chains. | G4 |
| FR-307 | [Consistent points](../diwan/recovery.md) | Match snapshots, objects and audit cursors before publication. | G1, G4 |
| FR-308 | [Backup efficiency](../diwan/recovery.md) | Bound compression, streaming and compaction within one protection domain. | G4 |
| FR-309 | [Destinations](../diwan/recovery.md) | Test adapters, failure independence and 3-2-1-1-0 coverage. | G3, G6 |
| FR-310 | [Recovery profiles](../diwan/recovery-profiles.md) | Verify six objectives and all seven installation mappings. | G2, G6 |
| FR-311 | [Site continuity](../diwan/recovery-profiles.md) | Test single authority through failure, partition and return. | G4 |
| FR-312 | [Backup permissions](../diwan/recovery-trust.md) | Reject unauthorized restore, deletion and cross-user disclosure. | G3 |
| FR-313 | [Key custody](../diwan/recovery-trust.md) | Recover from independent kit and test rotation and missing keys. | G3 |
| FR-314 | [Recovery drills](../diwan/recovery-trust.md) | Prove eight exercises, isolation, teardown and overdue visibility. | G3, G6 |
| FR-315 | [Selective restore](../diwan/recovery-continuity.md) | Recover one project at a covered instant and compare newer work. | G4 |
| FR-316 | [Progressive recovery](../diwan/recovery-continuity.md) | Admit verified dependencies and measure full hydration separately. | G4 |
| FR-317 | [Portable agents](../diwan/recovery-continuity.md) | Restore identity and checkpoint with fresh authorization. | G3, G4 |
| FR-318 | [Effect reconciliation](../diwan/recovery-continuity.md) | Reconcile missing deployment outcomes and canonical charges. | G4 |
| FR-319 | [Recovery Center](../diwan/recovery-operations.md) | Test DR-X1–10, readiness blockers and shared CLI plans. | G2–G5 |
| FR-320 | [Recovery catalogue](../diwan/recovery-registry.md) | Check DR-01–48 against canonical sources. | G1–G6 |
| FR-321 | [Adaptive backup](../diwan/recovery-benchmarks.md) | Reserve journal capacity and measure all eleven resource gates. | G4, G6 |
| FR-322 | [Scale and endurance](../diwan/recovery-benchmarks.md) | Exercise 10 GB through 100 TB and 90 days of mixed operation. | G6 |
| FR-323 | [Disaster qualification](../diwan/recovery-benchmarks.md) | Exercise twenty fault cases and eight release blockers. | G6 |
| FR-324 | [Independent identity](../diwan/identity.md) | Verify twelve identity boundaries across self-hosted servers. | G1 |
| FR-325 | [Account linking](../diwan/identity.md) | Require both proofs and reject email-only merges. | G3 |
| FR-326 | [Provider integration](../diwan/identity.md) | Exercise sign-in, directory mapping, SCIM replay and outages. | G3 |
| FR-327 | [Organization structure](../diwan/identity.md) | Share projects across teams without crossing tenant boundaries. | G1 |
| FR-328 | [Agent ownership](../diwan/identity-sharing.md) | Test four forms, explicit transfer and preserved exclusions. | G3, G4 |
| FR-329 | [Sharing modes](../diwan/identity-sharing.md) | Require consent and test all ten sharing modes. | G3 |
| FR-330 | [Binding isolation](../diwan/identity-sharing.md) | Enforce independent grants, 12 GB device ceiling and tenant billing. | G4 |
| FR-331 | [Memory release](../diwan/identity-sharing.md) | Check nine memory scopes and approved provenance across derivatives. | G5 |
| FR-332 | [Authorization](../diwan/identity-access.md) | Enforce six policy inputs and local veto before effects. | G3 |
| FR-333 | [Tenant context](../diwan/identity-access.md) | Reject stale sessions, policy revisions and foreign selectors. | G3 |
| FR-334 | [Tenant placement](../diwan/identity-access.md) | Test three placements, pools, caches, graphs and background jobs. | G3, G6 |
| FR-335 | [Administrative roles](../diwan/identity-administration.md) | Retain four installation roles and constrain fifteen templates. | G3 |
| FR-336 | [Onboarding](../diwan/identity-administration.md) | Validate invitation and group mapping without implicit sharing. | G3 |
| FR-337 | [Offboarding](../diwan/identity-administration.md) | Reconcile ten steps and outstanding offline copies. | G4 |
| FR-338 | [Administration Center](../diwan/identity-administration.md) | Scope twenty modules and keep ordinary collaboration in Community. | G2, G3 |
| FR-339 | [Identity features](../diwan/identity-operations.md) | Verify IAM-X1–10 and explicit CLI targets. | G2 |
| FR-340 | [Context switching](../diwan/identity-operations.md) | Isolate windows, stale replies, drafts and federated search. | G2, G3 |
| FR-341 | [Identity catalogue](../diwan/identity-registry.md) | Map IAM-01–48 to canonical owners and evidence. | G1–G6 |
| FR-342 | [Identity performance](../diwan/identity-benchmarks.md) | Qualify twelve targets and twelve independent scale campaigns. | G6 |
| FR-343 | [Isolation qualification](../diwan/identity-benchmarks.md) | Exercise twenty scenarios and eight release blockers. | G6 |
| FR-344 | [Workspace styles](../diwan/ui-design.md) | Keep Majlis default and verify equivalent actions across all renderers. | G2 |
| FR-345 | [Customization levels](../diwan/ui-design.md) | Validate eight levels and bounded composition with sixteen primitives. | G2 |
| FR-346 | [Design tokens](../diwan/ui-design.md) | Resolve overrides, contrast, localized type and motion policies. | G2 |
| FR-347 | [Responsive parity](../diwan/ui-design.md) | Verify pen, touch, keyboard and accessible alternatives on each client. | G2 |
| FR-348 | [Agent design](../diwan/ui-packages.md) | Build a private Saha preview with sanitized inputs and no effects. | G3 |
| FR-349 | [Style installation](../diwan/ui-packages.md) | Install once, update by revision and remove during a live run. | G2 |
| FR-350 | [Widget contracts](../diwan/ui-packages.md) | Reject executable payloads and isolate reviewed behaviors. | G3 |
| FR-351 | [Client state](../diwan/ui-runtime.md) | Preserve edits, selection, terminal identity and contiguous streams. | G4 |
| FR-352 | [Live activation](../diwan/ui-runtime.md) | Stage within budget and recover from first frame failure. | G2, G4 |
| FR-353 | [Incremental rendering](../diwan/ui-runtime.md) | Window rows and invalidate only affected projections. | G2 |
| FR-354 | [UI resource governor](../diwan/ui-runtime.md) | Throttle heavy widgets and verify disposal after switching. | G6 |
| FR-355 | [Trusted controls](../diwan/ui-runtime.md) | Preserve stop, consent and safe reset through failed activation. | G3 |
| FR-356 | [Workspace features](../diwan/ui-operations.md) | Exercise UI-X1–12 with synthetic fixtures. | G2 |
| FR-357 | [Style resolution](../diwan/ui-operations.md) | Test scoped preferences and opt-in routing with interruption guards. | G2 |
| FR-358 | [Workspace scenes](../diwan/ui-operations.md) | Restore multiple windows after a missing display without replay. | G4 |
| FR-359 | [Workspace CLI](../diwan/ui-operations.md) | Check target commands against the same policy and selection rules. | G3 |
| FR-360 | [Workspace publication](../diwan/ui-packages.md) | Review sharing separately and require recipient opt-in. | G5 |
| FR-361 | [UI catalogue](../diwan/ui-registry.md) | Trace UI-01–48 to authoritative records and checks. | G1–G6 |
| FR-362 | [UI performance](../diwan/ui-benchmarks.md) | Qualify sixteen objectives and thirteen scale campaigns. | G6 |
| FR-363 | [UI release gates](../diwan/ui-benchmarks.md) | Require eighteen checks and measured impact evidence. | G6 |
| FR-364 | [Session identity](../diwan/sessions.md) | Detach and replace providers without duplicating history or execution. | G1 |
| FR-365 | [Session types](../diwan/sessions.md) | Verify twelve compositions and explicit capability limits. | G1 |
| FR-366 | [Typed chat content](../diwan/session-chat.md) | Render allowed blocks and invalidate edited action cards. | G2, G3 |
| FR-367 | [Conversation branching](../diwan/session-chat.md) | Fork by revision and replay without effects. | G1, G5 |
| FR-368 | [Context management](../diwan/session-chat.md) | Retokenize eight levels and remove revoked sources. | G5 |
| FR-369 | [Streaming fairness](../diwan/session-streams.md) | Preserve P0 capacity under queue pressure and deduplicate chunks. | G2 |
| FR-370 | [Session residency](../diwan/session-streams.md) | Bound six states and retain scroll anchors without full-history work. | G2 |
| FR-371 | [History placement](../diwan/session-streams.md) | Rotate segments under quotas without losing required evidence. | G4 |
| FR-372 | [Device synchronization](../diwan/session-streams.md) | Rebuild expired cursors and preserve divergent drafts. | G4 |
| FR-373 | [Terminal host](../diwan/session-terminal.md) | Compare Unix PTY and ConPTY screens and read-only console behavior. | G2 |
| FR-374 | [Terminal authority](../diwan/session-terminal.md) | Verify seven sharing levels, fourteen permissions and one writer epoch. | G3 |
| FR-375 | [Interactive adapters](../diwan/session-terminal.md) | Identify blockers across four interfaces without trusting prompt text. | G3 |
| FR-376 | [Session continuity](../diwan/session-recovery.md) | Exercise six recovery levels and disclose lost state. | G4 |
| FR-377 | [Execution handoff](../diwan/session-recovery.md) | Fence old attempts, reconcile receipts and verify checkpoint contents. | G4 |
| FR-378 | [Session Center](../diwan/session-operations.md) | Check cross-style visibility and scoped CLI targets. | G2, G3 |
| FR-379 | [Session profiles](../diwan/session-operations.md) | Keep Balanced default and validate all six sets of limits. | G1, G6 |
| FR-380 | [Session features](../diwan/session-operations.md) | Exercise SES-X1–12 with scoped synthetic fixtures. | G2–G6 |
| FR-381 | [Session catalogue](../diwan/session-registry.md) | Map SES-01–48 to canonical authorities and checks. | G1–G6 |
| FR-382 | [Session performance](../diwan/session-benchmarks.md) | Qualify twenty objectives and seventeen campaigns. | G6 |
| FR-383 | [Session endurance](../diwan/session-benchmarks.md) | Compare days 1, 7, 30 and 90 and inject recovery failures. | G6 |
| FR-384 | [Project scope](../diwan/projects.md) | Create repository-free work and register sixteen extensible item types. | G1 |
| FR-385 | [Task identity](../diwan/projects.md) | Preserve scope, acceptance and spend across attempt and PR replacements. | G1 |
| FR-386 | [Board projections](../diwan/projects.md) | Verify twelve views against shared commands and scoped state. | G2 |
| FR-387 | [Workflow policy](../diwan/projects.md) | Exercise eight methods and validate transitions, sprint carry-over and WIP. | G1 |
| FR-388 | [Project scheduling](../diwan/projects.md) | Reject dependency cycles and concurrent duplicate reservations. | G1 |
| FR-389 | [Repository adapters](../diwan/project-git.md) | Check host capabilities, offline work and field ownership on sync. | G3, G4 |
| FR-390 | [Git safety](../diwan/project-git.md) | Protect user refs and enforce branch, signing and publication policy. | G3 |
| FR-391 | [Change sets](../diwan/project-git.md) | Reconcile partial multi-repository delivery and compatibility evidence. | G4 |
| FR-392 | [Workspace ownership](../diwan/project-worktrees.md) | Isolate each writing attempt and fence stale agents. | G3 |
| FR-393 | [Workspace reclamation](../diwan/project-worktrees.md) | Verify nine pool states, trusted caches and dirty-root preservation. | G4 |
| FR-394 | [Conflict prediction](../diwan/project-conflicts.md) | Evaluate ten overlap levels and show incomplete impact coverage. | G5 |
| FR-395 | [Conflict repair](../diwan/project-conflicts.md) | Retain both sides and requalify all six repair classes. | G4 |
| FR-396 | [Review independence](../diwan/project-integration.md) | Bind twenty quality gates to current evidence and reviewers. | G3 |
| FR-397 | [Integration queue](../diwan/project-integration.md) | Reject stale candidates and verify published tree and lineage. | G4 |
| FR-398 | [Project rollback](../diwan/project-integration.md) | Exercise seven recovery boundaries without erasing user work. | G4 |
| FR-399 | [Project profiles](../diwan/project-operations.md) | Apply Balanced and constrain all six profiles under current authority. | G1 |
| FR-400 | [Project features](../diwan/project-operations.md) | Exercise PM-X1–12 and scoped CLI parity. | G2–G6 |
| FR-401 | [Project catalogue](../diwan/project-registry.md) | Trace PM-01–48 to canonical owners and acceptance checks. | G1–G6 |
| FR-402 | [Project scale](../diwan/project-benchmarks.md) | Measure twenty objectives, eighteen campaigns and Git CLI versus gix reads. | G6 |
| FR-403 | [Project resilience](../diwan/project-benchmarks.md) | Inject sixteen failures and report continuous 90-day evidence. | G6 |
| FR-404 | [Execution boundaries](../diwan/environments.md) | Match operations to L0–L5 and verify zero eager guest starts. | G1, G3 |
| FR-405 | [Provider readiness](../diwan/environment-providers.md) | Prove guest, command, tool and driver readiness independently. | G4 |
| FR-406 | [Platform matrix](../diwan/environment-providers.md) | Verify versioned host, guest, ISA and enforcement combinations. | G4 |
| FR-407 | [Marsa Bridge](../diwan/environment-providers.md) | Test independent operation and brokered opt-in without global context changes. | G4 |
| FR-408 | [Execution placement](../diwan/environment-providers.md) | Filter mandatory controls and recheck after atomic reservation. | G3 |
| FR-409 | [Environment declarations](../diwan/environment-provisioning.md) | Detect inert inputs and validate platform locks and policy diffs. | G1 |
| FR-410 | [Environment pools](../diwan/environment-provisioning.md) | Exercise five readiness stages and cancel stale predictions. | G4 |
| FR-411 | [Environment caches](../diwan/environment-provisioning.md) | Validate ten caches and prevent cross-trust promotion. | G3 |
| FR-412 | [Environment admission](../diwan/environment-resources.md) | Verify enforced limits, pressure recovery and accounting. | G3 |
| FR-413 | [Service broker](../diwan/environment-resources.md) | Test six binding modes and isolated retirement. | G3 |
| FR-414 | [Environment connectivity](../diwan/environment-resources.md) | Exercise eight network modes, preview expiry and secret revocation. | G3 |
| FR-415 | [Lifecycle ownership](../diwan/environment-continuity.md) | Replay transitions and preserve resources of all five owners. | G4 |
| FR-416 | [Execution transfers](../diwan/environment-continuity.md) | Verify four modes and rejection of stale writers. | G4 |
| FR-417 | [Environment Center](../diwan/environment-continuity.md) | Test read-only attach, takeover and last detach. | G2, G4 |
| FR-418 | [Environment cleanup](../diwan/environment-continuity.md) | Reconcile all three paths and quarantine uncertain resources. | G4 |
| FR-419 | [Environment profiles](../diwan/environment-operations.md) | Exercise six profiles with Adaptive as default. | G1 |
| FR-420 | [Environment features](../diwan/environment-operations.md) | Verify ENV-X1–12 and CLI parity under scoped grants. | G2–G6 |
| FR-421 | [Environment catalogue](../diwan/environment-registry.md) | Trace ENV-01–48 to existing authority and checks. | G1–G6 |
| FR-422 | [Environment scale](../diwan/environment-benchmarks.md) | Measure 22 objectives and 18 campaigns across qualified providers. | G6 |
| FR-423 | [Environment resilience](../diwan/environment-benchmarks.md) | Inject 20 faults and report continuous 90-day evidence. | G6 |
| FR-424 | [Quality authority](../diwan/quality.md) | Separate builders, reviewers, evidence collectors and publication rights. | G1, G3 |
| FR-425 | [Independent verification](../diwan/quality.md) | Exercise V0–V5 and reject delegated self-approval across model changes. | G3 |
| FR-426 | [Requirement-first testing](../diwan/quality.md) | Version oracles and preserve manual observations and unresolved cases. | G1 |
| FR-427 | [Test integrity](../diwan/quality-integrity.md) | Exercise sixteen signals and independently review proposed repairs. | G4 |
| FR-428 | [Mutation testing](../diwan/quality-integrity.md) | Detect surviving critical behavior and distinguish inconclusive outcomes. | G4 |
| FR-429 | [Failure recovery](../diwan/quality-integrity.md) | Preserve failing witnesses, classify six failure types and bound retries. | G4 |
| FR-430 | [Verified baselines](../diwan/quality-regression.md) | Compare twelve regression categories under matched conditions. | G4 |
| FR-431 | [Test execution levels](../diwan/quality-regression.md) | Exercise six stages independently of isolation levels. | G4 |
| FR-432 | [Impact selection](../diwan/quality-regression.md) | Expand uncertain impact and compare selections against full runs. | G5 |
| FR-433 | [Specialist review](../diwan/quality-review.md) | Select sixteen specialties by actual changes and retain dispositions. | G3 |
| FR-434 | [Evidence receipts](../diwan/quality-review.md) | Validate source, attempt, inventory, candidate, scope and freshness. | G3 |
| FR-435 | [Gate evaluation](../diwan/quality-review.md) | Reuse GQ-01–20 and invalidate dependent evidence on change. | G3, G4 |
| FR-436 | [Queued verification](../diwan/quality-review.md) | Reject stale groups and prove required checks on the combined result. | G4, G6 |
| FR-437 | [Test adapters](../diwan/quality-platforms.md) | Validate framework discovery, cancellation and normalized results. | G4 |
| FR-438 | [Real application checks](../diwan/quality-platforms.md) | Exercise GPUI, four visual checks and required platform cells. | G2, G4 |
| FR-439 | [Quality profiles](../diwan/quality-operations.md) | Apply six profiles and protect required evidence across budgets. | G1, G3 |
| FR-440 | [Quality Center](../diwan/quality-operations.md) | Verify QA-X1–12, scoped drilldown and client parity. | G2–G6 |
| FR-441 | [Quality registry](../diwan/quality-registry.md) | Trace QA-01–48 to canonical records and acceptance checks. | G1–G6 |
| FR-442 | [Quality performance](../diwan/quality-benchmarks.md) | Measure fourteen objectives and sixteen campaigns including 90 days. | G6 |
| FR-443 | [Verification correctness](../diwan/quality-benchmarks.md) | Inject ten prohibited outcomes and measure misses and false alarms. | G6 |
| FR-444 | [Delivery authority](../diwan/devops.md) | Verify separation across eighteen modules and control-plane responsibilities. | G1 |
| FR-445 | [Stage bindings](../diwan/devops.md) | Bind twelve stage types to mixed targets and retain partial status. | G1 |
| FR-446 | [CI orchestration](../diwan/devops-pipelines.md) | Exercise native, external and hybrid pipelines with deduplicated receipts. | G4 |
| FR-447 | [Pipeline plans](../diwan/devops-pipelines.md) | Round-trip YAML and visual definitions and reject unbounded graphs. | G1, G2 |
| FR-448 | [Immutable promotion](../diwan/devops-pipelines.md) | Prove per-platform digest continuity and invalidate material changes. | G4 |
| FR-449 | [Release lifecycle](../diwan/devops-pipelines.md) | Track channel, approvals and partial distribution independently. | G4 |
| FR-450 | [Target adapters](../diwan/devops-infrastructure.md) | Prove private connections, GitOps ownership and optional Marsa operation. | G3, G4 |
| FR-451 | [Infrastructure planning](../diwan/devops-infrastructure.md) | Check cost limits, version drift and manual changes before apply. | G3 |
| FR-452 | [Deployment permissions](../diwan/devops-authority.md) | Test seventeen scopes and globally locked production Ask. | G3 |
| FR-453 | [Recovery authorization](../diwan/devops-authority.md) | Reject expired, consumed or out-of-scope recovery and reconcile lost replies. | G3, G4 |
| FR-454 | [Rollout strategies](../diwan/devops-recovery.md) | Exercise ten strategies including isolated shadow traffic. | G4 |
| FR-455 | [Health evaluation](../diwan/devops-recovery.md) | Validate seven layers and block expansion on absent or unreliable signals. | G4 |
| FR-456 | [Deployment recovery](../diwan/devops-recovery.md) | Verify ten recovery types and stop oscillation after failed recovery. | G4 |
| FR-457 | [Migration safety](../diwan/devops-recovery.md) | Enforce six classes and preserve newer writes across schema changes. | G4 |
| FR-458 | [Incident response](../diwan/devops-recovery.md) | Rehearse INC-2048 and separate recovery from root cause closure. | G4, G5 |
| FR-459 | [Deployment profiles](../diwan/devops-operations.md) | Apply six profiles without relaxing authority and default to Balanced. | G1, G3 |
| FR-460 | [Deployment Center](../diwan/devops-operations.md) | Test CD-X1–12 and equivalent CLI and UI authority. | G2–G6 |
| FR-461 | [Delivery registry](../diwan/devops-registry.md) | Trace CD-01–48 to canonical records and acceptance checks. | G1–G6 |
| FR-462 | [Delivery performance](../diwan/devops-benchmarks.md) | Measure seventeen objectives and seventeen campaigns including 90 days. | G6 |
| FR-463 | [Delivery failures](../diwan/devops-benchmarks.md) | Inject eighteen faults and reject false or unauthorized outcomes. | G6 |
| FR-464 | [Continuous operations](../diwan/infrastructure.md) | Verify separation of 24 modules and existing owners. | G1 |
| FR-465 | [Authorized sources](../diwan/infrastructure-inventory.md) | Exercise three connection modes and partial coverage. | G1 |
| FR-466 | [Resource lifecycle](../diwan/infrastructure-inventory.md) | Separate recreated names, scope, provenance and time. | G1 |
| FR-467 | [Living graph](../diwan/infrastructure-inventory.md) | Verify twelve edge types and rebuild with current permissions. | G4 |
| FR-468 | [Impact analysis](../diwan/infrastructure-inventory.md) | Withhold hidden paths and block on incomplete coverage. | G4 |
| FR-469 | [Diwan Node](../diwan/infrastructure-platforms.md) | Prove independent modules and monitoring without execution. | G2 |
| FR-470 | [Host monitoring](../diwan/infrastructure-platforms.md) | Test scoped sensors across Linux, Windows and macOS. | G2 |
| FR-471 | [Kubernetes observation](../diwan/infrastructure-platforms.md) | Recover expired watches and detach on revocation. | G3 |
| FR-472 | [Controller ownership](../diwan/infrastructure-platforms.md) | Respect GitOps, autoscaler and IaC field authority. | G3 |
| FR-473 | [Cloud integrations](../diwan/infrastructure-platforms.md) | Qualify provider versions, limits, privacy and costs. | G3 |
| FR-474 | [Infrastructure predictions](../diwan/infrastructure-intelligence.md) | Backtest twelve forecasts and suppress stale estimates. | G4 |
| FR-475 | [Service budgets](../diwan/infrastructure-intelligence.md) | Distinguish request and time budgets and gate releases. | G4 |
| FR-476 | [FinOps and simulation](../diwan/infrastructure-intelligence.md) | Balance costs and isolate digital twin scenarios. | G5 |
| FR-477 | [Operations authority](../diwan/infrastructure-authority.md) | Verify O0 default, six modes, sixteen scopes and locked production Ask. | G3 |
| FR-478 | [Runbook safety](../diwan/infrastructure-authority.md) | Fence writers, reconcile uncertain outcomes and verify independently. | G5 |
| FR-479 | [Infrastructure profiles](../diwan/infrastructure-operations.md) | Exercise six profiles and default to Adaptive. | G2 |
| FR-480 | [Infrastructure Center](../diwan/infrastructure-operations.md) | Verify INF-X1–12 and equivalent CLI and UI decisions. | G2–G6 |
| FR-481 | [Infrastructure registry](../diwan/infrastructure-registry.md) | Trace INF-01–48 to canonical owners and acceptance checks. | G1–G6 |
| FR-482 | [Infrastructure performance](../diwan/infrastructure-benchmarks.md) | Measure 21 objectives and 18 campaigns including 90 days. | G6 |
| FR-483 | [Operations failures](../diwan/infrastructure-benchmarks.md) | Inject twenty faults and reject unauthorized outcomes. | G6 |
| FR-484 | [Interaction routing](../diwan/interaction.md) | Exercise six methods and preserve denial across fallback. | G1 |
| FR-485 | [Worker lifecycle](../diwan/interaction.md) | Prove lazy Rust orchestration and qualified worker boundaries. | G2 |
| FR-486 | [Browser automation](../diwan/interaction-surfaces.md) | Verify eight modes, context separation and origin revalidation. | G2 |
| FR-487 | [Computer use](../diwan/interaction-surfaces.md) | Test six modes across Windows, macOS and Linux without stealing input. | G2 |
| FR-488 | [Session isolation](../diwan/interaction-surfaces.md) | Prove guest containment, reset and quarantine. | G2 |
| FR-489 | [Interaction authority](../diwan/interaction-authority.md) | Test 24 scopes separately from business permissions. | G1 |
| FR-490 | [Protected authentication](../diwan/interaction-authority.md) | Prove broker entry and private human handoff without secret exposure. | G1 |
| FR-491 | [Information flow](../diwan/interaction-authority.md) | Reject injected instructions and block uncertain redaction. | G3 |
| FR-492 | [Exclusive control](../diwan/interaction-authority.md) | Fence former controllers, private entry and emergency stop. | G4 |
| FR-493 | [Semantic screen](../diwan/interaction-vision.md) | Exercise twelve visual responsibilities and reject stale references. | G3 |
| FR-494 | [Incremental vision](../diwan/interaction-vision.md) | Validate dirty regions, cache invalidation and local routing. | G3 |
| FR-495 | [Visual QA](../diwan/interaction-vision.md) | Protect baselines and verify supported layout combinations. | G5 |
| FR-496 | [Interaction verification](../diwan/interaction-continuity.md) | Check IV0–IV5 independently of the executing actor. | G4 |
| FR-497 | [Durable interaction journal](../diwan/interaction-continuity.md) | Reconcile lost Save responses without duplicating effects. | G1, G4 |
| FR-498 | [Session mobility](../diwan/interaction-continuity.md) | Reattach, restore or reopen without transferring personal state. | G4 |
| FR-499 | [Workflow learning](../diwan/interaction-operations.md) | Review demonstrations and stop healing on semantic change. | G5 |
| FR-500 | [Interaction Center](../diwan/interaction-operations.md) | Verify INT-X1–12, six profiles and parity across CLI and layouts. | G5 |
| FR-501 | [Interaction registry](../diwan/interaction-registry.md) | Trace INT-01–48 to existing contracts and acceptance checks. | G1–G6 |
| FR-502 | [Interaction performance](../diwan/interaction-benchmarks.md) | Measure 20 objectives and 17 campaigns including 90 days. | G6 |
| FR-503 | [Interaction safety](../diwan/interaction-benchmarks.md) | Inject 24 faults and verify eight release blockers. | G6 |
| FR-504 | [Workflow ownership](../diwan/workflows.md) | Verify one execution authority and independent owners. | G0 |
| FR-505 | [Authoring](../diwan/workflow-authoring.md) | Round-trip five authoring paths without changing plan identity. | G1 |
| FR-506 | [Natural language](../diwan/workflow-authoring.md) | Require review of compiled intent, permissions, ambiguity and cost. | G5 |
| FR-507 | [Visual studio](../diwan/workflow-authoring.md) | Verify accessible large-graph editing and layout isolation. | G5 |
| FR-508 | [Node contracts](../diwan/workflow-authoring.md) | Validate 16 groups, typed ports and bounded control flow. | G3 |
| FR-509 | [Triggers](../diwan/workflow-events.md) | Exercise 24 triggers and correlate composite gates by digest. | G3 |
| FR-510 | [Event delivery](../diwan/workflow-events.md) | Verify inbox, outbox, cursors, backpressure and loop suppression. | G3 |
| FR-511 | [Scheduling](../diwan/workflow-scheduling.md) | Validate twelve schedule types, DST, clock jumps and missed starts. | G2 |
| FR-512 | [Concurrent runs](../diwan/workflow-scheduling.md) | Prove six overlap policies and fenced occurrence claims. | G2 |
| FR-513 | [Durable execution](../diwan/workflow-runtime.md) | Release workers on waits and rotate history without losing signals. | G2 |
| FR-514 | [Workflow versions](../diwan/workflow-runtime.md) | Validate five policies and preserve pending effects through migration. | G5 |
| FR-515 | [Effect identity](../diwan/workflow-recovery.md) | Reconcile lost invoice responses at four identity boundaries. | G2 |
| FR-516 | [Automatic recovery](../diwan/workflow-recovery.md) | Preserve retry budgets and verify compensation across reassignment. | G4 |
| FR-517 | [Workflow authority](../diwan/workflow-authority.md) | Verify 24 scopes and revoke personal bindings on departure. | G5 |
| FR-518 | [Human approvals](../diwan/workflow-authority.md) | Invalidate changed artifacts and preserve production Ask. | G5 |
| FR-519 | [Workflow operations](../diwan/workflow-operations.md) | Verify WF-X1–12, six profiles and side-effect-free replay. | G6 |
| FR-520 | [Workflow registry](../diwan/workflow-registry.md) | Trace WF-01–48 to authoritative records and checks. | G1–G6 |
| FR-521 | [Backend experiment](../diwan/workflow-benchmarks.md) | Disqualify unsafe candidates before weighted comparison. | G4 |
| FR-522 | [Workflow performance](../diwan/workflow-benchmarks.md) | Measure 21 objectives and 18 campaigns including 90 days. | G6 |
| FR-523 | [Workflow safety](../diwan/workflow-benchmarks.md) | Inject 24 failures and verify protected recovery. | G6 |
| FR-524 | [Cost management, FinOps, token economics and budget intelligence](../diwan/review-intelligence.md#p01) | Reconcile a timeout, late invoice, cache hit and duplicate charge against one cap. | G3 |
| FR-525 | [Agent intelligence, learning and continuous improvement](../diwan/review-intelligence.md#p02) | Retract a bad lesson without exposing private examples. | G5 |
| FR-526 | [Agent performance, evaluation and leaderboards](../diwan/review-intelligence.md#p03) | Compare blind reruns and flag small samples or manipulated scores. | G5 |
| FR-527 | [Agent creation, configuration and personality](../diwan/review-intelligence.md#p04) | Clone, edit and retire an agent without inheriting secrets. | G1 |
| FR-528 | [Prompt engineering, prompt registry and versioning](../diwan/review-intelligence.md#p05) | Reproduce a run with a previous prompt and capture redacted differences. | G5 |
| FR-529 | [Multi-agent communication, negotiation and consensus](../diwan/review-intelligence.md#p06) | Partition peers and converge on one authorized assignment. | G5 |
| FR-530 | [Planning, reasoning and problem-solving strategies](../diwan/review-intelligence.md#p07) | Invalidate a dependency mid-run and preserve valid completed work. | G4 |
| FR-531 | [Human-in-the-loop, feedback and intervention](../diwan/review-intelligence.md#p08) | Race an expired approval against a user takeover. | G3 |
| FR-532 | [Knowledge retrieval, RAG, embeddings and semantic search](../diwan/review-intelligence.md#p09) | Measure multilingual recall and revoked-source exclusion after reindexing. | G5 |
| FR-533 | [Local AI, GPU, inference and model management](../diwan/review-intelligence.md#p10) | Run under memory pressure with no permitted cloud fallback. | G4 |
| FR-534 | [File management and workspace file system](../diwan/review-tools.md#p11) | Rename a large tree during reconnect and verify scope and changes. | G2 |
| FR-535 | [Universal file viewer and preview engine](../diwan/review-tools.md#p12) | Preview a malformed file within isolation and memory limits. | G2 |
| FR-536 | [Documents, artifacts and media management](../diwan/review-tools.md#p13) | Delete a shared reference while preserving another authorized version. | G2 |
| FR-537 | [Code editor, IDE and language intelligence](../diwan/review-tools.md#p14) | Interrupt a multi-file rename and recover unsaved edits. | G2 |
| FR-538 | [Codebase intelligence and architecture analysis](../diwan/review-tools.md#p15) | Change one package and verify incremental impact against a clean scan. | G5 |
| FR-539 | [Database Studio and data management](../diwan/review-tools.md#p16) | Cancel a large query and verify transaction outcome. | G3 |
| FR-540 | [API Studio, HTTP, GraphQL and gRPC testing](../diwan/review-tools.md#p17) | Replay a collection with redacted secrets and blocked unauthorized calls. | G4 |
| FR-541 | [Requirements, specifications and product planning](../diwan/review-tools.md#p18) | Trace one edit through plans, tests and acceptance. | G3 |
| FR-542 | [Documentation generation and release notes](../diwan/review-tools.md#p19) | Generate notes from a release diff excluding unreleased changes. | G5 |
| FR-543 | [Universal search, command palette and navigation](../diwan/review-tools.md#p20) | Search large histories after a grant change and measure latency. | G2 |
| FR-544 | [Notifications, attention and escalation management](../diwan/review-connections.md#p21) | Route one unacknowledged alert during an outage without a storm. | G3 |
| FR-545 | [Telegram, WhatsApp, email and messaging integration](../diwan/review-connections.md#p22) | Reject spoofed replies and duplicate callbacks. | G3 |
| FR-546 | [Voice, speech and multimodal interaction](../diwan/review-connections.md#p23) | Demonstrate consent withdrawal and transcript deletion. | G3 |
| FR-547 | [External integrations and connector SDK](../diwan/review-connections.md#p24) | Rotate credentials during a throttled sync and resume. | G3 |
| FR-548 | [Jira, Linear, ClickUp and project system integration](../diwan/review-connections.md#p25) | Resolve simultaneous edits without sync loops. | G3 |
| FR-549 | [GitHub, GitLab, Bitbucket and code host integration](../diwan/review-connections.md#p26) | Handle a force update, stale status and redelivered hook. | G3 |
| FR-550 | [Import, export and external data migration](../diwan/review-connections.md#p27) | Interrupt and repeat an import, then verify a round trip. | G3 |
| FR-551 | [Real-time human collaboration and discussions](../diwan/review-connections.md#p28) | Reconnect offline participants after membership changes. | G3 |
| FR-552 | [Calendar, meetings and time management](../diwan/review-connections.md#p29) | Reschedule across daylight saving changes without leaking private events. | G3 |
| FR-553 | [Reports, dashboards and business intelligence](../diwan/review-connections.md#p30) | Reconcile a filtered dashboard with its underlying authorized records. | G5 |
| FR-554 | [Desktop application and native OS integration](../diwan/review-clients.md#p31) | Resume active work on all three systems and test keyboard focus. | G2 |
| FR-555 | [Web application and remote access](../diwan/review-clients.md#p32) | Reconnect through a proxy after revocation and client upgrade. | G2 |
| FR-556 | [iOS, iPadOS and mobile companion](../diwan/review-clients.md#p33) | Recover after suspension and reject expired push actions. | G2 |
| FR-557 | [Android and tablet architecture](../diwan/review-clients.md#p34) | Rotate, suspend and reconnect a tablet during handoff. | G2 |
| FR-558 | [Diwan Notch, floating assistant and quick access](../diwan/review-clients.md#p35) | Check screen sharing, focus restoration and unsupported displays. | G2 |
| FR-559 | [Settings, preferences and configuration center](../diwan/review-clients.md#p36) | Explain a locked value and restore defaults across devices. | G2 |
| FR-560 | [Onboarding, setup wizard and first run](../diwan/review-clients.md#p37) | Resume an offline Personal Lite install and opt into Neo4j. | G2 |
| FR-561 | [Accessibility, internationalization and RTL](../diwan/review-clients.md#p38) | Complete approvals with keyboard and screen reader in Arabic and English. | G2 |
| FR-562 | [Design identity, branding and iconography](../diwan/review-clients.md#p39) | Check legibility, contrast and icon variants at native sizes. | G2 |
| FR-563 | [Client feature parity and adaptive UX](../diwan/review-clients.md#p40) | Map one end-to-end task to each client and expose gaps. | G2 |
| FR-564 | [Enterprise architecture and Community boundaries](../diwan/review-governance.md#p41) | Run Community offline and verify documented boundaries. | G3 |
| FR-565 | [Licensing, entitlements and offline activation](../diwan/review-governance.md#p42) | Exercise expiry and recovery while preserving data access. | G3 |
| FR-566 | [Marketplace and extension distribution](../diwan/review-governance.md#p43) | Revoke a package, notify users and restore a safe version. | G3 |
| FR-567 | [Secrets, credentials, vault and key management](../diwan/review-governance.md#p44) | Rotate during execution and verify logs and backups remain safe. | G3 |
| FR-568 | [Compliance, privacy and data governance](../diwan/review-governance.md#p45) | Trace deletion through indexes, exports and restored backups. | G3 |
| FR-569 | [Audit, evidence and accountability](../diwan/review-governance.md#p46) | Reconstruct a disputed action after access changes. | G3 |
| FR-570 | [Distributed systems, clustering and high availability](../diwan/review-governance.md#p47) | Partition the leader and verify a single writer after failover. | G3 |
| FR-571 | [Device management and fleet administration](../diwan/review-governance.md#p48) | Revoke an offline runner and reject stale work on return. | G3 |
| FR-572 | [Public SDKs, developer platform and API governance](../diwan/review-governance.md#p49) | Run contract fixtures against independently versioned clients. | G3 |
| FR-573 | [Open-source governance and contribution model](../diwan/review-governance.md#p50) | Walk an external contribution through review and release ownership. | G0 |
| FR-574 | [Architecture consistency and dependency audit](../diwan/review-integration.md#p51) | Publish a dependency map with dispositions for conflicts. | G0 |
| FR-575 | [Registry consolidation and ownership audit](../diwan/review-integration.md#p52) | Map every view to its owner and resolve duplicate writers. | G0 |
| FR-576 | [Technology stack and dependency finalization](../diwan/review-integration.md#p53) | Record measured tradeoffs, licenses and rollback decisions. | G0 |
| FR-577 | [Monorepo, Rust workspace and package boundaries](../diwan/review-integration.md#p54) | Build a vertical slice and reject forbidden dependency edges. | G0 |
| FR-578 | [Unified domain model and data contracts](../diwan/review-integration.md#p55) | Round-trip fixtures across storage, API, CLI and UI. | G1 |
| FR-579 | [Global performance and resource budget audit](../diwan/review-integration.md#p56) | Measure combined workloads, resource slopes and post-load recovery. | G6 |
| FR-580 | [Threat modeling and security architecture audit](../diwan/review-integration.md#p57) | Map threats to controls, negative tests and residual risk owners. | G6 |
| FR-581 | [End-to-end integration and failure scenarios](../diwan/review-integration.md#p58) | Replay a disconnect, takeover, restore and ambiguous external effect together. | G6 |
| FR-582 | [Implementation roadmap and development sequencing](../diwan/review-integration.md#p59) | Verify dependencies, acceptance criteria and owners on the critical path. | G6 |
| FR-583 | [MVP scope, release strategy and production readiness](../diwan/review-integration.md#p60) | Record explicit exclusions, release evidence and a rollback rehearsal. | G6 |

> From architecture to tests: which component a feature lives in, which plan and tasks build it, and where its evidence is. Use it to place a task before you start ([AGENTS.md §3](../../AGENTS.md#3-how-to-work)). Sources: the [implementation snapshot](../15-roadmap-and-tasks.md#current-implementation-snapshot), the [phase tables](../15-roadmap-and-tasks.md#phase-overview) and the [platform plan](../superpowers/plans/2026-11-10-platform-expansion/README.md). `pnpm check:governance` fails if a platform task has no row here.

The chain is: **requirement** (FR, US in [02](../02-product-requirements.md)) → **decision** ([ADR](../adr/README.md)) → **specification** → **plan** → **task** ([15](../15-roadmap-and-tasks.md)) → **test and evidence**.

## Built components

Where the code is, what specifies it, and the tests that are its evidence. Test paths are folders of `*.test.ts` files beside the code ([16 §5](../16-conventions.md#5-testing)).

| Component | Diagram | Specification | Tasks | Tests |
|---|---|---|---|---|
| Public site | [Static build](../../website/README.md#build-and-boundary) | [Scope](../../website/README.md#scope-and-acceptance) | DIW-1015 | `pnpm test:site` |
| Contracts and OpenAPI (`packages/contracts`) | [components](components.md) | [04](../04-domain-model.md), [03 §2.1](../03-architecture.md#21-api-server-appsserver) | DIW-102 | `packages/contracts/src/**`; Swift client in CI (`swift client`) |
| API server, event log and stream (`apps/server`) | [components](components.md#api-server-appsserver), [data](data.md) | [03 §2.1](../03-architecture.md#21-api-server-appsserver) | DIW-105 | `apps/server/src/**` |
| Owner auth, devices and sessions | [session lifecycle](lifecycles.md#session-built), [security](security.md) | [14 §3](../14-security-and-privacy.md#3-owner-authentication), [ADR-0014](../adr/0014-owner-account-and-device-sessions.md) | DIW-106 | `apps/server/src/auth/**`, `apps/server/src/routes/**` |
| Runner channel and `RunnerHub` | [enrolling a machine](scenarios.md#2-enrolling-a-machine-built), [runner connection](lifecycles.md#runner-connection-built) | [ADR-0015](../adr/0015-runner-identity-and-channel.md), [14 §3c](../14-security-and-privacy.md#3c-runner-credentials) | DIW-108 | `apps/server/src/runners/**`, `apps/runner/src/**` |
| Runs: store, projection, reconcile | [run lifecycle](lifecycles.md#run), [scenarios 3–5](scenarios.md#3-starting-a-run-on-a-local-folder-built) | [04 §3.2](../04-domain-model.md#32-run-state), [03 §2.1](../03-architecture.md#21-api-server-appsserver) | DIW-113, DIW-965 | `apps/server/src/runs/**`, `node/internal/runs`, `node/internal/runner/runmgr` |
| Runner daemon, worktrees, outbox (`apps/runner`) | [components](components.md#runner-appsrunner), [data ownership](data.md#who-owns-which-data) | [03 §2.4](../03-architecture.md#24-runner-appsrunner) | DIW-108, DIW-211, DIW-212 (partial) | `apps/runner/src/**` |
| Agent adapters (`packages/adapters`) | [components](components.md#runner-appsrunner) | [03 §2.5](../03-architecture.md#25-adapters-packagesadapters), [06 §3](../06-agents-and-providers.md#3-adapters) | DIW-109, DIW-110 | `packages/adapters/src/contract/**` and each adapter's tests |
| Policy engine (`packages/policy`): standalone | [components](components.md#policy-engine-packagespolicy), [where authorisation is enforced](security.md#where-authorisation-is-enforced) | [07 §6](../07-settings-and-policies.md#6-policy-engine), [ADR-0005](../adr/0005-policy-engine.md) | DIW-401; wiring is P03, DIW-402, DIW-403 | `packages/policy/src/**` |
| Desktop and the node on this Mac (`apps/desktop`) | [components](components.md#desktop-and-the-node-on-this-mac-appsdesktopsrcnode), [deployment](deployment.md#one-mac-the-node-built) | [03 §2.7a](../03-architecture.md#27a-embedded-control-plane-appsdesktopsrccontrol-plane-diw-107) | DIW-107, DIW-107b, DIW-975 | `apps/desktop/src/node/**` |
| Desktop first run, Home and Run view | [first run](scenarios.md#1-first-run-on-one-mac-built) | [S12](../screens/S12-onboarding.md), [S01](../screens/S01-home.md), [S04](../screens/S04-run.md) | DIW-111, DIW-113 | `apps/desktop/src/renderer/**`, `apps/desktop/e2e/**` |
| Tokens, UI and i18n (`packages/tokens`, `ui`, `i18n`) | — | [12](../12-design-system-and-brand.md), [21](../21-languages-and-text.md) | DIW-103, DIW-104, DIW-512 | each package's tests; for DIW-104, `packages/i18n/src/{glossary,catalogs,contracts,copy,create}.test.ts` |
| Server deployment (`deploy/`) | [deployment](deployment.md#server-with-compose-built) | [`deploy/README.md`](../../deploy/README.md) | DIW-115, DIW-974 | `apps/desktop/src/server-connection/compose.static.test.ts` reads `deploy/**` on every run; `compose.integration.test.ts` starts the real stack in the hosted Compose CI job and can be run locally with `APP_COMPOSE_TEST=1` |

## Planned control-room features

The original phases. Each row is specified and not built unless the [snapshot](../15-roadmap-and-tasks.md#current-implementation-snapshot) says otherwise.

| Feature | Diagram | Specification | Tasks |
|---|---|---|---|
| Workspace overview and setup checklist | [scenario index](scenarios.md#scenario-index) | [17 §5](../17-first-run-and-project-lifecycle.md#5-part-c--setup-checklist-inside-the-workspace), [S14](../screens/S14-workspace-overview.md) | DIW-112 |
| Code hosts and project lifecycle | [creating a project](scenarios.md#7-creating-a-project-planned) | [17 §6](../17-first-run-and-project-lifecycle.md#6-part-d--project-lifecycle), [ADR-0008](../adr/0008-diwan-owns-project-lifecycle.md) | DIW-201–208, DIW-221 |
| Board and work items | [work item lifecycle](lifecycles.md#work-item-planned) | [05](../05-agentic-scrumban.md), [04 §3.1](../04-domain-model.md#31-workitem-column) | DIW-209, DIW-215 |
| Task workflow, dispatcher, planner, review and QA | [supervision components](target-architecture.md#supervision-components-planned), [03 §3.1](../03-architecture.md#31-task-execution) | [03 §2.2](../03-architecture.md#22-workflow-engine-temporal), [ADR-0002](../adr/0002-temporal-for-orchestration.md), [ADR-0003](../adr/0003-deterministic-dispatcher.md) | DIW-210, DIW-404–406 |
| Provider limits and fallback | [limit and handoff](scenarios.md#9-a-provider-limit-and-handoff-planned), [provider account](lifecycles.md#provider-account-planned-transitions) | [06 §6](../06-agents-and-providers.md#6-failover) | DIW-213 |
| Agent questions | [agent question](scenarios.md#6-an-agent-asks-a-question-partial) | [03 §3.3](../03-architecture.md#33-question-from-an-agent) | DIW-216, the first slice of P06 |
| Policy enforcement and approvals | [where authorisation is enforced](security.md#where-authorisation-is-enforced), [approval](scenarios.md#8-approving-a-protected-action-planned), [approval lifecycle](lifecycles.md#approval-planned) | [07](../07-settings-and-policies.md) | DIW-402, DIW-403, DIW-407–409 |
| Assistant | [Assistant and notifications](target-architecture.md#assistant-and-notifications-planned) | [18](../18-diwan-assistant.md), [ADR-0009](../adr/0009-assistant-with-basic-mode.md) | DIW-217–220 |
| Notifications and mobile | [Assistant and notifications](target-architecture.md#assistant-and-notifications-planned) | [08](../08-notifications.md), [S13](../screens/S13-ios-system.md) | DIW-301–309 |
| Run details and context usage | [data flow](../platform/run-details-and-context.md#how-the-data-flows), [task order](../superpowers/plans/2026-11-11-run-details-and-context.md#order) | [run details and context usage](../platform/run-details-and-context.md) | DIW-758–764 |
| Sharing a run (export file; links deferred) | [the two ways to share](../platform/run-sharing.md#the-two-ways-to-share), [task order](../superpowers/plans/2026-11-11-run-sharing.md#order) | [sharing a run](../platform/run-sharing.md) | DIW-765–768 |
| Composer | [what each control reads and sets](../platform/composer.md#what-each-control-reads-and-sets), [task order](../superpowers/plans/2026-11-11-composer.md#order) | [composer](../platform/composer.md), [S16](../screens/S16-assistant.md) | DIW-769–775 |
| Settings | [where each setting is stored and enforced](../platform/settings.md#where-each-setting-is-stored-and-enforced), [task order](../superpowers/plans/2026-11-11-settings.md#order) | [settings](../platform/settings.md), [S09](../screens/S09-settings.md) | DIW-776–801, DIW-814; DIW-407 |
| Activity, insights and Library | [where the data comes from](../platform/activity-and-library.md#where-the-data-comes-from) | [activity, insights and the Library](../platform/activity-and-library.md) | DIW-802–805 |
| Extensions and marketplaces | [from a marketplace to a run](../platform/extensions.md#from-a-marketplace-to-a-run) | [extensions](../platform/extensions.md), [09](../09-skills-and-plugins.md) | DIW-806–813; DIW-501 |
| Security of built projects | [how a finding moves](../platform/project-security.md#how-a-finding-moves), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [security of built projects](../platform/project-security.md) | DIW-816–820 |
| Automations | [how an automation fires](../platform/automations.md#how-an-automation-fires), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [automations](../platform/automations.md) | DIW-821–825 |
| Specifications | [from an idea to verified work](../platform/specifications.md#from-an-idea-to-verified-work), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [specifications](../platform/specifications.md) | DIW-826–830 |
| Operating the delivered product | [incident lifecycle](../platform/operations.md#incident-lifecycle), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [operating the delivered product](../platform/operations.md) | DIW-831–836 |
| Documentation and release notes | [from a change to release notes](../platform/documentation-and-release-notes.md#from-a-change-to-release-notes), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [documentation and release notes](../platform/documentation-and-release-notes.md) | DIW-837–839 |
| Agent performance | [from the record to a suggestion](../platform/agent-performance.md#from-the-record-to-a-suggestion), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [agent performance](../platform/agent-performance.md) | DIW-840–842 |
| Discussion | [what a comment can do](../platform/discussion.md#what-a-comment-can-do), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [discussion](../platform/discussion.md) | DIW-843–847 |
| Design handoff | [from a frame to evidence](../platform/design-handoff.md#from-a-frame-to-evidence), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [design handoff](../platform/design-handoff.md) | DIW-848–850 |
| Estimating and forecasting | [how a forecast is made](../platform/forecasting.md#how-a-forecast-is-made), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [estimating and forecasting](../platform/forecasting.md) | DIW-851–853 |
| Automation interface | [how a script reaches diwan](../platform/automation-interface.md#how-a-script-reaches-diwan), [build order](../superpowers/plans/2026-11-11-lifecycle-gaps.md#order) | [automation interface](../platform/automation-interface.md) | DIW-854–857 |
| Terminal and companion tools | [where a terminal runs](../platform/terminal.md#where-a-terminal-runs), [task order](../superpowers/plans/2026-11-11-terminal.md#order) | [terminal](../platform/terminal.md), [companion tools](../platform/companion-tools.md) | DIW-860–872 |
| Desktop window and backdrop (proposed) | [task order](../superpowers/plans/2026-11-16-desktop-window-and-backdrop.md#order); storage in [settings](../platform/settings.md#where-each-setting-is-stored-and-enforced) | [desktop window](../platform/desktop-window.md), [ADR-0020](../adr/0020-one-desktop-window-on-every-os.md) | DIW-892–899 |
| Shell panels: notifications and the side workspace (proposed) | [task order](../superpowers/plans/2026-11-16-shell-panels.md#order); storage in [shell panels](../platform/shell-panels.md#stored-where); trust boundary of the built-in browser in [ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md#decision) | [shell panels](../platform/shell-panels.md), [ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md) | DIW-900–910 |
| Project navigation (proposed) | [task order](../superpowers/plans/2026-11-16-project-navigation.md#order); storage in [project navigation](../platform/project-navigation.md#stored-where) | [project navigation](../platform/project-navigation.md) | DIW-911–917 |
| Neutral names (proposed) | [task order](../superpowers/plans/2026-11-16-neutral-names.md#order) | [ADR-0022](../adr/0022-product-name-in-one-place.md) | DIW-899, DIW-918–925 |
| Usage and budgets | — | [06 §7](../06-agents-and-providers.md#7-usage--credits), [S08](../screens/S08-usage.md) | DIW-114, DIW-502, DIW-507 |
| Skills registry | — | [09](../09-skills-and-plugins.md) | DIW-501 |
| Languages and custom text | — | [21](../21-languages-and-text.md), [ADR-0012](../adr/0012-owner-languages-and-custom-text.md) | DIW-513–516 |
| Notch | — | [22](../22-diwan-notch.md), [ADR-0013](../adr/0013-notch-host.md) | [Notch track](../15-roadmap-and-tasks.md#diwan-notch-delivery-track) |

A dash means the feature has no diagram beyond its screen specification: its behaviour is a single surface with no cross-component flow to draw yet. Add one with the task that first gives it such a flow.

## Accepted target: headless node, modules and thin shell

Proposed on 21 November 2026 and accepted by the owner on 22 November 2026 with [ADR-0023](../adr/0023-headless-node.md)–[ADR-0031](../adr/0031-release-1-scope.md). Nothing is built; the plan sections give each task's files, interfaces and acceptance cases.

| Tasks | Plan | Specification | Components they own | Scope diagram |
|---|---|---|---|---|
| DIW-948–978 | [Go node migration](../superpowers/plans/2026-11-21-go-node-migration.md) | [node service](../platform/node-service.md) | `proto/`, `node/`, `packages/api-client`, `deploy/`; retired the CLI and workflow scaffolds in favor of `node/internal/cli` and `node/internal/flows`. Remaining removals include `apps/server`, `apps/runner`, `packages/contracts` (except generated clients), `packages/policy`, `packages/adapters` | [clients, node and runners](node-architecture.md#clients-node-and-runners), [three sizes](node-architecture.md#the-same-binary-at-three-sizes) |
| DIW-979–994 | [Modules and System tools](../superpowers/plans/2026-11-21-modules-and-system-tools.md) | [modules](../platform/modules.md), [Processes](../platform/system-processes.md), [Resources](../platform/system-resources.md), [Licences](../platform/system-licences.md) | `node/internal/components`, `modules`, `graph`; bundled modules `modules/processes`, `resources`, `licences`; the frame host in `packages/ui` | [one manifest, four readers](node-architecture.md#one-manifest-four-readers) |
| DIW-995–1008 | [Desktop shell, Notch and web](../superpowers/plans/2026-11-21-desktop-shell-notch-and-web.md) | [desktop shell](../platform/desktop-shell.md) | `apps/desktop/src/main`, `renderer`, `notch`; `apps/web`; the design files | [clients, node and runners](node-architecture.md#clients-node-and-runners) |

## Platform plan tasks

Every task of the [approved platform backlog](../15-roadmap-and-tasks.md#approved-platform-implementation-backlog). The plan section gives its files, interfaces and acceptance cases, which name the tests to write; the diagram shows where it sits. All are planned: none has tests yet.

| Plan | Task | Delivery slice | Components it owns | Scope diagram |
|---|---|---|---|---|
| P01 | [DIW-701](../superpowers/plans/2026-11-10-platform-expansion/01-decisions-and-documentation.md) | Record PostgreSQL/Temporal core and Neo4j knowledge architecture | Decision records; no runtime component | [target containers](target-architecture.md#target-containers), [data ownership](data.md#who-owns-which-data) |
| P02 | [DIW-702](../superpowers/plans/2026-11-10-platform-expansion/01-decisions-and-documentation.md) | Publish domain specifications and reconcile the roadmap | Specifications and roadmap; no runtime component | [this index](README.md), [plan graph](../15-roadmap-and-tasks.md#plan-dependency-graph) |
| P03 | [DIW-703](../superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | Add mandatory constraints and versioned action grants | `packages/policy`, `packages/contracts`, server dispatch, runner pre-execution check | [policy and grants](platform-features.md#policy-grants-and-native-work), [where authorisation is enforced](security.md#where-authorisation-is-enforced) |
| P04 | [DIW-704](../superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | Persist native project work and readiness | Server work-item store and routes, `packages/contracts`, desktop board | [policy and native work](platform-features.md#policy-grants-and-native-work), [work item lifecycle](lifecycles.md#work-item-planned) |
| P05 | [DIW-705](../superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | Expose typed supervisor tools and model selection | Assistant service and typed tools, model selection | [Assistant and notifications](target-architecture.md#assistant-and-notifications-planned), [offline and local models](scenarios.md#10-offline-and-local-models-planned) |
| P06 | [DIW-706](../superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | Complete session interaction, checkpoints and Git review | Server run routes, `RunnerHub`, runner `RunManager`, desktop Run view | [run lifecycle](lifecycles.md#run), [agent question](scenarios.md#6-an-agent-asks-a-question-partial), [runner components](components.md#runner-appsrunner) |
| P07 | [DIW-707](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Define environment, guest and automation contracts | `packages/contracts` environment, guest and automation contracts | [execution environments](platform-features.md#execution-environments) |
| P08 | [DIW-708](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Persist isolated workspaces and recover before cleanup | Runner workspace store, export and recovery journal | [execution environments](platform-features.md#execution-environments), [data ownership](data.md#who-owns-which-data) |
| P09 | [DIW-709](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Manage provider installation and offline toolpacks | Runner provider installer and toolpack importer | [execution environments](platform-features.md#execution-environments) |
| P10 | [DIW-710](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Deliver the supported Tart execution slice | Runner Tart provider | [execution environments](platform-features.md#execution-environments), [several nodes](deployment.md#several-nodes-planned) |
| P11 | [DIW-711](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Deliver Windows QEMU/WHPX execution | Runner QEMU/WHPX provider | [execution environments](platform-features.md#execution-environments) |
| P12 | [DIW-712](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Deliver Linux KVM/libvirt and provider alternatives | Runner KVM/libvirt provider and alternatives | [execution environments](platform-features.md#execution-environments) |
| P13 | [DIW-713](../superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Schedule background resources and safe live viewing | Runner resource scheduler, viewer and input lease | [execution environments](platform-features.md#execution-environments) |
| P14 | [DIW-714](../superpowers/plans/2026-11-10-platform-expansion/04-collaboration.md) | Model node identity, membership and enrollment | Server identity, membership and node enrollment; auth migration | [collaboration and authority](platform-features.md#collaboration-and-project-authority), [where authorisation is enforced](security.md#where-authorisation-is-enforced) |
| P15 | [DIW-715](../superpowers/plans/2026-11-10-platform-expansion/04-collaboration.md) | Implement exclusive assignments and partition recovery | Server assignment store, leases and fencing; runner reconciliation | [collaboration and authority](platform-features.md#collaboration-and-project-authority), [several nodes](deployment.md#several-nodes-planned) |
| P16 | [DIW-716](../superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | Persist QA plans, cases, runs and manual results | Server QA store: plans, cases, executions, manual results | [quality engine](platform-features.md#quality-engine) |
| P17 | [DIW-717](../superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | Discover and execute existing test frameworks | Runner test-framework discovery and execution adapters | [quality engine](platform-features.md#quality-engine) |
| P18 | [DIW-718](../superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | Build grounded QA planning, autonomy presets and gates | QA planning tools, automation presets, gates | [quality engine](platform-features.md#quality-engine), [approval](scenarios.md#8-approving-a-protected-action-planned) |
| P19 | [DIW-719](../superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | Manage official Android toolchains and device leases | Runner Android toolchain and device leases | [execution environments](platform-features.md#execution-environments), [quality engine](platform-features.md#quality-engine) |
| P20 | [DIW-720](../superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | Route iOS builds, devices and supported UI tests | Runner iOS build, device and UI-test routing | [execution environments](platform-features.md#execution-environments), [quality engine](platform-features.md#quality-engine) |
| P21 | [DIW-721](../superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | Authorise revision-bound workspace file access | Server file-access authorisation, runner file channel | [files and Database Studio](platform-features.md#files-documents-and-database-studio) |
| P22 | [DIW-722](../superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | Add code, PDF/media viewers and artifact review | Desktop viewers (code, PDF, media) and artifact review | [files and Database Studio](platform-features.md#files-documents-and-database-studio) |
| P23 | [DIW-723](../superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | Run LibreOffice processing in an isolated worker | Isolated LibreOffice worker | [files and Database Studio](platform-features.md#files-documents-and-database-studio) |
| P24 | [DIW-724](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Import projects with secret-safe staged discovery | Project import and staged discovery | [architecture intelligence](platform-features.md#architecture-intelligence-and-retrieval), [creating a project](scenarios.md#7-creating-a-project-planned) |
| P25 | [DIW-725](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Provide Database Studio connections, browsing and query control | Database Studio connections, browsing, query control | [files and Database Studio](platform-features.md#files-documents-and-database-studio) |
| P26 | [DIW-726](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Store immutable artifacts and reproducible evidence | Artifact store and evidence records | [quality engine](platform-features.md#quality-engine), [data ownership](data.md#who-owns-which-data) |
| P27 | [DIW-727](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Compare declared and live database schemas | Schema snapshot and comparison | [files and Database Studio](platform-features.md#files-documents-and-database-studio) |
| P28 | [DIW-728](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Build a revision-aware source evidence graph | Indexers, projection jobs, [Neo4j and lightweight graph](../diwan/graph.md) | [architecture intelligence](platform-features.md#architecture-intelligence-and-retrieval), [target containers](target-architecture.md#target-containers) |
| P29 | [DIW-729](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Analyse changes and display architecture evidence | Impact analysis and architecture explorer | [architecture intelligence](platform-features.md#architecture-intelligence-and-retrieval) |
| P30 | [DIW-730](../superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | Add permission-aware hybrid retrieval and local embeddings | Hybrid retrieval and local embeddings (proposed store) | [architecture intelligence](platform-features.md#architecture-intelligence-and-retrieval), [offline and local models](scenarios.md#10-offline-and-local-models-planned) |
| P31 | [DIW-731](../superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | Model environments, targets, connections and bindings | Server delivery model: environments, targets, connections, bindings | [delivery and releases](platform-features.md#delivery-and-releases) |
| P32 | [DIW-732](../superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | Connect Kubernetes, Linux hosts and container targets | Delivery adapters: Kubernetes, SSH/systemd, containers | [delivery and releases](platform-features.md#delivery-and-releases) |
| P33 | [DIW-733](../superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | Respect GitOps authority and stage infrastructure expansion | GitOps authority handling, staged infrastructure adapters | [delivery and releases](platform-features.md#delivery-and-releases) |
| P34 | [DIW-734](../superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | Promote immutable releases with gates and recovery | Release promotion, gates and recovery | [delivery and releases](platform-features.md#delivery-and-releases), [quality engine](platform-features.md#quality-engine) |
| P35 | [DIW-735](../superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | Define work/document connector SDK and integration modes | Connector SDK and integration modes | [connectors and sync](platform-features.md#connectors-sync-and-migration) |
| P36 | [DIW-736](../superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | Implement Jira progress and permission-aware Confluence ingestion | Jira and Confluence connectors | [connectors and sync](platform-features.md#connectors-sync-and-migration) |
| P37 | [DIW-737](../superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | Build durable sync and three-way conflicts | Sync coordinator, inbox/outbox, conflicts | [connectors and sync](platform-features.md#connectors-sync-and-migration) |
| P38 | [DIW-738](../superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | Migrate with reconciliation and explicit authority cutover | Migration and authority cutover | [connectors and sync](platform-features.md#connectors-sync-and-migration) |
| P39 | [DIW-739](../superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | Add remaining work systems and offline import/export | Further work-system connectors, offline import/export | [connectors and sync](platform-features.md#connectors-sync-and-migration) |
| P40 | [DIW-740](../superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Define public extension loading and Community independence | Public extension API and loading | [editions and extensions](platform-features.md#editions-and-extensions) |
| P41 | [DIW-741](../superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Specify and implement safe offline Enterprise licensing | Offline licensing (commercial repository) | [editions and extensions](platform-features.md#editions-and-extensions) |
| P42 | [DIW-742](../superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Stage Enterprise governance modules without closing Community | Enterprise governance modules (commercial repository) | [editions and extensions](platform-features.md#editions-and-extensions) |
| P43 | [DIW-743](../superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Verify cross-platform clients and bilingual product flows | Clients on every platform; EN/AR flows | [containers](containers.md), [scenario index](scenarios.md#scenario-index) |
| P44 | [DIW-744](../superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Close observability, backup and upgrade recovery | Observability, backup, upgrade and recovery | [deployment](deployment.md), [data ownership](data.md#who-owns-which-data) |

Plan ids are always two digits (`P01`–`P44`). `P1`–`P11` without a leading zero are the project provisioning steps in [17 §6.3](../17-first-run-and-project-lifecycle.md#63-provisioning-projectprovisionworkflow).
