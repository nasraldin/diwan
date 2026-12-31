# Diagnosis and bounded self-healing

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Project delivery](devops-recovery.md) · Verify customer recovery and protect newer writes.

[Quality target](quality-integrity.md) · Retain failed attempts and independently review test repair.

[Project target](project-integration.md) · Preserve revisions and require fresh combined evidence before integration.

[Session target](session-recovery.md) · Distinguish live reattachment from verified reconstruction. Hold unresolved effects.

[Recovery target](../diwan/recovery-continuity.md) · Fence obsolete writers and reconcile uncertain effects before replay.

[Distribution target](../diwan/distribution-updates.md) · Recheck trust and reconcile active work before version changes.

[ADR-0043](../adr/0043-observability.md) · [Evidence](telemetry.md) · [Incidents](reliability-operations.md) · [Authority and reconciliation](network-recovery.md)

## Stalled work

Model each wait with reason, owner, dependency, resource reservation, phase deadline, last verified progress and expiry. Distinguish API, CI, human approval, agent dependency, provider cooldown and unresponsive process. Low CPU or silence alone proves no deadlock.

```mermaid
flowchart TD
 A["Backend waits for tests"] --> B["QA waits for deployment"]
 B --> C["DevOps waits for API"]
 C --> A
 A --> D["Inspect dependency cycle"]
 D --> E{"Can an external event resolve it"}
 E -->|Yes| F["Wait within deadline"]
 E -->|No| G["Protect state and release safe reservation"]
 G --> H["Replan and verify progress"]
```

Validate cycle edges against current generations and distinguish alternative dependencies from hard waits. Release only revocable reservations or cancel a safe attempt. Reorder within actual dependencies or delegate. For an internal process deadlock isolate the affected host, reconcile external effects, fence stale writers and resume from a verified checkpoint. A required approval remains blocked until authorized.

## Root cause analysis

![One incident across three projects](visuals/obs-cause.svg)

Apply deterministic Rust checks, then matched statistical comparisons, then correlation with authorized dependency and change evidence. Neo4j runs on demand under the installation preset. Use local dependency metadata when graph access fails. Optional AI may rank hypotheses only with permitted inputs, entitlement and budget. Distinguish symptom, hypothesis, supporting and contrary evidence, uncertainty and verified cause. Time coincidence alone cannot confirm a root cause. Correlate Posta, Marsa and Diwan delays with a shared connector only after verifying dependency and credential status. Notify each audience within its visibility. Do not disclose other project names or hidden counts.

## Versioned recovery playbooks

A playbook pins owner, revision, digest, target versions, allowed effects, prerequisites, policy scope, checkpoint needs, deadline, cooldown, attempt and cost ceilings, rollback, success probe and stability window. Use one recovery owner and idempotency key per incident and target generation. Persist attempts before action. Honor operator stop and revocation. Independent scopes keep running.

```mermaid
flowchart TD
 A["Capture evidence and scope"] --> B{"Authorized plan and budget"}
 B -->|No| C["Explain or request approval"]
 B -->|Yes| D["Protect state and reserve"]
 D --> E["Apply bounded action"]
 E --> F{"Outcome known"}
 F -->|No| G["Hold and reconcile"]
 F -->|Yes| H{"Independent check passes"}
 H -->|Yes| I["Observe stability and record outcome"]
 H -->|No| J{"Retry allowance remains"}
 J -->|Yes| K["Cooldown and reassess"]
 K --> B
 J -->|No| L["Safe rollback or quarantine"]
 L --> M["Escalate affected branch"]
```

Use a finite overall deadline even across re-election or restart. A recovered process must pass readiness and demonstrate relevant progress. Reopen on relapse. Quarantine is containment, never evidence of repair. A security revocation immediately enforces existing isolation policy regardless of ordinary repair consent. Restoring trust requires separate review.

| Symptom | Authorized action and verification |
|---|---|
| Cache over budget | Evict disposable entries and check headroom |
| Orphan subscription | Prove ownership ended, unsubscribe and verify counters |
| Slow plugin | Reduce concurrency, drain or isolate and compare latency |
| MCP timeout | Reconnect or restart within cap and check capability |
| Stalled agent | Restore or delegate with fresh fencing and check progress |
| Thread saturation | Throttle admission and verify queue recovery |
| Exhausted database pool | Bound waits and inspect abandoned checkouts. Preserve live transactions |
| Disk pressure | Remove only eligible Diwan temporary data, verify space and safe writes |
| Network failure | Reconnect, refresh grants, resume durable cursor |
| Provider quota | Wait or reroute within approved limits and verify entitlement |
| UI freeze | Preserve selection and drafts, restore affected view independently |
| Plugin regression | Restore a trusted schema-compatible release and test representative work |
| Crash loop | Stop restarts, isolate offender and offer a recovery mode |
| Telemetry overload | Reduce optional collection, report lost coverage and verify observer cost |
| Damaged derived search index | Rebuild from verified source in staging and validate before switch |
| Neo4j unavailable | Isolate dependent functions, verify projection source and rebuild only if needed |
| Permission required | Request exact right or choose an already authorized equivalent |

Never delete original user data, grant new rights, increase spending limits, weaken security, repeat uncertain effects, install unapproved versions, transmit private diagnostics or patch production automatically. A code defect may produce a local draft report or isolated patch. Require tests, independent review, release gates and authorization before publishing or deploying.

## Seven modes

| Mode | Entry and boundary |
|---|---|
| Normal | Validated startup with usual grants |
| Safe UI | Repeated style failure opens built-in Majlis without loading the suspect style |
| Safe Extension | Disable suspect external contributions and show impacted dependents |
| Minimal Core | Start essential authority and recovery capabilities only |
| Read-only Recovery | Permit authorized inspection and export, block mutations |
| Maintenance | Explicit controlled service and data maintenance with backup and rollback |
| Offline Recovery | Local evidence and restore without a network dependency |

![Safe UI recovery](visuals/obs-safe.svg)

Example after three startup failures of My Custom Studio 1.4.2. Keep the project, settings and independent services intact. Offer Majlis, a trusted previous version, diagnostics or isolated repair. Verify actual state before assuring the user. Exit safe mode only after revalidation and a stable launch. Do not restart healthy agents merely to reset the renderer.

## Reliability memory

```mermaid
flowchart TD
 A["Sanitized incident evidence"] --> B{"Reviewed solution matches"}
 B -->|Yes| C["Check versions, OS, grants and cost"]
 B -->|No| D["Test candidate in isolation"]
 D --> E["Independent review and owner promotion"]
 E --> C
 C --> F["Apply approved playbook"]
 F --> G["Verify and count outcome"]
 G --> H["Refresh or retire knowledge"]
```

A Node runtime mismatch fixed for Ahmed can inform Sara's MCP diagnosis only after review and removal of private material. Match environment, evidence and applicability. Store version, expiry, provenance, successful and failed attempts, sample size and rollback evidence. Revalidate after dependency changes. Project knowledge survives departure under retention rules. Never carry credentials, personal logs or approvals across users.
