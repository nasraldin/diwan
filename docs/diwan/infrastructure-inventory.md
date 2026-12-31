# Authorized inventory and living topology

[Infrastructure](infrastructure.md) · [Platform adapters](infrastructure-platforms.md)

Bind an organization, project, stage, provider account and selected scopes. Preview accessible metadata, retention, costs and omissions before activation. Start at O0. Choose agentless access through approved administrative APIs, an enrolled modular Diwan Node or an existing external integration. Never scan networks or infer authorization from connectivity.

Import selected cloud inventories, Kubernetes APIs, Docker or Podman, explicit IaC and GitOps repositories, Prometheus or OpenTelemetry, service catalogues, CMDB and deployment history. Preserve provenance and collection time. Use a bounded snapshot followed by cursor deltas. Commit updates with cursor and grant generation. An interrupted page cannot prove deletion. Require a verified deletion event or complete authoritative reconciliation.

![Inventory boundary](visuals/inf-inventory.svg)

Example inventory includes 3 clusters, 18 nodes, 146 pods, 32 services, 6 databases, 12 volumes, 4 load balancers, 8 certificates and 24 workloads. Track ownership separately. For 253 distinct resources, 221 assigned and 32 unresolved can coexist with two inaccessible scopes whose contents are unknown. Report denied scopes only where disclosure is permitted.

## Identity and time

Key internal IDs by organization, provider, account or tenant, region or cluster, resource kind, native immutable ID and generation. A name reused after deletion creates a new identity. Require proof before merging aliases. Project bindings carry stage and team ownership. Retain desired, observed and last applied versions separately with utilization, health, dependencies, cost attribution, last change, incidents, recovery history, permission references, confidence and freshness. Compare these three versions before declaring drift. Preserve manual changes for review.

PostgreSQL or personal SQLite stores canonical records. Project into Neo4j on demand or use the lightweight Relational Graph. Rebuild by checkpoint and event sequence. Mark lag, retain deletions through replay and recheck live state before acting. A historical view uses today's access rights.

## Posta dependency model

```mermaid
flowchart TD
  I[Ingress] --> W[Web]
  I --> A[API]
  W --> A
  A --> M[Mail]
  A --> U[Accounts]
  S[Sync] --> M
  S --> D[Delivery]
  M --> P[PostgreSQL]
  U --> P
  M --> R[Redis]
  D --> R
  D --> O[Object storage]
```

Record DEPENDS_ON, RUNS_ON, HOSTED_IN, CONNECTS_TO, READS_FROM, WRITES_TO, DEPLOYED_BY, OWNED_BY, MANAGED_BY, BACKED_UP_BY, MONITORED_BY and AFFECTS with direction and validity interval. Distinguish declared, observed and inferred links from verified links. Mark stale or conflicting evidence explicitly. Correlation alone cannot verify causality.

![Affected dependencies](visuals/inf-impact.svg)

Traverse reverse dependencies with depth, time and node limits, cycle detection and deduplicated affected populations. Filter before traversal, counting, caching or exporting. Never reveal hidden tenants through paths, totals or differences. A trusted policy check can return an opaque refusal. Missing coverage, truncated paths or unknown failover block automated changes. A standby label requires recent failover evidence.
