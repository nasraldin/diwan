# Communication registry

[ADR-0042](../adr/0042-communication.md) · [Catalogue](registries.md) · FR-261

Eight groups of six logical views. The group heading names the owner. Join existing identities, scoped event positions, execution generations, grants, receipts, storage artifacts and resource budgets by canonical ID and revision. Never duplicate rights, cost or delivery state. Record scope, provenance, retention, invalidation and allowed readers for each projection. Drop live projections on disconnect and retain only authorized evidence.


## Communication governance / Platform

| ID | View | Record and acceptance check |
|---|---|---|
| NET-01 | Communication Protocol | Wire revision · Refuse unknown capability before mutation |
| NET-02 | Transport | Adapter and platform · Select a permitted local path |
| NET-03 | Endpoint | Verified authority · Reject wrong destination |
| NET-04 | API Contract | Method schema · Reject invalid payloads consistently |
| NET-05 | API Version | Contract revision · Diagnose unsupported client |
| NET-06 | Client Capability | Available operations · Surface mobile execution limits |

## Connections and devices / Runner team

| ID | View | Record and acceptance check |
|---|---|---|
| NET-07 | Connection | Channel lifecycle · Release resources on disconnect |
| NET-08 | Device Session | Peer and expiry · Revoke one device independently |
| NET-09 | Runner Channel | Multiplexed stream · Reject cross-agent acknowledgement |
| NET-10 | Connection Health | Last contact and RTT · Separate silence from stalled execution |
| NET-11 | Heartbeat Policy | Negotiated interval · Keep cadence inside path timeout |
| NET-12 | Network Profile | Selected mode and reason · Avoid rapid mode oscillation |

## Messaging / Agent runtime

| ID | View | Record and acceptance check |
|---|---|---|
| NET-13 | Message Type | Semantic family · Reject unknown delivery semantics |
| NET-14 | Message Schema | Typed body · Enforce size and format |
| NET-15 | Message Routing | Scoped destination · Exclude unauthorized receiver |
| NET-16 | Message Priority | Service class · Cancel under bulk load |
| NET-17 | Message Delivery | Attempt and expiry · Bound retries and fan-out |
| NET-18 | Agent Channel | Membership · Invalidate after departure |

## Events and streaming / Sync

| ID | View | Record and acceptance check |
|---|---|---|
| NET-19 | Event Type | Durability class · Preserve required transitions |
| NET-20 | Event Stream | Scope and generation · Avoid global ordering assumption |
| NET-21 | Subscription | Interest filter · Detach closed view |
| NET-22 | Event Cursor | Durable position · Stop before malformed required event |
| NET-23 | Event Replay | Authorized recovery · Handle duplicate pages once |
| NET-24 | Event Aggregation | Merge window · Keep terminal order while batching |

## Reliability and recovery / Supervisor

| ID | View | Record and acceptance check |
|---|---|---|
| NET-25 | Retry Policy | Backoff and cap · Stagger fleet reconnect |
| NET-26 | Delivery Receipt | Durable outcome · Return original receipt on retry |
| NET-27 | Idempotency | Effect key and digest · Reject changed arguments |
| NET-28 | Connection Recovery | Resume evidence · Refresh grants after wake |
| NET-29 | Execution Lease | Fenced generation · Reject stale writer |
| NET-30 | Reconciliation | Provider evidence · Park uncertain PR creation |

## Data transfer / Storage

| ID | View | Record and acceptance check |
|---|---|---|
| NET-31 | Transfer | Direction and budget · Pause and resume upload |
| NET-32 | Transfer Chunk | Verified ranges · Retry only missing bytes |
| NET-33 | Transfer Integrity | Manifest and final digest · Quarantine damaged artifact |
| NET-34 | Compression Policy | Cost and size limits · Bound decompression |
| NET-35 | Bandwidth Budget | Project allocation · Protect urgent traffic |
| NET-36 | Transfer Recovery | Resume grant · Reject mismatched base |

## Security and access / Policy

| ID | View | Record and acceptance check |
|---|---|---|
| NET-37 | Transport Security | Endpoint policy · Reject insecure fallback |
| NET-38 | Peer Identity | Enrolled device · Invalidate rotated credential |
| NET-39 | API Permission | Effective decision · Recheck during continuous traffic |
| NET-40 | Rate Limit | Tenant window · Protect other workspaces |
| NET-41 | Network Isolation | Allowed paths · Block forbidden destination |
| NET-42 | Connection Audit | Redacted outcome · Exclude personal tokens |

## Operations and performance / Reliability

| ID | View | Record and acceptance check |
|---|---|---|
| NET-43 | Network Metrics | Lag and queue age · Bound label cardinality |
| NET-44 | Network Diagnostics | Failure class · Distinguish proxy from identity failure |
| NET-45 | Communication Benchmark | Fixture and revision · Publish tail latencies and failures |
| NET-46 | Network Incident | Affected scope · Continue unrelated work |
| NET-47 | Backpressure Policy | Credits and watermarks · Bound slow subscriber memory |
| NET-48 | Communication Compatibility | Tested peer matrix · Prove interoperability without internal aliases |
