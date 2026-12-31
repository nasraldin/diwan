# Administration and ecosystem

[Review index](reviews.md) · [ADR-0060](../adr/0060-review-governance.md) · FR-564–573 · [DIW-1039](../15-roadmap-and-tasks.md#active-direction) · Accepted design, qualification pending

An institution may go offline during renewal, revoke a device and replace a supervisor in the same week. Safety and access to project records must survive removal of commercial extensions.

Keep [Community](../23-editions-and-commercial-boundary.md) autonomous. Isolate commercial entitlement checks from user authorization. Preserve the authentication baseline of [ADR-0014](../adr/0014-owner-account-and-device-sessions.md) including controlled bootstrap, per-device sessions, revocation, credential protections and idle locking. For the target, explicitly supersede its single-user and Tailscale-only restrictions under ADR-0016, ADR-0042 and ADR-0046. The beta retains its existing restrictions.

An online license service would simplify immediate revocation but break disconnected operation. Local verification accepts bounded staleness. Use explicit freshness policies for sensitive actions and an offline recovery path. A VPN is optional and never substitutes for identity.

![Disconnected renewal](visuals/review-governance.svg)

[Try this example offline](visuals/README.md#try-the-cross-domain-examples) · A license cannot supply a missing grant. A downgrade cannot remove a hold.

## Independent admission decisions

```mermaid
flowchart TD
 A[Operation] --> B{Commercial module}
 B -->|No| D[Current membership and policy]
 B -->|Yes| C{Offline entitlement valid}
 C -->|Yes| D
 C -->|No| E[Stop new commercial work]
 E --> F[Retain recovery and export]
 F --> D
 D --> G{Device and writer current}
 G -->|No| H[Hold or deny]
 G -->|Yes| I[Bounded authorized effect]
```

| Condition | New commercial work | Existing work | Data and recovery |
|---|---|---|---|
| Verified offline term | Within installed modules and grants | Continue subject to policy | Normal permissions |
| Expired or integrity uncertain | Pause | Reach a safe checkpoint, reconcile effects | Retain protected read, export and recovery |
| Module removed | Unavailable | Drain or quarantine dependencies | Retain schema reader and ownership manifest |
| Governance provider unreachable | Deny actions needing missing policy | Preserve restrictive policy | Local recovery requires its own authority |

An expired integration must never silently turn an organization-managed project into an unrestricted personal one. Commercial terms, signing format and any grace interval are release inputs under [distribution rules](../24-extensions-and-distributions.md), not invented defaults.

## Verification matrix

Each review below defines an independently testable slice. Gate numbers identify the first fixture, including simulated dependencies. Live qualification waits for the owning services and [integrated checks](reviews.md#qualification-protocol). All examples are synthetic.

## P41

**Enterprise architecture and Community boundaries** · R99 · FR-564 · G3 · [Multi-user and organizations](identity.md) · [Teams, identity and administration](identity-sharing.md)

_Where does enforcement live and which functions remain independent?_

**Edition boundary.** Build Community from this repository without commercial imports or activation. Keep ordinary teams, agents, self-hosting, local models, recovery, audit and safety accessible. Use versioned interfaces for optional corporate SSO, provisioning and organization-wide governance in the separate commercial distribution.

**Registry links.** [IAM-08 organization membership](identity-registry.md) · [EXT-28 extension state](extension-registry.md).

**Fixture fields.** edition build, module digest, mandatory policy reference.

**Failure and recovery.** If a module disappears, retain the last applicable mandatory restrictions and flag unavailable checks. Allow separately authorized recovery without removing policy or deleting project data.

**Acceptance.** Run Community offline and verify documented boundaries. Build without vendor endpoints, disable the commercial module and verify no artificial user, project or runner cap.

**Additional test.** Remove the commercial module while a policy is active. Confirm ordinary personal projects continue independently.

## P42

**Licensing, entitlements and offline activation** · R100 · FR-565 · G3 · [Prior specification](../platform/system-licences.md)

_How are renewal, expiry and disconnected operation handled?_

**Entitlement verifier.** Exchange an offline challenge containing installation identity, module set and nonce for an authenticated, versioned response. Check binding, issuer, validity, renewal sequence and previous accepted state locally. Stage renewal before replacing the active record.

**Registry links.** [DIST-06 distribution authority](distribution-registry.md) · [DIST-14 component version](distribution-registry.md).

**Fixture fields.** installation binding, term, issuer, renewal sequence.

**Failure and recovery.** On clock uncertainty or rollback, retain the last verified record for diagnosis and pause new restricted actions. Rebind a restored installation through an audited offline exchange. No implicit grace period or remote deletion.

**Acceptance.** Exercise expiry and recovery while preserving data access. Reject a response for another installation and replay of an older term. Confirm renewal needs no live vendor connection.

**Additional test.** Apply a newer renewal then restore an older response. Check the decision log without contacting a vendor.

## P43

**Marketplace and extension distribution** · R101 · FR-566 · G3 · [Tooling, MCP, skills and plugins](extensions.md) · [Agent-generated interfaces](ui-packages.md)

_Who verifies publishers and handles withdrawal?_

**Extension distribution.** Separate listing, publisher verification, package integrity and project activation. Bind provenance, compatibility, dependency digests, declared rights and resource costs to one reviewed bundle. Support mirror and offline import through the same verifier.

**Registry links.** [EXT-39 extension package](extension-registry.md) · [DIST-42 release revocation](distribution-registry.md).

**Fixture fields.** publisher, bundle digest, declared scopes, revocation revision.

**Failure and recovery.** On withdrawal block new activation, stop affected leases safely and notify owners. Revert only to a trusted compatible digest with current consent. A stale catalog must show its age and block freshness-sensitive installs.

**Acceptance.** Revoke a package, notify users and restore a safe version. Test changed permissions, mismatched dependencies and offline revocation lists. Count zero tool calls before activation.

**Additional test.** Replace an offline package with a different digest under the same version. Verify rejection before extraction.

## P44

**Secrets, credentials, vault and key management** · R102 · FR-567 · G3 · [Security, permissions, trust and isolation](security.md) · [Backup and restore](recovery.md)

_Who can rotate, recover and revoke each credential class?_

**Credential broker.** Keep references in settings and executable grants in the authorized vault. Resolve short-lived, audience-bound credentials just before use. Distinguish device, user and organization custody. Log reference version and actor without values. Maintain independent recovery material.

**Registry links.** [SEC20 credential reference](registries.md) · [SEC23 temporary credential](registries.md).

**Fixture fields.** vault reference, consumer, secret version, expiry.

**Failure and recovery.** Stage a new version, verify consumers, switch and revoke the old one. For suspected compromise revoke first, fence sessions and require reauthorization. A restored backup must not revive retired credentials.

**Acceptance.** Rotate during execution and verify logs and backups remain safe. Inspect redacted traces, child environments and exports. A retired version must fail even after restore.

**Additional test.** Rotate a scoped credential during one long job. Revoke the old version and inspect only redacted diagnostics.

## P45

**Compliance, privacy and data governance** · R103 · FR-568 · G3 · [Shared intelligence and organizational memory](memory.md) · [Database, storage and data lifecycle](storage.md)

_How do deletion, residency, legal hold and retention interact?_

**Data steward.** Classify each object by owner, tenant, permitted region, purpose, retention and lawful hold reference. Propagate restrictions to derived data, external processors and exports. Enforce the most restrictive applicable scope before transfer.

**Registry links.** [SEC42 data residency](registries.md) · [DS-24 legal hold](storage-registry.md) · [DR-24 legal hold](recovery-registry.md).

**Fixture fields.** subject, region, retention authority, hold, deletion cursor.

**Failure and recovery.** On deletion remove normal visibility, preserve only held material in a restricted scope and record outstanding replicas. Replay tombstones before reopening restored data. Escalate conflicting obligations to the designated data owner.

**Acceptance.** Trace deletion through indexes, exports and restored backups. Verify a hold protects only its covered records and a later release restarts purge. Produce a deletion receipt with unresolved destinations.

**Additional test.** Delete one of two related records while only its sibling is held. Re-query after restoring a pre-deletion snapshot.

## P46

**Audit, evidence and accountability** · R104 · FR-569 · G3 · [Observability and diagnostics](telemetry.md) · [Code review and independent verification](quality-review.md)

_How are actor, delegation chain and evidence retention linked?_

**Audit service.** Correlate initiating person, agent, effective grant, device, plan, effect ID, policy revision, artifact digest and disposition. Preserve corrections as linked records. Restrict evidence export separately and retain integrity checkpoints outside the writer boundary.

**Registry links.** [IAM-43 identity audit](identity-registry.md) · [WF-42 workflow audit](workflow-registry.md).

**Fixture fields.** principal, delegation chain, decision reference, effect receipt.

**Failure and recovery.** If a required audit intent cannot be persisted, block the protected action. If the outcome write fails after dispatch, reconcile from the provider receipt. Preserve emergency stop with a local durable record.

**Acceptance.** Reconstruct a disputed action after access changes. Rebuild a delegated action chain, detect a missing interval and confirm a revoked viewer cannot retrieve evidence.

**Additional test.** Lose acknowledgement of the audit append and retry. Reconstruct one intent with linked outcome.

## P47

**Distributed systems, clustering and high availability** · R105 · FR-570 · G3 · [Synchronization](synchronization.md) · [Disaster recovery and business continuity](recovery-continuity.md)

_How are leadership, partitions and stale writers handled across services?_

**Cluster coordinator.** Use the authoritative transactional store for renewable leadership and monotonically increasing fencing epochs per partition. Require epoch and lease checks at dispatch and write. Consumers deduplicate by effect identity. Read replicas report lag.

**Registry links.** [S06 leadership](registries.md) · [A42 execution lease](registries.md) · [DS-30 replication policy](storage-registry.md).

**Fixture fields.** partition, leadership epoch, lease generation, watermark.

**Failure and recovery.** On authority loss stop mutations and present permitted stale reads explicitly. A new leader reclaims only expired assignments, reconciles external outcomes and rebuilds projections before admission. Never rely on a timer alone for fencing.

**Acceptance.** Partition the leader and verify a single writer after failover. Delay old leader writes until takeover, then reject them. Measure service restoration time and lost committed records.

**Additional test.** Delay a previous leader beyond failover and return its queued writes after reconciliation.

## P48

**Device management and fleet administration** · R106 · FR-571 · G3 · [Prior specification](../platform/devices-and-toolchains.md)

_How are enrollment, posture, rollout rings and lost devices managed?_

**Fleet controller.** Enroll with a single-use challenge and independent device consent. Bind device, principal, capabilities, posture revision and expiration. Stage updates through canary rings with health thresholds. Keep personal device veto final.

**Registry links.** [IAM-32 device enrollment](identity-registry.md) · [IAM-34 trusted device](identity-registry.md).

**Fixture fields.** device identity, posture expiry, rollout ring, revocation sequence.

**Failure and recovery.** On loss revoke sessions, rotate affected credentials, stop new leases and reassign eligible work. A disconnected device cannot be assumed wiped. Quarantine late results and compare effect receipts on reconnect.

**Acceptance.** Revoke an offline runner and reject stale work on return. Check a revoked runner cannot renew, receive secrets or overwrite reassigned work. Verify rollback of a bad canary.

**Additional test.** Disconnect an enrolled device during credential rotation. Return with an old lease and verify rejection.

## P49

**Public SDKs, developer platform and API governance** · R107 · FR-572 · G3 · [Tooling, MCP, skills and plugins](extensions.md) · [API, RPC and real-time events](network-streams.md)

_Which interfaces are public and how do they evolve?_

**Contract maintainers.** Generate supported client bindings from the approved schema. Version public operations, pagination, errors and event cursors. Publish capability negotiation, examples and contract fixtures. Remove superseded internal paths at pre-release cutover without alias layers.

**Registry links.** [NET-05 api version](network-registry.md) · [NET-14 message schema](network-registry.md).

**Fixture fields.** contract revision, negotiated capabilities, error category.

**Failure and recovery.** Reject unknown required semantics before any effect. For an established public contract publish migration and retirement conditions for breaking changes. Freeze a failed SDK release without blocking compatible clients.

**Acceptance.** Run contract fixtures against independently versioned clients. Check optional fields, unsupported enum values, cancellation, retry hints and deduplication across two generated client versions.

**Additional test.** Replay an older generated client against an added optional field and an unsupported mandatory capability.

## P50

**Open-source governance and contribution model** · R108 · FR-573 · G0 · [Engineering excellence](../engineering/engineering-standards.md) · [CI quality gates](../../package.json)

_Who approves changes, handles disputes and maintains releases?_

**Community maintainers.** Follow [contribution rules](../../CONTRIBUTING.md), signed-off commits and task-scoped PRs. The maintainer owns merge and release decisions. Record disputed architecture in an ADR with alternatives, evidence and affected owners. Route sensitive reports through [private intake](../../SECURITY.md).

**Registry links.** [QA-25 review policy](quality-registry.md) · [DIST-24 release promotion](distribution-registry.md).

**Fixture fields.** task key, sign-off, reviewer, checks, release disposition.

**Failure and recovery.** If independent evidence is missing keep the change pending. A conflicted reviewer discloses the conflict and requests another reviewer. Preserve dissent and the corrective revision in the public record where disclosure is safe.

**Acceptance.** Walk an external contribution through review and release ownership. Verify authorship, sign-off, required checks, release attribution and disclosure handling without exposing a private report.

**Additional test.** Withdraw a review after a new commit. Require evidence for the exact replacement revision.
