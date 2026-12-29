# Environment registry

[Execution environments](environments.md) · FR-421 · [Shared registration contract](registries.md#registration-contract)

Eight groups project 48 scoped views over existing authority, resource, storage, provider and evidence records. Each view carries stable ID, owner, scope, version, provenance, freshness and retention. Recheck access on every projection and invalidate on revocation. Persist provider facts separately from requested configuration. Rebuild views from canonical records after interruption.

## Environment Management

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-01 | Environment Type | Reject an unknown execution class before resolving |
| ENV-02 | Environment Instance | Bind provider ID to tenant, attempt and current revision |
| ENV-03 | Environment Profile | Resolve Adaptive without altering security floors |
| ENV-04 | Environment Template | Reject unsigned or unapproved template revisions |
| ENV-05 | Environment Lifecycle | Replay a transition once after a crash |
| ENV-06 | Environment Ownership | Distinguish child allocation from user-owned parent |

## Runtime Providers

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-07 | Execution Provider | Disable one adapter without disabling standalone operation |
| ENV-08 | Container Runtime | Reject privileged mode and broad host mounts |
| ENV-09 | Virtualization Provider | Match guest ISA and verified acceleration |
| ENV-10 | MicroVM Provider | Prove an independent kernel for unknown code |
| ENV-11 | Guest Agent | Refuse stale channel challenges on resume |
| ENV-12 | Runtime Capability | Invalidate evidence after driver change |

## Images & Toolchains

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-13 | Base Image | Require a verified platform digest |
| ENV-14 | Image Layer | Retain shared layers with active references |
| ENV-15 | Toolchain | Detect compiler version drift before execution |
| ENV-16 | Dependency | Reject unknown install hooks in reviewed work |
| ENV-17 | Package Source | Block redirects outside approved origin policy |
| ENV-18 | Environment Lockfile | Match every selected platform to immutable inputs |

## Provisioning & Caching

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-19 | Provisioning Plan | Show grant and cost differences before adoption |
| ENV-20 | Provisioning Job | Recover a lost create reply without duplicate allocation |
| ENV-21 | Environment Pool | Drain speculative slots on demand loss |
| ENV-22 | Build Cache | Miss on changed compiler flags |
| ENV-23 | Dependency Cache | Miss on lock or trust change |
| ENV-24 | Cache Provenance | Reject promotion from an untrusted writer |

## Storage & Services

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-25 | Environment Volume | Preserve user data on teardown |
| ENV-26 | Mount | Reject symlink escape at open time |
| ENV-27 | Service | Keep external services running after release |
| ENV-28 | Service Binding | Reject another attempt's database credentials |
| ENV-29 | Environment Snapshot | Refuse incompatible or credential-bearing snapshots |
| ENV-30 | Environment Artifact | Verify exported digest independently before acknowledgment |

## Networking & Security

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-31 | Environment Network | Deny cross-project service discovery |
| ENV-32 | Network Policy Binding | Terminate revoked routes and DNS permissions |
| ENV-33 | Port Allocation | Resolve simultaneous claims without collision |
| ENV-34 | Preview Endpoint | Deny access after expiry including open connections |
| ENV-35 | Secret Binding | Revoke temporary handles on lease loss |
| ENV-36 | Isolation Evidence | Block dispatch on conflicting control observations |

## Remote Execution

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-37 | Execution Placement | Explain excluded runners before ranking |
| ENV-38 | Remote Environment | Reject an unenrolled peer after reconnect |
| ENV-39 | Environment Lease | Reject publication with an old epoch |
| ENV-40 | Environment Transfer | Verify restored manifest before authorizing writes |
| ENV-41 | Environment Recovery | Hold ambiguous external effects for reconciliation |
| ENV-42 | Live Viewer | Reject input from a read-only observer |

## Governance & Reliability

| ID | Registry | Acceptance check |
|---|---|---|
| ENV-43 | Environment Resource | Prevent concurrent double reservation |
| ENV-44 | Environment Health | Distinguish guest stall from viewer detachment |
| ENV-45 | Environment Audit | Link grant, operation and receipt without secret values |
| ENV-46 | Environment Cleanup | Recheck live references before removal |
| ENV-47 | Environment Quarantine | Hold uncertain orphans until ownership proof |
| ENV-48 | Environment Benchmark | Tie metrics to fixture, host and exact release |
