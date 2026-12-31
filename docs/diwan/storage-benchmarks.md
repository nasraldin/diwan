# Storage qualification

[Recovery target](../diwan/recovery-benchmarks.md) · Reserve journal capacity and measure recovery overhead separately.

[ADR-0039](../adr/0039-storage.md) · FR-203 · [Performance protocol](performance.md) · [Delivery gates](delivery.md#storage-evidence-across-gates)

## Exploratory SQLite evidence

![Deep page read at increasing history sizes](visuals/paging.svg)

Linux x86_64, SQLite 3.55.0 in memory, one thread of messages, 128 ASCII bytes of text per row and a composite primary key. Compare the same 50 old rows ordered from 100 down to 51. Latest reads return a different window. Five warmups then 50 timed samples per case. Report the 48th sorted observation (nearest-rank p95) including Python fetch, excluding validation.

| Existing messages | OFFSET ms | Cursor ms | Latest ms |
|---:|---:|---:|---:|
| 10,000 | 0.266781 | 0.031057 | 0.016224 |
| 100,000 | 3.194661 | 0.017276 | 0.015974 |
| 1,000,000 | 58.974361 | 0.029023 | 0.022053 |

About 2,032 times for that single deep-page comparison at one million. This excludes disk, network, authorization, rendering and concurrent writers. Original raw samples and full hardware metadata were not retained. No application speedup or release baseline follows. See [SQLite scrolling queries](https://www.sqlite.org/rowvalue.html). Reproduce with Python 3 and SQLite. Save the emitted samples with the environment metadata.

```python
import platform
import sqlite3
import time

print(sqlite3.sqlite_version, platform.machine())
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE msg(thread INTEGER, seq INTEGER, body TEXT, PRIMARY KEY(thread,seq)) WITHOUT ROWID")
for n in (10_000, 100_000, 1_000_000):
    last = db.execute("SELECT COUNT(*) FROM msg").fetchone()[0]
    db.executemany("INSERT INTO msg VALUES(1,?,?)", ((i, "x"*128) for i in range(last+1, n+1)))
    for label, suffix, args in (
        ("offset", "ORDER BY seq DESC LIMIT 50 OFFSET ?", (n-100,)),
        ("cursor", "AND seq<? ORDER BY seq DESC LIMIT 50", (101,)),
        ("latest", "ORDER BY seq DESC LIMIT 50", ()),
    ):
        query = "SELECT seq,body FROM msg WHERE thread=1 " + suffix
        times = []
        for i in range(55):
            start = time.perf_counter_ns()
            page = db.execute(query, args).fetchall()
            times.append((time.perf_counter_ns()-start)/1e6)
            first = n if label == "latest" else 100
            assert [row[0] for row in page] == list(range(first, first-50, -1))
        print(n, label, sorted(times[5:])[47], times[5:])
```

A separate reproduction on the documentation runner (same SQLite version and architecture) returned p95 values of 63.121437 ms for OFFSET, 0.019709 ms for the cursor and 0.016435 ms for the latest window at one million rows. All returned sequences matched. Keep runs separate.

## Scale matrix

| Fixture | Projects | Messages | Events |
|---|---:|---:|---:|
| XS | 10 | 10K | 100K |
| Small | 100 | 100K | 1M |
| Medium | 500 | 1M | 10M |
| Large | 1,000 | 10M | 100M |
| XL | 10,000 | 100M | 1B |
| Stress | Increase separately | Through saturation | Through saturation |

Exercise 5–10 years of history, one million conversations, a 500K-message thread, 100K registered agents and 10 TB or more of objects on suitable server hardware. Report individual and combined loads explicitly. Retain the distinct [resource qualification](performance.md#endurance-and-regression-gates) workloads. Match active windows, cache temperature, hardware, concurrent writers, profiles and seed across sizes. Test global vs scoped commit order on one hot and many independent projects. Report lock wait, throughput, queue depth, tail latency, order and duplicates.

## Proposed p95 budgets

| Operation | Goal ms | Stretch ms |
|---|---:|---:|
| Cold desktop launch | < 500 | < 250 |
| Warm launch | < 150 | < 75 |
| Open local project | < 50 | < 20 |
| Open local chat | < 50 | < 20 |
| Fetch 50 local messages | < 10 | < 5 |
| Fetch 100 local events | < 10 | < 5 |
| Local keyword search | < 30 | < 15 |
| Server keyword search | < 100 | < 50 |
| Warm semantic retrieval | < 300 | < 150 |
| Durable local message save | < 20 | < 10 |
| Local projection update | < 50 | < 20 |
| Display cached search result | < 50 | < 20 |

Measure service, network and input-to-visible-result separately. Report cold recall, remote archives, complete export, full scans and reindex separately. At equivalent active load compare bounded interactions with XS. Target at most 10% p95 regression after per-class calibration, alongside absolute limits. Keep raw samples, query plans, bytes read, cache misses, retained memory, write amplification, throughput, p50/p95/p99, queue and projection lag. Investigate slopes even below thresholds. Publish tested combinations and saturation point. Never substitute synthetic charts for measurements.

## Failure matrix

| Inject | Required proof |
|---|---|
| Power loss mid-write, disk full, WAL space exhausted | Atomic recovery, bounded admission and no loss of confirmed writes within the stated durability model |
| Interrupted upload, migration halfway, old backup | Resume or roll back safely, verify objects and honor later deletion records |
| Duplicate, reordered or missing events, server crash during transfer | Reconcile, fence and deduplicate. No duplicate confirmed external effect. Block uncertain outcomes. |
| Month offline, concurrent deletion, revoked device returning | Preserve allowed drafts, refresh policy, deny resurrection and cross-scope access |
| Neo4j down, corrupt text index, slow reader amid thousands of events | Bounded queues, partial status, independent work and verified catch-up |

Integrity, isolation and duplication failures block immediately. Run small deterministic checks on PRs as implementations land. Schedule scale, restore and saturation separately under the endurance plan. Repeat noisy timing regressions on clean matched workers and require evidence before baseline changes.
