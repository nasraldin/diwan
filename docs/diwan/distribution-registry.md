# Distribution registry

[ADR-0044](../adr/0044-distribution.md) · [Shared catalogue](registries.md) · [Operations](distribution-operations.md)

Project these 48 views from authoritative release manifests, installation journals, deployment revisions, policy and evidence. Keep stable scoped IDs, owner, revision, freshness, visibility and audit reference. Resolve secrets by reference. A view cannot authorize its own action.

## Distribution routes

| ID | View | Acceptance check |
|---|---|---|
| DIST-01 | Distribution | Resolve an edition and permitted payload for one audience. |
| DIST-02 | Package Type | Reject a package whose installer cannot enforce ownership. |
| DIST-03 | Platform Target | Match the OS and minimum supported release. |
| DIST-04 | Architecture Target | Reject incompatible CPU or ABI before staging. |
| DIST-05 | Distribution Channel | Identify the approved delivery route and fallback. |
| DIST-06 | Distribution Authority | Require exactly one writer per component. |

## Installation

| ID | View | Acceptance check |
|---|---|---|
| DIST-07 | Installation Role | Reject local execution on a client-only device. |
| DIST-08 | Installation Instance | Keep device, installation and user identity separate. |
| DIST-09 | Installation Plan | Invalidate consent after a dependency or price change. |
| DIST-10 | Installation Manifest | Reconcile installed paths with the signed inventory. |
| DIST-11 | Dependency Resolution | Report missing, cyclic and unlicensed dependencies. |
| DIST-12 | Installation Validation | Verify readiness and rollback capacity before success. |

## Components

| ID | View | Acceptance check |
|---|---|---|
| DIST-13 | Component Package | Resolve the exact payload for the selected role. |
| DIST-14 | Component Version | Pin active and recoverable digests. |
| DIST-15 | Component Dependency | Block removal while dependent consumers remain. |
| DIST-16 | Component Source | Check mirror authorization and original provenance. |
| DIST-17 | Package Cache | Evict within quota while retaining protected slots. |
| DIST-18 | Package Ownership | Preserve shared files on uninstall. |

## Releases

| ID | View | Acceptance check |
|---|---|---|
| DIST-19 | Release | Bind one immutable build set to reviewed source. |
| DIST-20 | Release Channel | Check stability track and support window. |
| DIST-21 | Release Artifact | Verify size and digest for the exact platform. |
| DIST-22 | Release Notes | Disclose risk, schema changes and required downtime. |
| DIST-23 | Release Eligibility | Explain exclusion by policy or incompatible versions. |
| DIST-24 | Release Promotion | Compare candidate and promoted artifact identities. |

## Updates

| ID | View | Acceptance check |
|---|---|---|
| DIST-25 | Update Policy | Keep maintenance windows and security deadlines visible. |
| DIST-26 | Update Plan | Check space, dependency order and impact before draining. |
| DIST-27 | Update Transaction | Resume by journal and expected generation after interruption. |
| DIST-28 | Delta Package | Verify base, patch and reconstructed target. |
| DIST-29 | Rollback Plan | Refuse unsafe readers and revoked builds. |
| DIST-30 | Update Verification | Require functional readiness and stability evidence. |

## Deployment

| ID | View | Acceptance check |
|---|---|---|
| DIST-31 | Deployment Target | Resolve the cluster or host without embedding credentials. |
| DIST-32 | Deployment Profile | Validate topology and persistent storage requirements. |
| DIST-33 | Deployment Strategy | Check promotion, abort and fencing criteria. |
| DIST-34 | Deployment Revision | Detect drift against the approved desired state. |
| DIST-35 | Deployment Health | Measure ready, draining, unavailable and stale replicas. |
| DIST-36 | Fleet Rollout | Count each device once and retain offline exceptions. |

## Trust

| ID | View | Acceptance check |
|---|---|---|
| DIST-37 | Release Signature | Check the signer, threshold and signed scope. |
| DIST-38 | Trusted Publisher | Reevaluate delegated keys after rotation. |
| DIST-39 | Artifact Integrity | Reject damaged bytes even from a trusted cache. |
| DIST-40 | Build Provenance | Match source, builder and artifact digest. |
| DIST-41 | Software Bill of Materials | Resolve dependencies and licenses for that digest. |
| DIST-42 | Release Revocation | Block activation and rollback to withdrawn content. |

## Continuity

| ID | View | Acceptance check |
|---|---|---|
| DIST-43 | Installation Migration | Compare authorized source and destination inventory. |
| DIST-44 | Migration Checkpoint | Resume from a committed cursor under a current fence. |
| DIST-45 | Offline Bundle | Rehearse disconnected install and recovery. |
| DIST-46 | Installation Repair | Bound repair attempts and preserve original state. |
| DIST-47 | Uninstall Plan | Prove path ownership and purge consent. |
| DIST-48 | Distribution Benchmark | Attach target, workload, raw evidence and gate result. |
