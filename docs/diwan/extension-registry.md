# Extension registry

[Catalogue](registries.md) · [ADR-0041](../adr/0041-extensions.md) · 48 logical views, eight groups of six. Each group names its accountable owner. Reuse A19–24 capability, skill, tool, server, requirements and discovery IDs, SEC49–54 trust decisions, resource reservations and the canonical audit stream. No independent permission stores or per-view daemons. Key by tenant, scope, immutable ID and revision. Record provenance, access, retention and invalidation for every projection.


## Governance / Platform

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-01 | Extension | Stable identity · Reject duplicate namespace |
| EXT-02 | Extension Type | Contract kind · Reject unknown type |
| EXT-03 | Extension Manifest | Normalized sidecar · Reject changed upstream digest |
| EXT-04 | Extension Version | Immutable release pin · Reject same version with new bytes |
| EXT-05 | Extension Compatibility | API and OS matrix · Explain unsupported host |
| EXT-06 | Extension Ownership | Publisher and steward · Revoke former owner access |

## Tools / Broker

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-07 | Tool Definition | Qualified action ID · Disambiguate two servers |
| EXT-08 | Tool Schema | Input and output digest · Reject extra privileged argument |
| EXT-09 | Tool Capability | Required effects · Reject unresolved nested write |
| EXT-10 | Tool Discovery | Scoped index · Hide another project |
| EXT-11 | Tool Invocation | Intent and effect key · Reconcile a dropped reply once |
| EXT-12 | Tool Result | Classified evidence · Redact secrets and bound size |

## MCP / Protocol team

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-13 | MCP Server | Endpoint identity · Stop on endpoint replacement |
| EXT-14 | MCP Client | Caller and consent · Reject wrong audience |
| EXT-15 | MCP Transport | Process or HTTP boundary · Cancel broken stream |
| EXT-16 | MCP Protocol Version | Peer and revision matrix · Reject unsupported capabilities |
| EXT-17 | MCP Resource | URI and subscription · Invalidate revoked reads |
| EXT-18 | MCP Prompt | Template provenance · Prevent prompt-based approval |

## Skills / Agent runtime

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-19 | Skill | Portable method · Load metadata before instructions |
| EXT-20 | Skill Scope | Nine assignments · Keep personal drafts private |
| EXT-21 | Skill Compilation | Pinned adapter output · Verify unchanged repository |
| EXT-22 | Rule | Mandatory constraints · Reject weaker task override |
| EXT-23 | Command Template | Typed arguments · Reject shell interpolation |
| EXT-24 | Skill Dependency | Assets and scripts · Block unapproved execution |

## Lifecycle / Runtime

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-25 | Extension Runtime | Host choice · Reject unsupported isolation |
| EXT-26 | Extension Activation | Demand lease · Release idle handles |
| EXT-27 | Extension Dependency | Locked graph · Reject cycles with path |
| EXT-28 | Extension State | Scoped persistent data · Isolate tenants on reinstall |
| EXT-29 | Extension Migration | Schema transition · Recover interrupted migration |
| EXT-30 | Extension Rollback | Known good digest · Reject incompatible state |

## Trust / Security

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-31 | Extension Permission | Effective grant reference · Recheck after delegation |
| EXT-32 | Extension Publisher | Verified identity · Reject lookalike issuer |
| EXT-33 | Extension Signature | Artifact evidence · Detect swapped archive |
| EXT-34 | Extension Trust | Decision and expiry · Expire stale approval |
| EXT-35 | Extension Isolation | Enforced limits · Stop escaped child tree |
| EXT-36 | Extension Quarantine | Blocked digest · Fence active and new work |

## Distribution / Catalogue team

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-37 | Marketplace | Opted-in index · No unsolicited connection |
| EXT-38 | Extension Source | Origin and revision · Identify stale offline copy |
| EXT-39 | Extension Package | Locked contents · Reject path traversal |
| EXT-40 | Extension Release | Channel and changelog · Require update review |
| EXT-41 | Extension Licensing | Usage and redistribution · Block forbidden export |
| EXT-42 | Extension Advisory | Affected revisions · Quarantine revoked pin |

## Engineering / Developer platform

| ID | View | Record and acceptance check |
|---|---|---|
| EXT-43 | Extension SDK | Bindings and schema · Run identical contract fixtures |
| EXT-44 | Extension Template | Scaffold defaults · Generate without secret access |
| EXT-45 | Extension Test | Sandbox evidence · Assert zero live writes |
| EXT-46 | Extension Resource | Budget reference · Account shared runtime once |
| EXT-47 | Extension Benchmark | Fixture and baseline · Report cold and warm separately |
| EXT-48 | Extension Diagnostics | Redacted health · Diagnose missing grant without keys |
