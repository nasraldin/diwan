# Delivery gates and migration

[Diwan](README.md) · FR-128 · Proposed sequence after DIW-1016

The [engineering quality policy](../engineering/quality.md) applies at every gate, including the Go implementation and the first Rust workspace. A transition retires obsolete internal names and callers in the same change.

Apply the [cross-domain qualification protocol](reviews.md#qualification-protocol) at the gates below.

## Starting point

At [1482ecb](https://github.com/nasraldin/diwan/tree/1482ecbcd8885e1dc1f4690e249eee0cd3824896), the Go node includes API, auth, runner, adapters, runs, local lifecycle and a workflow boundary. Its process supervisor manages services. It does not establish a team AI supervisor. The Electron renderer, TypeScript compatibility packages, schema and beta installation guides remain useful. [Current evidence](../15-roadmap-and-tasks.md#current-implementation-snapshot) and [parity inventory](../engineering/diw-977-parity.md) remain the starting fixtures. Do not infer cross-provider continuity from a local checkpoint.

## Incremental rollout

Each gate needs a separately scoped implementation task with tests, recorded failures, owner review and rollback evidence before promotion. No gate below has shipped through this documentation change.

| Gate | Depends on | Deliver and prove | Rollback |
|---|---|---|---|
| G0 · Baseline | DIW-1016 | Capture auth, event ordering, approvals, run control, CLI, worktree and backup fixtures on all systems. Record beta performance and current gaps. | Preserve pinned beta artifacts and a verified restore. |
| G1 · Core | G0 | Establish the graph contract with a working Neo4j fixture and lightweight relational bindings under [ADR-0034](../adr/0034-knowledge-graph.md). Add Rust domain and transport compatibility tests. Run read-only comparisons against Go. Demonstrate offline SQLite start, replay and cancellation. | Route reads back to Go. Never shadow real effects. |
| G2 · Presentation | G0, stable view contract | GPUI vertical slice with an actual run, keyboard approvals, streaming and two structurally different styles. Verify Majlis as the default, all four built-ins and the full agent draft → install → select → restart → uninstall flow before cutover. | Keep the beta client compatible and restore safe layout. |
| G3 · Team | G1 | PostgreSQL authority, scoped members, enrolled runners, grants, budgets, approvals, audit and service leadership. Verify revocation, isolation and supervisor takeover. | Stop new assignments, drain leases, restore prior ownership explicitly. |
| G4 · Runtime | G3 | Native and CLI adapters, checkpoints, reconciliation, sandbox fallback and transfer across models and OS. Pass the transfer fixtures. | Fence attempts, pin original adapter and restore verified state. |
| G5 · Intelligence | G3 | Deliver [Neo4j from the first graph slice](graph.md) and the lightweight adapter. Verify permission-bound retrieval, revision history, departure, deletion, rebuild, local idle shutdown and remote outage. | Disable retrieval and rebuild from retained authorized records. |
| G6 · Release | G2, G4, G5 | Run the integrated scenario, parity matrix, security review, restore drill, scale and soak tests. Stage opt-in cohorts before changing defaults. | Revert compatible clients and service versions. For incompatible data use a tested reverse migration or restore and reconcile the journal first. |

## Installation evidence across gates

Follow [ADR-0035](../adr/0035-installation-presets.md) and the [acceptance fixtures](lifecycle.md#delivery-checks). G1 resolves versioned presets, hardware and overrides. G2 demonstrates guided setup, accessible previews, Lite with Neo4j and default Majlis. G3 validates team enrollment, organization policy and authority transfer. G4 tests scoped AI proposals. G5 covers on-demand service behavior and projection recovery. G6 requires independent component update and rollback, offline installation, import and export, pressure testing and the [six feature cases](setup.md#six-configuration-features). None of these changes a beta task status.

## Supervision evidence across gates

| Gate | Acceptance and rollback |
|---|---|
| G0–G1 | Capture existing task, policy and run fixtures. Replay a rolling DAG, durable timer and uncertain operation without live writes. Revert to the original writer if results diverge |
| G2 | Exercise equivalent dashboard controls, stale state, emergency stop acknowledgments and decision explanations across styles. Restore the prior view without changing execution |
| G3 | Race reservations and substitute supervisors, revoke device access and verify four notification priorities. Freeze assignments before restoring a single owner |
| G4 | Run the [21-day scenario](supervision.md#a-21-day-acceptance-exercise) under virtual time. Test transfer, retries, independent review and recovery. Fence affected work before switching adapters |
| G5 | Verify learning scope, revoked access and the eight [registry ownership checks](registries.md#supervisor-views). Quarantine failed projections |
| G6 | Require [X1–X8](continuity.md#eight-additional-capabilities) positive and negative fixtures, quality evidence and [qualification reports](supervisor-benchmarks.md). Stop rollout on invariant failure, reconcile effects and restore compatible versions |

## Security evidence across gates

[ADR-0037](../adr/0037-security.md) applies to every gate. Never enable unattended effects before both enforcement boundaries, required isolation, revocation, credential protection, audit and failure drills pass for the advertised configuration.

| Gate | Evidence and fallback |
|---|---|
| G0–G1 | Freeze beta policy fixtures, classify data, resolve profiles and compare shadow verdicts. Keep the verified evaluator and deny unknown operations |
| G2 | Validate trusted controls, local stop, Arabic and English, stale warnings, approval identity and safe-mode recovery under a custom layout. Restore the trusted shell on failure |
| G3 | Test enrollment, owner veto, expiry, temporary grants, quorum and authority loss. Revoke and reconcile before restoring leadership |
| G4 | Prove containment, broker isolation, egress and cleanup on each supported provider. Quarantine unverified runners and keep clean work moving |
| G5 | Trace derived data, poisoned knowledge and restore-time revocation. Disable affected projections until rebuilt and verified |
| G6 | Require [qualification](security-benchmarks.md), SEC01–60 checks, [SEC-X1–10](security-operations.md#ten-security-features) and recorded recovery. Roll back to a verified configuration only after reapplying current restrictions |

## Required experiments

Evaluate embedded durable Rust with SQLite for Personal Lite and Personal Balanced, Rust/PostgreSQL or Temporal for Personal Pro, and Temporal as the leading candidate for Team Server and Distributed. Local AI follows the selected authority. Custom validates compatibility. These are candidate placements. Use one common workflow contract for versioned start, signal, timer, cancellation, checkpoint, replay and query. Keep operational state at the designated authority. Test equivalent observable decisions without sending duplicate commands.

The workflow and desktop experiments below are independent of graph selection. No graph comparison is required.

Compare Temporal with a Rust/PostgreSQL workflow implementation behind the same interface. Use identical DAGs, timers, retry storms, cancellation, human waits, upgrades, crash replay, outage and backup fixtures. Measure correctness first, then resource use, operational complexity, throughput, p95 recovery and personal packaging. Record the winner in an ADR. No production dual dispatch.

Compare GPUI to the existing client with identical data, native text input, RTL, assistive technology, driver coverage and long sessions. Document any failed platform and mitigation. A replacement requires a new decision. Do not retire Go, Electron, TypeScript packages, tests or historical contracts merely because a target was selected.

## End-to-end release witness

Start on macOS, observe from Windows and recover on Linux. Deny a privileged prompt. Keep a sibling task running. Interrupt after a remote write but before its receipt. Restore on a different provider, reconcile the write once and reject stale source output. Approve from an authorized identity, validate tests independently, preserve an eligible lesson and remove the member. Verify private data is absent. Switch styles during the run, then reset a broken style offline. Attach traces with redacted IDs, versioned inputs, timings and final state assertions.

## Resource evidence across gates

[ADR-0038](../adr/0038-resources.md) · [FR-168–183](../architecture/traceability.md) · [Registry checks](resource-registry.md). Record the profile, limits actually enforced and evidence for each gate. Carry unqualified platform combinations forward explicitly.

| Gate | Required demonstration | Failure response |
|---|---|---|
| G0 | Pin fixtures and reproduce [DIW-1017](performance.md#run-history-evidence) with raw timings, working set and visible output. | Preserve traces and mark missing baselines. |
| G1 | Test budget accounting, queue bounds, cancellation, service activation and the six profiles starting in Adaptive. | Reject invalid configurations and release reservations. |
| G2 | Qualify bounded event updates, custom layouts, inspector and profile changes. Compare all four styles at equal load. | Disable the failing layout and preserve pending edits. |
| G3 | Saturate two projects, withdraw a device and expire a reservation. Verify fairness, command access and local veto. | Stop admission, preserve control traffic and drain leases. |
| G4 | Exercise OS limits, hibernation, transfer and recovery under pressure on macOS, Windows and Linux. | Fence old attempts and reconcile effects before retry. |
| G5 | Measure graph and database memory, cold starts, indexing, compaction and disk shortage. | Stop optional work and preserve the authoritative log. |
| G6 | Attach [endurance evidence](performance.md#endurance-and-regression-gates), all 48 view checks and [ten feature](resource-operations.md#ten-features) outcomes. | Block failed claims, isolate regressions and repeat affected workloads. |

## Storage evidence across gates

[ADR-0039](../adr/0039-storage.md) · DIW-1018 · [FR-184–203](../architecture/traceability.md). The catalogue and simulation checks cover documentation. Add implementation checks at each gate. Keep production claims gated on measured evidence.

| Gate | Required demonstration | Failure action |
|---|---|---|
| G0 | Pin SQLite and beta query fixtures, list global ordering consumers, retain raw samples and plans. | Mark unqualified paths and retain source fixtures. |
| G1 | Validate ownership, atomic commits, replay, object references, paging and local WAL bounds. | Abort staged writes and preserve verified snapshots. |
| G2 | Pair DIW-1017 with windowed conversations, forks, storage previews, CLI parity and partial bootstrap. | Cancel excess reads and restore the last safe view without dropping drafts. |
| G3 | Compare PostgreSQL order and contention, multi-tenant isolation, offline conflicts and revocation. | Fence stale writers and resnapshot affected scopes. |
| G4 | Verify streaming recovery, context transfer, package round trip and non-repeating effects. | Quarantine uncertain imports and reconcile effects. |
| G5 | Verify historical retrieval, tiering, deletion coverage and derived-index rebuilding. | Disable unsafe views and retain evidence under policy. |
| G6 | Attach [scale, fault and recovery evidence](storage-benchmarks.md), DS-01–48 and DS-X1–10 results. | Block failed claims, rehearse rollback and repeat affected fixtures. |

## AI evidence across gates

[ADR-0040](../adr/0040-ai-routing.md) · DIW-1019 · [FR-204–223](../architecture/traceability.md). The design and lab are review artifacts. Add deterministic mock tests with each implementation slice. Keep live provider evaluation separate.

| Gate | Demonstrate | On failure |
|---|---|---|
| G0 | Pin beta CLI versions, classify structured and unknown messages and capture cumulative usage and cache counters. | Preserve unsupported evidence and avoid fabricated precision. |
| G1 | Verify typed contracts, versioned pricing, deduplicated deltas, cache read/write split and provider-independent identity. | Quarantine ambiguous receipts and retain liability. |
| G2 | Verify nine modes, Balanced default, Local Only, Fixed refusal, CLI parity and scoped decision explanations. | Disable misleading or unsupported choices. |
| G3 | Deny unapproved account use, revoked grants and privacy-crossing fallbacks. Race shared quota and budget reservations. | Fence invalid writers and reconcile holds. |
| G4 | Exercise checkpoint 28, deterministic work, bounded failover, local fit, idle unload, provider cooldown and gradual recovery. | Pause affected work and preserve confirmed evidence. |
| G5 | Rebuild seven context roles across tokenizers, invalidate stale cache references and compare isolated multilingual fixtures. | Refuse incomplete mandatory context or unqualified revisions. |
| G6 | Attach [benchmark evidence](ai-benchmarks.md), AI-01–48 and AI-X1–10 checks, saturation and endurance results. | Block failed claims and restore a still-supported approved revision or wait. |

## Extension evidence across gates

DIW-1020 · [ADR-0041](../adr/0041-extensions.md) · FR-224–243. Coordinate DIW-501, DIW-806–813 and DIW-815 against these gates.

| Gate | Required artifact |
|---|---|
| G0 | Inventory the beta stdio schema, policy paths, real peer versions and [narrow baseline](extension-benchmarks.md) |
| G1 | Rust broker interfaces, SDK fixtures, verified format matrix and [48 views](extension-registry.md) tied to authoritative records |
| G2 | [Operator journeys](extension-operations.md), CLI parity, offline packs, Arabic and English permission diffs and accessible recovery |
| G3 | Tamper, caller substitution, revoked grant, isolation failure and untrusted prompt denial evidence |
| G4 | Both MCP roles, adapter overlays, deadline and process cleanup, handoff, interrupted upgrade and safe rollback |
| G5 | Independent acceptance and owner promotion with departure and privacy tests |
| G6 | All workload reports, twelve budgets, host qualification, cross-platform churn, fault injection and endurance evidence |

Roll out by capability. On regression fence new work, reconcile writes, drain unaffected pins and restore only trusted compatible versions. Leave an unsafe component disabled with an actionable reason.

## Communication evidence across gates

DIW-1021 · [ADR-0042](../adr/0042-communication.md) · FR-244–263. Coordinate DIW-1017 and DIW-1018 with the same scoped feed and client fixtures.

| Gate | Required evidence |
|---|---|
| G0 | Reproduce the [beta observations](network-benchmarks.md#beta-evidence), including malformed event gaps, delayed checks and growing history |
| G1 | Versioned Rust interfaces, generated contracts, typed refusals, scoped cursors, atomic receipts and [48 network views](network-registry.md) |
| G2 | [Client parity](communication.md#client-feature-parity-target), subscription cleanup, Arabic and English operator journeys, CLI and accessible recovery |
| G3 | Enrollment, expiry under continuous traffic, device revocation, proxy refusal, rate limits, isolation and independent lease checks |
| G4 | [Task 482](network-recovery.md), outbox redelivery, unknown writes, fenced failover, resumed transfers and bounded reconnection |
| G5 | Verify permitted knowledge exchange after membership change. Replay must not restore private data or reissue effects |
| G6 | [Twelve budgets and stress matrix](network-benchmarks.md), transport and broker comparisons, chaos fixtures and 90-day evidence |

Release by bounded cohort. On regression stop admission to the affected route, preserve durable receipts, fence writers and reconcile before restoring the last verified deployment. Refresh grants and snapshots before resuming. Do not maintain duplicate internal protocols for rollback.

## Reliability evidence across gates

DIW-1022 · [ADR-0043](../adr/0043-observability.md) · FR-264–283. Coordinate DIW-1017 history measurements, DIW-1020 plugin isolation and DIW-1021 network evidence.

| Gate | Required evidence |
|---|---|
| G0 | Pin [beta observations](observability.md), event merge samples and matched controls on reference hardware |
| G1 | Typed Rust health contracts, lifecycle ownership and [48 views](reliability-registry.md) bound to canonical records |
| G2 | Arabic and English Marsad and recovery journeys, bounded history, CLI parity and [ten features](reliability-operations.md) |
| G3 | Secret fixtures, revocation, Local Only, audit failure, bundle preview and destination consent |
| G4 | Six profiles, one restart owner, seven modes, retry persistence, unknown effects, isolation and verified recovery |
| G5 | Reviewed reliability knowledge with negative cases, expiry and removal of personal evidence |
| G6 | [Inspector gates](reliability-benchmarks.md), observer overhead, twelve budgets, SLO calibration and 90-day evidence |

Roll out by component and cohort. Stop expansion on budget breach. Disable optional capture or affected playbook on regression. Preserve mandatory audit, quarantine and outstanding reservations. Fence prior recovery owners and verify stability before resumption.

## Distribution evidence across gates

[ADR-0044](../adr/0044-distribution.md) · DIW-1023 · FR-284–303

| Gate | Required witness |
|---|---|
| G0 | Freeze beta artifact inventory, manual update, data retention and measured size by target. |
| G1 | Validate plans, ownership, component manifests, registries and public compatibility ranges. |
| G2 | Exercise accessible bilingual installation, CLI parity, profile selection and keep-data removal. |
| G3 | Reject unauthorized sources, revoked targets, stale bundles and unapproved exports. |
| G4 | Interrupt staging, runner handoff, schema changes and fleet rollout. Reconcile receipts and writes before resuming. |
| G5 | Use reviewed, sanitized installation failures to improve advice without widening grants. |
| G6 | Publish per-target [qualification](distribution-benchmarks.md), disconnected restore drills and endurance evidence before promotion. |

## Recovery evidence across gates

[ADR-0045](../adr/0045-recovery.md) · DIW-1024 · FR-304–323

| Gate | Required evidence |
|---|---|
| G0 | Preserve the Compose baseline, independent digest, server key recovery fixture and sequential snapshot gap. |
| G1 | Validate component ownership, manifest closure, stable cursors, scoped retention and DR-01–48. |
| G2 | Test six profile defaults and overrides, bilingual plans, independent Recovery and CLI parity. |
| G3 | Deny revoked grants, cross-tenant data and production egress. Verify key custody, purge protection and independent approvals. |
| G4 | Rehearse interrupted capture, selective restore, host loss, fencing, external effects and controlled failback. |
| G5 | Keep recovery guidance explainable offline. Share only approved sanitized drill findings. |
| G6 | Publish [benchmark evidence](recovery-benchmarks.md), measured profile coverage, drill freshness and scale limits before enabling guarantees. |

## Identity evidence across gates

[ADR-0046](../adr/0046-identity.md) · DIW-1025 · FR-324–343

| Gate | Witness |
|---|---|
| G0 | Capture beta and Go authentication coverage separately, including four installation roles. |
| G1 | Validate scoped identity, membership, provider and sharing contracts and IAM-01–48. |
| G2 | Exercise bilingual switching, privacy, administration and CLI target selection. |
| G3 | Prove tenant isolation, explicit linking, local veto, least privilege and revocation at effect time. |
| G4 | Reconcile delegation, capacity, cost, transfer and offboarding under partitions. |
| G5 | Validate reviewed knowledge release with provenance and per-recipient access. |
| G6 | Publish [scale and isolation evidence](identity-benchmarks.md) by placement and platform. |

## Workspace evidence across gates

[ADR-0047](../adr/0047-workspace.md) · DIW-1026 · FR-344–363

| Gate | Evidence |
|---|---|
| G0 | Pin the beta shell and measure DIW-1017 separately from the target renderer. |
| G1 | Validate versioned semantic actions, state owners, tokens, layout plans and UI-01–48. |
| G2 | Exercise all four styles, Saha, scenes, adaptive clients and windowed history deltas. |
| G3 | Reject malicious packages and test trusted controls and context isolation. |
| G4 | Interrupt activation during streaming and restore drafts, cursors and terminal references without duplicate work. |
| G5 | Allow only reviewed, sanitized designer feedback and explicit package publication. |
| G6 | Publish [qualification evidence](ui-benchmarks.md) for parity, accessibility, budgets and continuous operation. |

## Session evidence across gates

[DIW-1027](../15-roadmap-and-tasks.md#active-direction) · [ADR-0048](../adr/0048-sessions.md) · FR-364–383

| Gate | Required evidence |
|---|---|
| G0 | Capture beta DIW-1017 merge and paint baselines and document read-only console behavior. |
| G1 | Validate [session identities](sessions.md), [48 views](session-registry.md), immutable branches, ownership and scoped fixtures. |
| G2 | Show [bounded rendering](session-streams.md), PTY screen parity and stable input across styles, platforms and languages. |
| G3 | Exercise [writer fencing](session-terminal.md), hostile output, consent, device veto and revocation before enabling interactive input. |
| G4 | Prove [recovery levels](session-recovery.md), cursor continuity and reconciliation under partition and lost receipts. |
| G5 | Verify [context provenance](session-chat.md), sanitized handoff and independent project knowledge release. |
| G6 | Publish [20 objectives and 17 campaigns](session-benchmarks.md), [six profiles and twelve features](session-operations.md) with CLI parity. |

## Project evidence across gates

[DIW-1028](../15-roadmap-and-tasks.md#active-direction) · [ADR-0049](../adr/0049-projects.md) · FR-384–403

| Gate | Required evidence |
|---|---|
| G0 | Pin beta task, hardened Git and checkout fixtures. Record cold and cached baselines on three systems. |
| G1 | Validate [task ownership, sprint carry-over and DAG](projects.md), [48 views](project-registry.md) and competing claims. |
| G2 | Exercise all board projections, Arabic and English, keyboard, themes, [profiles and CLI parity](project-operations.md). |
| G3 | Verify [worktree isolation](project-worktrees.md), protected refs, cache trust, independent review and device veto before writes. |
| G4 | Prove [integration receipts](project-integration.md), rollback and [multi-repo reconciliation](project-git.md) under interruption. |
| G5 | Validate [impact analysis](project-conflicts.md), permission-scoped learning and reviewed documentation changes. |
| G6 | Publish [reader comparison, campaign and fault evidence](project-benchmarks.md) and PM-X1–12 outcomes. |

## Environment evidence across gates

[DIW-1029](../15-roadmap-and-tasks.md#active-direction) · [ADR-0050](../adr/0050-environments.md) · FR-404–423

| Gate | Required evidence |
|---|---|
| G0 | Capture current provider, standalone install and idle baselines on macOS, Windows and Linux |
| G1 | Validate [contracts](environments.md), [48 views](environment-registry.md), [locks](environment-provisioning.md) and journal replay |
| G2 | Verify Environment Center, all styles, Arabic and English, CLI and [six profiles](environment-operations.md) |
| G3 | Race capacity claims and verify [network, service and secret boundaries](environment-resources.md) plus local veto |
| G4 | Exercise [providers](environment-providers.md) with and without Marsa, [migration and cleanup](environment-continuity.md) under faults |
| G5 | Test proposal provenance, consent, scoped recommendations and cache separation |
| G6 | Publish [benchmark evidence](environment-benchmarks.md), all ENV-X1–12 outcomes and explicit unsupported combinations |

### Twelve delivery phases

1. DIW-707 and DIW-713 define contracts, adapter SDK, security and resource enforcement.
2. DIW-709 validates declarations, inert detection, reviewed lock and provenance.
3. DIW-707–708 prove hardened local boundaries and durable export.
4. DIW-1029 qualifies Docker, Podman and optional Marsa context independently.
5. DIW-709 and DIW-713 qualify caches, clean pools and pressure handling.
6. DIW-708 coordinates remote recovery and writer fencing with distributed assignments.
7. DIW-710–712 exercise Tart, WHPX and KVM slices on qualified hosts.
8. DIW-1029 proves microVM isolation and recovery.
9. DIW-713 adds live viewing, takeover and authenticated previews.
10. DIW-1029 validates Kubernetes placement, cancellation and cleanup.
11. DIW-709 validates offline packs and marketplace template review.
12. DIW-1029 consolidates comparison, fault campaigns and continuous soak evidence.

These phases reuse the platform tasks. On failed qualification disable the affected path, stop new leases, preserve exports and reconcile inventory. Restore only a previously verified provider satisfying current policy.

## Quality evidence across gates

[DIW-1030](../15-roadmap-and-tasks.md#active-direction) · [ADR-0051](../adr/0051-quality.md) · FR-424–443

| Gate | Acceptance evidence |
|---|---|
| G0 | Pin current beta test discovery, workflow events, reports, sample failures and reference resource measurements |
| G1 | DIW-716 validates [criteria, plans and manual observations](quality.md), [48 views](quality-registry.md), event replay and protected retention |
| G2 | Verify [profiles and Quality Center](quality-operations.md) across styles, keyboard, Arabic, English, light and dark. A client cannot submit a verdict |
| G3 | DIW-406 and DIW-718 validate [independent reviewers, grants, receipts and conflicts](quality-review.md) under revocation |
| G4 | DIW-717 qualifies [adapters and platforms](quality-platforms.md). DIW-718 proves [failure handling](quality-integrity.md), bounded recovery and exact integration under queue drift |
| G5 | Verify [selection against full suites](quality-regression.md), scoped graph access and ambiguous oracle escalation |
| G6 | DIW-1030 exercises QA-X1–12, the overnight transfer, missing approval and queued CI controls. Publish [benchmarks and fault outcomes](quality-benchmarks.md) |

On a missed required case disable affected selection and reuse, expand independent execution and invalidate affected approvals. On receipt compromise suspend publication and reconcile the protected target before resuming.

## Delivery Engine evidence across gates

[DIW-1031](../15-roadmap-and-tasks.md#active-direction) · [ADR-0052](../adr/0052-delivery.md) · FR-444–463

| Gate | Evidence |
|---|---|
| G0 | Pin current providers, workflows, release fixtures and standalone resource baselines |
| G1 | DIW-731 validates [delivery bindings](devops.md), [48 views](devops-registry.md), plan determinism and journal recovery |
| G2 | Verify [Deployment Center and CLI](devops-operations.md), Arabic and English, all styles and visual round trips |
| G3 | DIW-732 verifies private nodes, device veto, scoped secrets, concurrent reservations and [revocation](devops-authority.md) |
| G4 | DIW-733 proves [GitOps ownership and drift](devops-infrastructure.md). DIW-734 verifies [immutable promotion](devops-pipelines.md), partial outcomes and [bounded recovery](devops-recovery.md) |
| G5 | Exercise AI suggestions without grants, cost estimation uncertainty and sanitized incident learning |
| G6 | DIW-1031 publishes CD-X1–12 outcomes and [benchmarks, fault cases and continuous soak](devops-benchmarks.md) |

### Implementation sequence

1. Define contracts and registry ownership.
2. Resolve environments, targets and connections.
3. Enforce authority, approvals and secret handling.
4. Deliver native pipeline scheduling.
5. Qualify GitHub Actions and GitLab CI.
6. Seal artifacts and release history.
7. Verify SSH, systemd, Docker, Podman and optional Marsa.
8. Qualify Kubernetes, Helm and OpenShift.
9. Exercise GitOps with Argo CD and Flux.
10. Verify health analysis and progressive delivery.
11. Expand rollback coverage and database recovery drills.
12. Add infrastructure plans, drift and cost controls.
13. Qualify desktop and mobile release channels.
14. Run performance, fault and 90-day endurance campaigns.

Each adapter requires an independently verified safety and recovery boundary before any live production use. On failed qualification disable new dispatch, preserve evidence, reconcile effects and retain customer recovery paths.

## Infrastructure evidence across gates

[ADR-0053](../adr/0053-infrastructure.md) · [FR-464–483](infrastructure.md) · DIW-731–734, DIW-1031 and proposed DIW-1032. Implementation remains open.

| Gate | Ordered phases | Exit evidence |
|---|---|---|
| G0 | 1 Contracts | Define ownership and non-goals |
| G1 | 2 Resource identity, 3 provider SDK | Prove scoped identity, cursor and revocation contracts |
| G2 | 4 Lightweight Node, 5 OS adapters, 6 containers | Measure idle cost and demonstrate monitoring without execution |
| G3 | 7 Kubernetes, 8 cloud | Prove partial access, reconnect and field ownership |
| G4 | 9 Graph, 10 health, 11 forecasting and SLOs | Verify impact bounds, freshness and calibrated forecasts |
| G5 | 12 Runbooks, 13 FinOps and maintenance, 14 digital twin | Rehearse denial, rollback, budget exhaustion and isolated replay |
| G6 | 15 Qualification | Publish [benchmark evidence](infrastructure-benchmarks.md) for each supported target |

## Interaction evidence across gates

[ADR-0054](../adr/0054-interaction.md) · [FR-484–503](interaction.md) · DIW-1016 records the architecture. Proposed DIW-1033 retains implementation and qualification.

| Gate | Ordered phases | Evidence |
|---|---|---|
| G0 | 1 Contracts and identity | Define portable session, resource and effect identities |
| G1 | 2 Security and isolation, 3 interaction journal | Prove denial, data boundaries, fencing and lost-reply recovery |
| G2 | 4 Browser automation, 5 desktop adapters | Verify context separation, platform consent and cleanup |
| G3 | 6 Semantic screen, 7 visual intelligence | Measure stale reference rejection, redaction and local processing |
| G4 | 8 Verification, 9 session continuity, 10 human takeover | Validate IV0–IV5, reconciliation and one input owner |
| G5 | 11 Workflow learning, 12 visual QA, 13 Interaction Center | Require reviewed Skills, protected baselines and CLI parity |
| G6 | 14 Distributed scaling, 15 qualification | Publish [performance, failure and security evidence](interaction-benchmarks.md) per supported target |

## Workflow evidence across gates

[ADR-0055](../adr/0055-workflows.md) · [FR-504–523](workflows.md) · DIW-1016 records the design. Proposed DIW-1034 tracks implementation. Preserve the open [engine experiment](#required-experiments).

| Gate | Ordered phases | Evidence |
|---|---|---|
| G0 | 1 Contracts and identity | Single authority and stable business identities |
| G1 | 2 Typed IR, 3 expressions and validation | Round-trip definitions and reject unbounded control |
| G2 | 4 Durable state and effects, 5 scheduler and timers | Reconcile interrupted writes and missed occurrences |
| G3 | 6 Event routing, 7 triggers, 8 execution patterns | Prove inbox, outbox, correlation and join behavior |
| G4 | 9 Recovery and compensation, 10 Rust versus Temporal | Qualify correctness before comparison and record selection separately |
| G5 | 11 Visual builder, 12 natural language, 13 approvals and migrations | Protect active runs, authority and accessible authoring |
| G6 | 14 Debugging, simulation and optimization, 15 distributed scaling and endurance | Publish [measured evidence](workflow-benchmarks.md) and independent gate results |

No production effects before isolation, authorization, recovery and deduplication gates pass.
