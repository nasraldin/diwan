# Resource admission, services and network

[Execution environments](environments.md) · FR-412–414

## Admission

![Capacity calculation](visuals/env-capacity.svg)

For each limit record requested, reserved, observed, enforcement point and status (enforced, advisory or unsupported). Reject a mandatory limit without verified enforcement. Cover CPU time and cores, RAM, disk, IOPS, GPU slots, VRAM, network, processes, file descriptors, execution and idle time, log and artifact bytes, concurrent services and cost. Include runtime overhead, downloads, egress, preview, storage, recovery and provider minimum charges in spend reservations. Reconcile actuals before releasing the unused balance.

At 64 GiB with 12 reserved and 8 in other use, 2 GiB per job allows 22 by memory. Eight available cores with one per job allow eight. Admit the minimum across demand (20), memory, CPU and other caps. Twelve wait. Serialize admission with [resource governance](resources.md) to prevent overlapping holds.

Under pressure stop prewarming, evict unpinned caches, drain idle guests, reduce concurrency, reroute eligible jobs, checkpoint and suspend where supported, then halt admissions. Preserve control and recovery headroom. On emergency veto isolate immediately, report unverified work and retain recoverable data. Use hysteresis and a stable recovery interval before expanding.

## Six service modes

| Mode | Scope and retirement |
|---|---|
| Per Attempt | Private instance for risky migrations, retire after verified export |
| Per Task | Retain across authorized retries, fence previous writer |
| Per Project | Reuse within one project under fresh per-attempt bindings |
| Shared Trusted Pool | Only compatible tenants with proven isolation and reset |
| External Managed | Lease access, release binding only, leave service intact |
| Ephemeral | Short-lived single-purpose fixture with explicit expiry and retention checks |

Bind PostgreSQL with distinct databases and credentials, Redis with ACLs, Kafka with scoped topics and consumer groups, RabbitMQ with vhosts, Elasticsearch with index permissions, MinIO with scoped buckets, Neo4j with authorized databases, Mailpit with private inboxes and Browser with isolated profiles. If administrative changes or migrations escape the partition, require private instances. Never let reset erase another tenant's data.

## Eight network modes

![Preview routing](visuals/env-preview.svg)

| Mode | Enforcement |
|---|---|
| No Network | Disable guest network access including external DNS |
| Loopback Only | Internal loopback in the isolated namespace |
| Project Network | Approved service identities and ports only |
| Package Registries Only | Verified registry endpoints through controlled resolution |
| Allowlist | Explicit destination, protocol and port |
| Brokered Internet | Authorized requests via a filtered, metered broker |
| Restricted Corporate | Approved internal routes, resolver and device posture |
| Custom | Validate explicit rules against all mandatory restrictions |

Deny by default. Recheck resolved addresses, redirects and DNS changes. Limit requests, bytes, duration and cost. Journal temporary grants, expiry and revocation. Discover listening ports within scope. Allocate routes atomically by tenant and attempt. POS-142 and POS-143 both use internal port 3000. Route `pos-142.preview.example.com` and `pos-143.preview.example.com` through separate authenticated bindings with origin isolation. No public exposure by default. Audit access, terminate active forwarding on revocation and verify route removal before reuse.

Prefer a brokered operation, then a short-lived scoped credential, then a temporary restricted mount. Environment variables require an exceptional grant and log, process and dump protections. Never inject long-lived secrets. Revoke on lease loss and exclude credentials from clones, exports, images and snapshots. If exclusion cannot be verified, refuse the snapshot.
