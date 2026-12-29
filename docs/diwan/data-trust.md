# From untrusted input to a permitted effect

[Session target](session-terminal.md) · Require independent terminal grants. A shared agent grants no shell access.

[Workspace target](ui-packages.md) · Install declarative data only. Review new behavior independently.

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Recovery target](../diwan/recovery-trust.md) · Enforce current deletion and revocation records before restored reads.

[Reliability target](../diwan/telemetry.md) · Keep bounded diagnostics private, reuse existing evidence and preserve independent mandatory audit.

[Provider-aware context and cache isolation](ai-context.md) · ADR-0040

[ADR-0037](../adr/0037-security.md) · DIW-1016 · FR-157–162 · Planned boundaries

## Prompt injection and tool calls

![Untrusted data informs a proposal. The policy engine independently reads the authorized mission.](visuals/context.svg)

Assume the planner, the worker and a secondary classifier can all be misled. Test repository instructions, issues, PRs, web pages, email, PDF and Office files, OCR, terminal output, errors, documentation, tool descriptions and responses, messages from agents, retrieved memory, skills and plugins. None can grant permissions or reinterpret the approved mission. Treat a newly discovered instruction file as content until explicitly reviewed under the installation's trust policy.

1. Classify input by owner, source, sensitivity, permitted uses and trust.
2. Retain provenance, immutable revision, retrieval time and origin across summaries.
3. Build separate bounded instruction and data fields. Only authenticated control paths supply active rules.
4. Detect suspicious material with rules, text analysis and optional approved local classification. A clean score has no authority.
5. Parse typed operations using strict schemas, fixed action IDs and exact resource references. Prefer a narrow tool over general shell access. Enforce confinement even for approved shell commands and their descendants.
6. Validate actual intent, audience, parameters, original mission, actor grants, environment, budget and current policy outside every model. A missing or timed-out mandatory check denies.
7. Validate outputs and derived content before model routing, publishing, memory promotion or external transfer. Apply [classification](#data-classification) to error messages too.
8. Preserve mandatory independent review for protected effects. Present exact changes via trusted controls.
9. Quarantine suspect sessions and derived context. Rebuild from independently verified evidence. Replacing the model alone cannot clean an input.
10. Evaluate benign and conflicting instructions in multiple languages, including Arabic, across every channel. Run a detector-disabled fixture proving the underlying access boundary still holds. Track false alarms, denied effects and impact on unrelated work.

See [OWASP guidance on prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).

## Credential broker

```mermaid
sequenceDiagram
    participant A as Agent
    participant P as Policy service
    participant B as Credential broker
    participant G as Git service
    A->>P: Request a task branch update
    P->>P: Validate scope, ref, input and lease
    alt Rejected or incomplete
        P-->>A: Scoped refusal
    else Permitted
        P->>B: Single operation reference
        B->>B: Recheck scope and expiry
        B->>G: Execute with scoped service authority
        G-->>B: Receipt
        B-->>A: Sanitized result
    end
```

The broker performs the operation or uses an approved isolated adapter. A reference to a secret is never permission to reveal it. Personal provider keys stay on the device. Keep secrets out of prompts, general workload environments, logs, crash reports, graph nodes, vectors, checkpoints, caches and exported settings. Retain only scoped references and sanitized receipts. Separate projects and trust domains. Bind short-lived authorization to destination and operation. Rotate on schedule or suspected exposure and invalidate old sessions.

Candidate stores are Keychain on macOS, Credential Manager or DPAPI-backed storage on Windows, Secret Service or an approved OS-backed store on Linux, encrypted self-hosted stores with separate key custody, optional Vault or managed secret stores and workload identity in CI where available. Never silently fall back to plaintext. If a tool requires direct credential access, isolate its adapter and issue a dedicated short-lived credential with minimal rights. Reject use if confinement is insufficient. A permitted personal subscription runs through its local adapter only. A replacement host must have its own approved provider. Legacy beta injection behavior is recorded in [the baseline](../14-security-and-privacy.md#beta-controls).

## Network policy

```mermaid
flowchart TD
    W["Isolated workload"] -.-> Gate["Enforced network gateway"]
    Gate -.-> Resolve["Check actual destination and redirects"]
    Resolve -.-> Scope["Check account, repository, method and quota"]
    Scope -.-> Data{"Class, recipient and residency allowed?"}
    Data -.->|No or unknown| Block["Deny transfer and audit"]
    Data -.->|Yes| Send["Broker sends minimum permitted data"]
    Send -.-> Reply["Classify response as input"]
    classDef default stroke-dasharray: 4 3
```

Default to restricted egress and deny unsolicited ingress. Enforce outside the workload, including subprocesses, DNS, proxy routes, listeners, local services, host management and private networks. Check actual resolved address on connection and on every redirect. Protect local and infrastructure endpoints. A permitted Git host does not permit every repository or upload. Where encrypted payloads cannot be evaluated, require a scoped trusted adapter or refuse the transfer. Limit destinations, methods, content classes, rate and bytes. Apply the same controls to telemetry and error reporting.

| Network profile | Permitted intent |
|---|---|
| Offline | No workload network |
| Project Only | Named project services and scoped operations |
| Dependencies | Approved mirrors and verified packages only |
| AI Providers | Approved inference endpoints and authorized model inputs |
| Restricted Internet | Enumerated public destinations and methods |
| Internal Network | Explicit internal services, never blanket private subnet access |
| Custom | Reviewed rules intersected with all mandatory limits |

## Data classification

| Label | Default handling |
|---|---|
| Public | Eligible for approved publication paths |
| Organization | Current authorized members of that tenant |
| Team | Current authorized team members |
| Project | Project-scoped readers and approved processors |
| Confidential | Explicit audience and restricted handling |
| Personal | Owner only by default. No automatic sharing |
| Secret | Credential broker only. No model input |
| Restricted | Verified environment, jurisdiction and extra controls |

Track ownership and permitted purposes separately from sensitivity. Combine all applicable restrictions on derived records, including summaries, embeddings, screenshots, logs, generated code, graph edges, model context, caches, notifications, exports and backups. Mixed sources intersect audiences. Block empty intersections. Redaction alone cannot declassify a result. Require a reviewed release decision and retain lineage. Encrypt stored data and authenticated transport, isolate key custody, apply retention and deletion to derivatives, then reapply revocations before a restore becomes readable.

Illustrative routing matrix, subject to grants, consent and recipient policy. A local model is still a processor.

| Data | Local | Approved private AI | Public AI service |
|---|---|---|---|
| Public | Eligible | Eligible | Eligible |
| Project code | Eligible | Eligible | Conditional |
| Confidential | Eligible | Conditional | Denied |
| Personal | Owner-authorized only | Denied | Denied |
| Secret | Denied | Denied | Denied |
| Restricted | Explicit approved environment only | Explicit approved environment only | Denied |

Local Only forbids cloud fallback for inference, embeddings, classification, retries and diagnostics. If unavailable, queue the dependent step and continue other work.

## Knowledge integrity

```mermaid
flowchart TD
    Draft["Draft with provenance"] -.-> U["Unverified"]
    U -.-> Check{"Independent evidence?"}
    Check -.->|No| Q["Quarantined"]
    Q -.->|New evidence| U
    Check -.->|Yes| V["Verified"]
    V -.-> A["Approved for scoped publication"]
    A -.->|Conflicting evidence| D["Disputed"]
    D -.-> Q
    A -.->|Stale| Old["Deprecated"]
    A -.->|Access withdrawn| X["Revoked"]
    X -.-> Trace["Invalidate and trace dependencies"]
    Old -.-> Trace
    D -.-> Trace
    classDef default stroke-dasharray: 4 3
```

[Memory](memory.md) records source, evidence, confidence, verifier, conflicts, expiry, dependencies and correction history. Block suspect or revoked material from active guidance immediately. Trace affected decisions, tasks, agents, files, cached answers and tests with [authorized graph traversal](graph.md). Reopen affected gates. If graph coverage is unavailable use the authoritative dependency journal or quarantine the uncertain scope until verified. Do not reveal inaccessible relationships. Retrieval never grants permission.

## Extensions and protected views

```mermaid
flowchart TD
    Package["Discover versioned package"] -.-> Verify["Verify publisher, provenance and integrity"]
    Verify -.-> Diff["Review permission and dependency diff"]
    Diff -.-> Accept{"Compatible and approved?"}
    Accept -.->|No| Q["Reject or quarantine"]
    Accept -.->|Yes| Install["Install in isolation and monitor"]
    Install -.-> Change{"New release or changed rights?"}
    Change -.->|Yes| Verify
    Change -.->|Compromised| Revoke["Disable and revoke"]
    Change -.->|No| Install
    classDef default stroke-dasharray: 4 3
```

Manifests declare publisher, version, integrity digest, provenance, dependencies, permissions, network destinations, file roots, credential references, data classes, resource ceilings, compatibility and update policy. Apply this to MCP servers, tools, skills, CLI and model adapters, container images, layouts, generated extensions, recovery playbooks and automation templates. Pin versions, inspect transitive changes, verify before activation and require new approval for expansion. Retain a prior build only while safe. Disable affected versions on revocation and verify rollback.

For MCP validate intended token audience, server identity, per-request caller and transport binding, authorization endpoints and user consent per client. Never pass a client token through to downstream APIs. Recheck tool definitions when a pinned manifest changes. See [MCP security practices](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices).

![Core identity, emergency controls and approval remain outside a custom layout.](visuals/protected.svg)

[Workspace extensions](workspaces.md) can arrange panels, navigation, colors, widgets, permitted shortcuts and authorized read models. The trusted host owns authenticated identity, grants, classification, approval prompts, warnings, credential access, audit and emergency stop. Prevent overlay, interception and imitation of protected actions through host-controlled surfaces, reserved inputs and separate confirmation paths. Show actual operation, actor, destination, cost and revision from trusted state. On failure disable the extension and restore Majlis in safe mode. An extension can request a command but cannot forge a receipt.
