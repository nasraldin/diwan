# Six recovery profiles and deployment choices

[ADR-0045](../adr/0045-recovery.md) · [Interactive selector](visuals/README.md#try-the-recovery-examples) · [Qualification](recovery-benchmarks.md)

Recovery point objective (RPO) limits the potential loss window for a declared failure. Recovery time objective (RTO) runs from disruption through verified essential service, including detection, fencing, recovery and functional checks. Measure full hydration separately. These are targets pending evidence.

| Profile | RPO | Core RTO | Required strategy |
|---|---|---|---|
| Minimal | 24 h | 60 min | Daily local copy for limited failure scope |
| Standard | 24 h | 15 min | Daily copy, pre-operation points and independent current trust evidence |
| Enhanced | 1 h | 15 min | Hourly increments and active-project protection |
| Business | 5 min | 30 min | Continuous log archival, off-site copies and central monitoring |
| High Availability | Under 1 min | 5 min | Ready standby and qualified automatic failover |
| Mission Critical | Zero for covered acknowledged writes | Under 1 min | Synchronous durable replication across declared failure domains with independent recovery capacity |

**Standard coverage.** The 15-minute target applies to loss of the primary data copy with a surviving independent, authenticated policy, revocation and deletion journal through the incident. Essential service requires authenticated access to the recovered in-scope data and successful permission checks. A health endpoint or a sealed shell does not qualify. Record time to usable service and time to full hydration separately. If the only current journal was on the missing laptop, loss of that device is outside the target. Restore yesterday’s copy in quarantine, seal affected scopes and measure actual downtime through verified reopening. Never infer freshness from a daily snapshot or an old signature.

Personal Lite and Personal Balanced select Standard. Personal Pro selects Enhanced. Local AI selects Standard with local-only constraints intact. Team Server selects Business. Distributed selects High Availability. Custom requires an explicit validated choice. Minimal is opt-in. Keep recovery independent of [installation](setup.md), [performance](resources.md), autonomy and device role.

Never silently downgrade. Validate capacity, retention, bandwidth, object replication, key availability, authority and separation of failure domains. Schedule ahead of the deadline with retry headroom. A daily local copy on the primary disk cannot cover loss of that disk. Display actual gaps per destination and time since the last complete point. If synchronous acknowledgement cannot be guaranteed, hold affected writes or explicitly renegotiate the objective. External provider effects and unuploaded edits remain outside that guarantee.

![Three deployment patterns](visuals/dr-sites.svg)

## Placement

- **Personal** uses local SQLite snapshots and an external SSD with optional encrypted off-site storage. Test a replacement laptop with only the recovery kit and authorized copies.
- **Team Server** serves macOS, Windows and Linux clients through the central Core, PostgreSQL and workers. Use a separate backup server for fast restoration and independent immutable off-site storage. Test complete host loss.
- **Distributed HA** balances stateless requests across replicas. Separate primary and standby zones, archive WAL and object versions to an independent recovery site. Test partitions and return of the old leader. Replication can propagate deletion. Retain historical copies.

## Promotion and return

Use active–passive ownership for stateful writes, active–active stateless services, warm or hot standbys and multi-zone or cross-region placement as qualified. A warm standby needs startup or replay. A hot standby stays ready and must still pass freshness and trust checks.

```mermaid
flowchart TD
  A[Detect outage] --> B{Healthy eligible standby?}
  B -->|No| C[Restore isolated candidate]
  B -->|Yes| D[Check coverage and current trust]
  C --> D
  D --> E{Old authority fenced?}
  E -->|No| F[Hold writes and escalate]
  E -->|Yes| G[Promote one generation]
  G --> H[Reconcile and verify service]
  H --> I[Reseed returning site]
  I --> J{Caught up and approved?}
  J -->|No| K[Keep current authority]
  J -->|Yes| L[Fence and switch once]
```

Only preauthorized, tested promotions can run automatically. Use independent quorum or verified infrastructure fencing before changing ownership. Restoring an old lease table cannot grant authority. Every mutation and dispatch must reject obsolete generations. If the old writer is unreachable and cannot be fenced, retain safe read-only service where authorized. Before failback compare divergent data, replay committed changes, check outstanding effects and drain the active site. On failed transfer hold ambiguous writes and reestablish one proven authority.
