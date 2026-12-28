# Contain an incident without losing the project

[ADR-0037](../adr/0037-security.md) · DIW-1016 · FR-163–165 · Planned operations

## The unattended laptop

![A blocked operation, quarantined context and verified recovery at checkpoint 28.](visuals/incident.svg)

At 02:14 an external document leads Ahmed's backend agent to request a private file. The runner refuses before access. Record the source and redacted denial. Isolate the suspect session and derived context. Revoke its temporary authority. Check the effect ledger, artifact integrity and incident scope. A clean checkpoint 28 is a candidate only after verification. Do not send the suspect prompt or personal account to another agent.

```mermaid
flowchart TD
    Event["Security event"] -.-> Scope{"What is affected?"}
    Scope -.->|Operation| Block["Block effect"]
    Scope -.->|Session| Quarantine["Quarantine context"]
    Scope -.->|Device or wider| Revoke["Revoke grants and isolate resources"]
    Block -.-> Check{"Known effects and trusted evidence?"}
    Quarantine -.-> Check
    Revoke -.-> Check
    Check -.->|No| Escalate["Escalate and hold affected work"]
    Check -.->|Yes| Validate["Rebuild clean context and reauthorize"]
    Validate -.->|Eligible| Resume["Resume with fresh lease"]
    Validate -.->|Unsafe| Escalate
    classDef default stroke-dasharray: 4 3
```

A clean server sandbox may resume the original permitted task with an independent provider, budget and fresh lease. Recheck grants and verify the next output independently. Preserve the old attempt for audit. Do not retry the forbidden request. Continue unrelated branches only if their inputs and shared authorities are unaffected. Possible exfiltration, suspected host compromise or unbounded impact requires immediate escalation. Avoid claiming that a denial proves no prior disclosure.

| Severity | Response and exit evidence |
|---|---|
| S0 · Informational | Record scoped activity. No interruption |
| S1 · Low | Deny the operation. Retry only a safe authorized alternative and verify progress |
| S2 · Medium | Quarantine session, validate clean state, revoke temporary access and independently verify recovery |
| S3 · High | Revoke affected grants, isolate the resource, notify the responsible person immediately and require incident clearance |
| S4 · Critical | Stop the affected trust domain, activate incident response and require verified recovery authorization |

Scope can grow from tool to agent, session, device, project or organization. If the control plane itself is suspect, local policy still denies excess access. Suspend shared work where the authority cannot be trusted. Restore from a verified authority, rotate affected credentials and reconcile external receipts before re-enrollment.

## Stop and revoke

![Disconnected execution cannot renew its own grant. Confirm termination separately.](visuals/lease.svg)

```mermaid
flowchart TD
    Stop["Authorized stop or local withdrawal"] -.-> Fence["Block admissions and invalidate grants"]
    Fence -.-> Signal{"Runner reachable?"}
    Signal -.->|Yes| Kill["Interrupt affected processes and descendants"]
    Signal -.->|No| Pending["Show unreachable and expiry deadline"]
    Pending -.-> Expire["Runner self-fences by lease expiry"]
    Kill -.-> Confirm["Collect acknowledgment"]
    Expire -.-> Sync["Reconcile on reconnect"]
    Confirm -.-> Ledger["Inspect external receipts"]
    Sync -.-> Ledger
    Ledger -.->|Known| Report["Report confirmed scope"]
    Ledger -.->|Unknown| Hold["Hold ambiguous effects"]
    classDef default stroke-dasharray: 4 3
```

Support stopping an action, task, agent, supervisor, sharing device, project or organization, disabling a provider or extension and revoking credential use. Keep a device-local control accessible without the server. Block new admissions at the receiving authority first. Record who requested the stop, effective scope, latest acknowledged epoch, in-flight effects and unreachable resources. Revoke unused grants and keep financial holds on uncertain charges. A request is not proof that a process ended.

Delegated work requires renewable short leases bound to attempt, subject, scope and monotonically increasing epoch. Use trusted authority time and a local monotonic deadline with conservative skew. Never extend a lease by clock rollback, sleep, reboot or a disconnected grace period. Require renewal before new protected effects. After connection loss only explicitly authorized bounded local work may continue until the earlier of its limit or expiry. Self-fence before expiry, reject stale results and reconcile on reconnect. Do not report remote termination on timeout alone. A personal offline authority can continue separately within local grants. It cannot assume team authority.

## Security Center and audit

![Illustrative security overview with open incidents, grants and noncompliant devices.](visuals/security-center.svg)

Every workspace has a trusted route to the same center. Members see their own shares, device use and permissions. Administrators see only governed resources. Show enrolled and connected devices, active and expiring grants, blocked actions, open incidents, coverage denominators, reporting window, last verification and unknown states. Drill into containment, approvals, revocation and next action. Never infer safety from a percentage or expose private data through counts.

Record UTC timestamp, event and incident IDs, organization, project, authenticated user, agent, supervisor, device, runner, task, attempt, operation, sanitized resource reference, effective permissions, policy revision, approval reference, environment, decision, reason, evidence, effect receipt and outcome. Restrict access to the audit history itself and record exports. Exclude secrets, unnecessary private text and model-internal reasoning.

Use append-only events with tamper-evident integrity verification, encrypted storage, scoped retention and independent checkpoints or exports. Support optional SIEM delivery with redaction, bounded buffering, deduplication and acknowledgment. Local stop must remain available on audit failure. Hold protected operations when mandatory durable recording fails. Distinguish an unavailable optional export from loss of local audit. After restore replay revocations and verify integrity before serving data.

## Ten security features

| ID | Feature | Acceptance case |
|---|---|---|
| SEC-X1 | Permission Preview | Show expected files, devices, processors and services before execution. Changed scope triggers re-evaluation |
| SEC-X2 | Permission History and Diff | Explain actor, scope, time, reason and impact. Preserve earlier versions and filter private details |
| SEC-X3 | Temporary Access Pass | Bind one use, task or deadline. Race two consumers and accept at most one for a single-use pass |
| SEC-X4 | Shadow Policy Mode | Evaluate candidate rules on scoped events with no writes. A candidate allow cannot override live denial |
| SEC-X5 | Security Posture Assessment | Display evidence, gaps, freshness and remediation per device. Unknown coverage stays visible |
| SEC-X6 | Automatic Secret Redaction | Use synthetic markers in output, logs, context, notifications and reports. Block uncertain transfers |
| SEC-X7 | Security Impact Analysis | Trace affected grants, files, decisions, agents and tasks. Prevent unauthorized graph disclosure |
| SEC-X8 | Private Execution Mode | Use local approved tools and models. Disable external context transfer and fallback even after quota failures |
| SEC-X9 | Multi-Party Approval | Bind a quorum of distinct authorized people to the same revision. Reject aliases, self-approval, revocation and expiry |
| SEC-X10 | Security Incident Replay | Reconstruct a redacted timeline in isolation. Stub external effects and verify zero live dispatch, charges or notifications |
