# Final cross-domain audits

[Review index](reviews.md) · [ADR-0061](../adr/0061-review-integration.md) · FR-574–583 · [DIW-1040](../15-roadmap-and-tasks.md#active-direction) · Accepted design, qualification pending

The beta uses Go and Electron. The repository contains overlapping registry names, earlier single-owner decisions, migration experiments and a much larger target platform. Confusing any of these with shipped behavior would make cutover unsafe.

Use one authority per scoped write, versioned projections, the existing G0–G6 dependency graph and independent evidence before promotion. Adopt the [ownership matrix](review-ownership.md) and retain beta behavior as comparison fixtures. The design audit is complete. Release qualification remains pending.

A simultaneous rewrite would remove legacy names quickly but make regressions hard to isolate. Compare read-only results, switch one authority at a time, remove replaced pre-release paths at cutover and keep a tested reversal outside the active write path.

![The reply was lost](visuals/review-integration.svg)

[Try this example offline](visuals/README.md#try-the-cross-domain-examples) · Even after restore, a late response from lease 7 cannot authorize another send.

## Findings and dispositions

| Finding | Disposition | Remaining evidence |
|---|---|---|
| Relational-first text in ADR-0033 conflicts with the graph amendment | ADR-0034 controls. Start with primary Neo4j plus lightweight support. No selection benchmark. | Adapter correctness, rebuild and lazy startup |
| Owner-only network rules conflict with memberships | ADR-0060 retains authentication protections and allows the target topology. | DIW-875, including revocation on an open stream |
| Earlier Notch runtime and Android roadmap appear to conflict with the UI target | Keep independent lifetime, remove mandatory Electron under ADR-0033. Compose defines a future renderer without scheduling Android. | DIW-1038 |
| Core release versus later project modules | Preserve [ADR-0031 scope](../adr/0031-release-1-scope.md). A reviewed module can remain unscheduled. | Test the core with optional tools removed |
| Five retry descriptors can multiply attempts | One mission budget with bounded sublimits. Never recursively reset retries. | Simulate nested failures and count external effects |
| Tracker and platform plan both use P numbers | Use review P IDs only inside this review series. Join other records by FR, R and DIW identifiers. | Verify all review links |
| Missing Rust workspace at baseline | The new crate map is a proposal for implementation. No Cargo manifest is required in a documentation change. | G1 build and dependency checks |
| Artifact distribution and managed graph packaging | Object manager owns tenant-scoped immutable manifests. Use local managed objects or configured object storage. Package binaries separately from data. Permit only verified, approved payloads. | DIW-876 retains version, offline bundle and redistribution checks. Without clearance use an operator-supplied component, remote endpoint or explicit lightweight plan. |

## Proposed dependency direction

Arrows mean imports. The composition root binds implementations to ports. A provider callback re-enters through a command and cannot mutate domain state directly.

```mermaid
flowchart TD
 H[Host composition] --> A[Application use cases]
 H --> T[Storage and runtime adapters]
 H --> U[Client adapter]
 T --> P[Ports]
 A --> P
 P --> D[Domain types]
 U --> W[Generated wire types]
 A --> D
```

| Boundary | Permitted dependencies | Reject in review |
|---|---|---|
| Domain | Value types, deterministic transitions | Filesystem, network, renderer, provider SDK |
| Application | Domain, clock, journal and effect ports | Provider globals and SQL in policy |
| Adapters | Ports, scoped implementation dependencies | Cross-adapter writes bypassing command admission |
| Clients | Generated schema, projections, local view state | Direct database access or local permission overrides |
| Host | Composition, lifecycle, readiness and limits | Duplicated domain decisions |

## Integrated failure witness

```mermaid
sequenceDiagram
 participant S as Supervisor
 participant R as Runner A
 participant X as External service
 participant B as Runner B
 S->>R: Lease 7 and effect E
 R->>X: Submit E
 X--xR: Commit followed by lost reply
 S->>S: Fence 7 and retain exposure
 S->>B: Lease 8 for reconciliation
 B->>X: Query E
 alt Confirmed
 X-->>B: Existing receipt
 B->>S: Record receipt and settle once
 else Unknown
 B->>S: Hold effect and escalate
 end
 R-->>S: Late result cannot advance epoch
```

Repeat after restoring an older snapshot. Reapply revocations and tombstones, rebuild the effect ledger from surviving receipts and reconcile before allowing dispatch. If the provider cannot prove absence, leave that effect unresolved. Other independent tasks continue. This contract does not promise exactly-once execution on arbitrary third-party systems.

## Release risk register

| Boundary | Required negative case | Owner and response |
|---|---|---|
| Untrusted document to planner | Embedded instructions request credential access | Policy refuses. Tool broker records denial without prompt content. |
| User device to supervisor | Veto follows admission, before execution | Runner refuses. Scheduler fences and replans inside remaining grants. |
| Tenant to shared index | Revocation while a result is cached | Retrieval drops result and invalidates derived cache. |
| Plugin to host | New digest requests broader scope | Extension host keeps it inactive pending explicit review. |
| Approval to release | Artifact changes after approval | Delivery rejects digest and requests fresh review. |
| Restored writer to active cluster | Backup contains a previously valid epoch | Recovery isolates restored writer until the current authority reconciles it. |

## Gate ownership

| Gate | Prerequisite | Accountable domain and deliverable | Stop or reverse |
|---|---|---|---|
| G0 | DIW-1016 | Maintainer and performance owner capture beta fixtures including DIW-1017 | Retain signed baseline and restore set |
| G1 | G0 | Core and storage owners prove Rust reader parity, graph adapters, offline replay | Return reads to Go |
| G2 | G0 and stable projections | Client owners compare GPUI and web, styles, accessibility and streaming | Reset layout and revert compatible reader |
| G3 | G1 | Identity and supervisor owners prove memberships, ledger and leadership | Drain assignments and fence writers |
| G4 | G3 | Runtime owner verifies model transfer, effects and isolation | Pin last valid adapter and recover verified checkpoint |
| G5 | G3 | Knowledge owner verifies scoped retrieval, deletion and rebuild | Stop retrieval and rebuild projection |
| G6 | G2, G4 and G5 | Independent release reviewer combines evidence across DIW-1017–1040 for in-scope features | Hold rollout or reverse cohort after data compatibility check |

G2 and G1 can proceed concurrently after their own prerequisites. G4 and G5 can proceed concurrently after G3. Shared fixtures use simulated services until their prerequisites qualify. No gate depends on its own downstream results.

## Verification matrix

Each review below defines an independently testable slice. Gate numbers identify the first fixture, including simulated dependencies. Live qualification waits for the owning services and [integrated checks](reviews.md#qualification-protocol). All examples are synthetic.

## P51

**Architecture consistency and dependency audit** · R109 · FR-574 · G0 · [Architecture decision records](../adr/README.md) · [Requirements traceability](../architecture/traceability.md)

_Are any decisions contradictory or dependencies circular?_

**Architecture maintainers.** Use the findings table to apply explicit successor decisions without editing accepted history. Separate compile dependencies, gate dependencies and runtime messages. Only the first two must be acyclic. Bound message feedback by correlation and retry budget.

**Registry links.** [PM-19 dependency](project-registry.md) · [WF-47 workflow dependency](workflow-registry.md).

**Fixture fields.** dependency kind, source decision, successor, disposition.

**Failure and recovery.** A conflicting authority blocks only the affected capability. Record the controlling ADR and scope before resuming. Reject a graph projection as a replacement for the transactional source.

**Acceptance.** Publish a dependency map with dispositions for conflicts. Topologically order imports and delivery gates separately and check that disabling optional modules leaves the core reachable.

**Additional test.** Inject a reverse build edge and a bounded runtime callback. Reject only the dependency cycle.

## P52

**Registry consolidation and ownership audit** · R110 · FR-575 · G0 · [Registry-based architecture](registries.md)

_Does each shared object have one authority?_

**Registry maintainers.** The catalogue audit expands 192 compact and 864 individual views. The 69 repeated labels are documented individually in the [ownership matrix](review-ownership.md). Names do not confer shared access. Distinguish requested, resolved and observed state.

**Registry links.** [SEC18 authorization decision](registries.md) · [IAM-23 authorization decision](identity-registry.md).

**Fixture fields.** descriptor ID, writer, authorized projection, object revision.

**Failure and recovery.** Reject a second writer for a scoped record. If projections disagree rebuild from the authoritative revision. Keep distinct roles separate even where human-readable names coincide.

**Acceptance.** Map every view to its owner and resolve duplicate writers. Check all 1,056 identifiers, compare normalized labels and test stale writes on the checkpoint, execution lease, approval, retry and hold paths.

**Additional test.** Try writing an authorization decision through an identity projection. Reject the write even with a matching label.

## P53

**Technology stack and dependency finalization** · R111 · FR-576 · G0 · [Core architecture and technology stack](system.md) · [Benchmark governance](delivery.md)

_Which choices still depend on trials or redistribution terms?_

**Platform maintainers.** Retain Rust, GPUI, React and TypeScript, Connect and Protobuf, SQLite, PostgreSQL and primary Neo4j. Use an isolated adapter for each vendor. Record supported targets, pinned dependencies, license review, update owner and removal path before adoption.

**Registry links.** [DIST-15 component dependency](distribution-registry.md) · [AI-46 model benchmark](ai-registry.md).

**Fixture fields.** component, pinned version, tested platforms, removal plan.

**Failure and recovery.** Temporal versus Rust/PostgreSQL and embedded Rust/SQLite remain gated by the [workflow comparison](workflow-benchmarks.md). Hold additional dependencies without measured need. Maintain a working qualified path if a candidate fails.

**Acceptance.** Record measured tradeoffs, licenses and rollback decisions. Verify builds on each supported architecture and inspect the dependency inventory. Do not promote workflow candidates from a synthetic design score.

**Additional test.** Drop an optional provider. Verify core startup and explain which actions are now unavailable.

## P54

**Monorepo, Rust workspace and package boundaries** · R112 · FR-577 · G0 · [Core architecture and technology stack](system.md) · [Engineering excellence](../engineering/engineering-standards.md)

_What may each crate or package import?_

**Workspace owners.** Keep the existing pnpm workspace for web and generated clients. Introduce a root Cargo workspace at G1 with domain, application, ports, adapters and host boundaries. Start with a minimal read slice parallel to node/internal. Generate wire bindings from proto once.

**Registry links.** [DIST-03 platform target](distribution-registry.md) · [EXT-27 extension dependency](extension-registry.md).

**Fixture fields.** package, import direction, enabled features, build target.

**Failure and recovery.** Reject reverse imports and feature combinations that pull UI or vendor SDKs into the domain. Revert a failing comparison by switching reads back to the existing implementation. Do not maintain parallel writers.

**Acceptance.** Build a vertical slice and reject forbidden dependency edges. Use Cargo metadata and package import checks. Build the headless graph without desktop dependencies and demonstrate that an intentionally forbidden edge fails.

**Additional test.** Enable a renderer behind a headless feature flag and verify the forbidden import check detects it.

## P55

**Unified domain model and data contracts** · R113 · FR-578 · G1 · [Agent runtime, identity and capabilities](runtime.md) · [API, RPC and real-time events](network-streams.md)

_Do identifiers, states and errors mean the same across transports?_

**Domain maintainers.** Separate tenant, principal, agent, task, run, attempt and effect IDs. Commands carry request ID, expected revision and current scope. Events carry durable sequence, schema revision, causation and correlation. Prefer explicit denied, conflict, unavailable and unknown-effect outcomes.

**Registry links.** [DS-31 event schema](storage-registry.md) · [NET-14 message schema](network-registry.md).

**Fixture fields.** schema version, request identity, correlation, causation, sequence.

**Failure and recovery.** Never treat a transport timeout as rejection. Allow a retry only after reconciliation. Preserve old event meanings on replay and reject unknown mandatory semantics before admission.

**Acceptance.** Round-trip fixtures across storage, API, CLI and UI. Include reordered delivery, duplicate keys with different payloads, Unicode identifiers, expired grants and a missing required field. Compare resulting state and error class.

**Additional test.** Replay an identical key carrying a different payload. Surface a conflict without committing a second intent.

## P56

**Global performance and resource budget audit** · R114 · FR-579 · G6 · [Resource management and performance](resources.md) · [Benchmark governance](delivery.md)

_Do component budgets fit together at peak and idle?_

**Performance owner.** Apply [global targets](performance.md) together. Cold desktop under 500 ms, warm under 150 ms, UI and service idle under 50 and 30 MiB respectively, idle CPU under 0.1% of one core and frame p95 under 8 ms. Measure optional processes and whole-host totals separately.

**Registry links.** [UI-24 widget resource budget](ui-registry.md) · [OBS-10 performance regression](reliability-registry.md).

**Fixture fields.** host budget, per-process counters, interval, cold or warm state.

**Failure and recovery.** Under pressure stop prefetch, reclaim idle workers, throttle background work then refuse new reservations. Preserve supervisor control, cancellation and durable writes. Do not average away a failing platform.

**Acceptance.** Measure combined workloads, resource slopes and post-load recovery. Compare empty, million-event, 50 live stream and combined local inference fixtures on all three systems. Record cold, peak and recovered values, then run real 90-day endurance. These are targets only.

**Additional test.** Compare active loading with a quiet hour after release. Inspect retained resource slope and dropped frames.

## P57

**Threat modeling and security architecture audit** · R115 · FR-580 · G6 · [Security, permissions, trust and isolation](security.md) · [Multi-user and organizations](identity.md)

_Which trust boundaries remain unverified end to end?_

**Security owner.** Apply the threat table to both first-party and agent-generated paths. Require a current grant at each disclosure and effect, separate approval from execution and preserve device veto and emergency stop. Model residual risk from offline revocation delay and uncertain external commits.

**Registry links.** [SEC18 authorization decision](registries.md) · [SEC60 compliance check](registries.md).

**Fixture fields.** boundary, attacker-controlled input, denied action, evidence.

**Failure and recovery.** Fail closed on stale authority, isolate the affected scope and preserve evidence. Escalate unbounded exposure to the release owner. Treat missing negative evidence as a blocker for the affected feature.

**Acceptance.** Map threats to controls, negative tests and residual risk owners. Repeat every negative case with stale state after restore. Verify denied effects, no private data in traces and independent sign-off.

**Additional test.** Replay every negative case through an alternate adapter. Compare vetoes with the direct command path.

## P58

**End-to-end integration and failure scenarios** · R116 · FR-581 · G6 · [Multi-device session recovery](session-recovery.md) · [Event-driven architecture](workflow-events.md)

_Which failures cross domain boundaries?_

**Integration owner.** Use the witness above with two devices, two memberships, a replacement model and one provider receipt. Interrupt before dispatch, after external commit and after local settlement. Include a denied fallback and an unrelated task.

**Registry links.** [DR-45 task reconciliation](recovery-registry.md) · [WF-35 recovery plan](workflow-registry.md).

**Fixture fields.** effect key, receipt status, owner epoch, obligation.

**Failure and recovery.** Keep the affected action held until reconciled. Compare ledger, external service, event stream, artifact digest and user-facing result. Quarantine contradictory receipts and reject late lease writes.

**Acceptance.** Replay a disconnect, takeover, restore and ambiguous external effect together. Assert at most one externally committed effect in the controlled fixture, one settlement for a confirmed action, zero new sends on ambiguity and continued unrelated progress.

**Additional test.** Recover from snapshots taken on either side of dispatch. Confirm the same outstanding obligations after reconciliation.

## P59

**Implementation roadmap and development sequencing** · R117 · FR-582 · G6 · [Requirements traceability](../architecture/traceability.md) · [Benchmark governance](delivery.md)

_Which tasks unblock each gate and who owns rollback?_

**Delivery coordinator.** Use the gate table to sequence DIW-1017–1034 domain evidence with DIW-1035–1040 cross-domain checks. Split each proposed umbrella into independently owned, reversible tasks before scheduling. Share one fixture per revision across applicable gates.

**Registry links.** [PM-19 dependency](project-registry.md) · [QA-43 quality gate](quality-registry.md).

**Fixture fields.** gate, prerequisites, accountable owner, evidence link.

**Failure and recovery.** A blocked prerequisite suspends only dependent tasks. Revalidate downstream evidence after incompatible schema, security or performance changes. Keep implementation task status separate from architecture review.

**Acceptance.** Verify dependencies, acceptance criteria and owners on the critical path. For every gate record a named implementer and independent reviewer at scheduling, tests, exclusions, restore authority and a linked decision to proceed or hold.

**Additional test.** Withdraw G3 qualification. Block G4, G5 and G6 without discarding independent G2 evidence.

## P60

**MVP scope, release strategy and production readiness** · R118 · FR-583 · G6 · [Code review and independent verification](quality-review.md) · [Deployment and release management](devops.md)

_Which capabilities are required for the first supported release?_

**Release owner.** Preserve the release-one core, generated interfaces, policy, team supervision, project basics, workflow engine, graph, module host, system tools, desktop, optional Notch and responsive web. Defer the five project tools, API Studio, native mobile, voice and calendar integrations from the first release commitment.

**Registry links.** [DIST-23 release eligibility](distribution-registry.md) · [DR-47 recovery readiness](recovery-registry.md).

**Fixture fields.** release digest, supported scope, stop conditions, restore evidence.

**Failure and recovery.** Hold production promotion until independently verified G6 scope, platform budgets, restore rehearsal, migration, security and support coverage pass. Start with opt-in cohorts. Stop new writes before incompatible reversal and reconcile pending effects.

**Acceptance.** Record explicit exclusions, release evidence and a rollback rehearsal. Test the supported subset with optional modules absent, show a clear unsupported state and record a release decision. Current disposition is design accepted, production readiness unproven.

**Additional test.** Withdraw restore evidence after a canary. Block further promotion and rehearse cohort reversal.
