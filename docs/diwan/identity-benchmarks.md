# Identity and multi-tenancy benchmark

[ADR-0046](../adr/0046-identity.md) · Qualification plan · Targets, not measurements

![One hundred organization contexts](visuals/iam-load.svg)

For 100 memberships model one active, four warm, 15 idle and 80 suspended contexts. Load lazily, bound session caches, index membership edges, compile policies and apply incremental revision updates. Virtualize member lists, scope event subscriptions, multiplex compatible background connections without sharing authority and suspend idle views. Admit sync under resource budgets. Dropping a connection must not stop independent server jobs or skip revocation on reconnect.

## Twelve performance targets

| Operation | Target | Boundary |
|---|---:|---|
| Cached organization switch | p95 under 50 ms | Selection to first authorized frame |
| Cached team switch | p95 under 30 ms | Selection to visible scoped content |
| Cached permission check | p95 under 1 ms | Valid generation lookup |
| Local policy evaluation | p95 under 5 ms | Compiled inputs to decision |
| Indexed membership lookup | p95 under 10 ms | Query to current relationship |
| Member list first page | p95 under 100 ms | Request to bounded page |
| Agent sharing preview | p95 under 50 ms | Selected grant to local impact |
| Cached session validation | p95 under 5 ms | Token and authority revision validation |
| Online permission propagation | p95 under 1 s | Commit to connected evaluator update |
| Online revocation propagation | p95 under 1 s | Commit to connected enforcement acknowledgement |
| Admin dashboard first page | p95 under 300 ms | Request to scoped visible counters |
| Idle organization CPU | Near zero | Matched idle CPU delta and wakeups over 24 hours |

Propagation measures convergence. Deny new authorizations at the source upon revocation commit. Never use latency targets as a grace period. Separate offline, disconnected and missing acknowledgements. Record tail latency, errors and maximum stale interval. Calibrate the idle budget on each target before claiming qualification.

## Independent scale campaigns

| Dimension | Target |
|---|---:|
| Users | 1 million |
| Organizations | 10,000 |
| Teams | 100,000 |
| Memberships | 10 million |
| Agents | 1 million |
| Sharing bindings | 5 million |
| Concurrent sessions | 100,000 |
| Devices | 1 million |
| Authorization throughput on qualified infrastructure | 100,000 requests/s |
| Membership churn | 10,000 changes/min |
| Organization switches | 100,000 |
| Continuous operation | 90 days |

Separate client switching, server cardinality, concurrent traffic and endurance before mixed-load campaigns. Report build, placement, hardware, OS, topology, data skew, rule depth, cache state, network, warm-up, offered and achieved rates. Compare at least 100 samples per latency cell against matched controls. Record peak and post-idle memory, leaked subscriptions, residual connections, CPU and retained rows. Validate outcomes against a reference policy and independent tenant fixtures. Keep all fixtures synthetic.

## Twenty fault and isolation scenarios

| Cases | Exercise | Required witness |
|---|---|---|
| 01–02 | Person in 100 organizations, one agent in 20 | Bounded local contexts and independent execution namespaces |
| 03–04 | Revoke mid-task, offboard during deployment | Fence old generation and reconcile provider outcome |
| 05–06 | Offline device at withdrawal, membership change on a WebSocket | Track outstanding copy and stop unauthorized delivery |
| 07–08 | Change a 10,000-member team's policy, request a different tenant's data | Consistent revision and no foreign records or counters |
| 09–10 | Switch with pending requests, restore revoked membership from backup | Drop late results and apply current revocations first |
| 11–12 | Identity provider outage, session expiry during operation | No weaker fallback or new unauthorized effect |
| 13–14 | Remove last Owner, conflicting group grants | Preserve ownership and enforce applicable denial |
| 15–16 | Withdraw sharing during delegation, charge the wrong organization | Reject stale descendants and mismatched reservations |
| 17–18 | Mixed search or graph results, alert queued before removal | Filter before ranking and recheck at delivery |
| 19–20 | Lose a multi-account device, change project manager during supervisor failure | Revoke per authority and validate successor generation |

Block release on any tenant disclosure, unauthorized execution, cross-organization permission inheritance, revived revocation, misattributed cost, unauthorized duplicate operation, unbounded memory growth or silent isolation failure. Preserve sanitized evidence and explicit unsupported combinations.
