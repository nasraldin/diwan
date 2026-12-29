# Distribution benchmark and release gates

[ADR-0044](../adr/0044-distribution.md) · Proposed qualification · No release measurements claimed

## Compressed transfer budgets

| Artifact | Target | Stretch |
|---|---:|---:|
| Bootstrap | 5 MB | 2 MB |
| CLI | 10 MB | 5 MB |
| Runner | 20 MB | 10 MB |
| Desktop | 40 MB | 25 MB |
| Core | 35 MB | 20 MB |
| Personal Lite | 60 MB | 35 MB |
| Personal Balanced | 80 MB | 50 MB |
| Server | 50 MB | 30 MB |
| Initial Web JavaScript | 500 KB | 250 KB |
| Server OCI cold pull | 100 MB | 60 MB |

Use decimal bytes. Measure actual deduplicated preset transfers separately from unit ceilings. Report external engines and model files separately and include them in the user’s total. Track installed size, retained rollback bytes, transient peak, warm layer reuse and per-platform differences. Compare split assets, LTO and optimization levels under startup and execution gates. Keep debug symbols separately retrievable. Remove duplicate toolchains and unused dependencies.

![Illustrative dependency regression](visuals/dist-size.svg)

A synthetic baseline of 46.2 MB comprises UI 19.4, Core 14.2, Runner and CLI 8.3 and fonts 4.3 MB. A 5.6 MB dependency raises it to 51.8 MB (+12.1%). Flag the cause even below an absolute ceiling. Require attribution and review against the calibrated regression gate.

## Latency and idle targets

| Operation | p95 ceiling | Measurement boundary |
|---|---:|---|
| Installer frame | 500 ms | Launch to first usable frame |
| Detection | 1 s | Local inventory complete |
| Cached dependencies | 500 ms | Resolve verified metadata |
| Plan | 1 s | Selection to reviewable plan |
| Lite install | 15 s | Cached packages to ready |
| Balanced install | 30 s | Cached packages to ready with graph sleeping |
| Client install | 10 s | Cached package to connection screen |
| CLI startup | 50 ms | Process start to version output |
| Cached check | 100 ms | Read local eligibility |
| Delta | 5 s | Reconstruct and verify an 80 MB target locally |
| Compatible rollback | 10 s | Authorized switch to functional readiness |
| Cached activation | 2 s | Drained slot to active pointer and ready service |
| Integrity | 5 s | Verify an 80 MB local artifact |

Idle updater mean below 0.01% of one core across a day including scheduled wakeups. Record raw CPU time and wake count. Compare matched hardware, OS, architecture, power mode, filesystem, security controls, cache state and artifact digest. Run at least 100 observations per latency cell, separate cold network time, report distribution, failures, retries and peak RAM/disk. Publish raw evidence and coverage per target before calibrating blocking thresholds.

## Endurance and fault campaigns

Exercise 1,000 installs, 10,000 component operations, 1,000 updates, 10,000 devices, 1,000 simultaneous downloads, 10,000 interruptions, one billion events, 1 TB migration, 100 GB disconnected bundle and a 90-day mixed fleet. Compare event high-water marks, effect receipts, process inventory and protected file hashes after each recovery.

| Faults | Observable pass condition |
|---|---|
| Power loss at install or migration boundaries, network loss at 99%, disk full | Resume verified work or preserve prior authority without partial activation |
| Corrupt artifact, invalid signature, stale metadata, revoked publisher, wrong architecture, incomplete bundle | Reject before execution and explain remediation |
| Delta failure, startup crash loop, failed rollback, corrupt backup | Bound attempts, verify full fallback where eligible and isolate unsafe recovery |
| Windows file locks, missing privileges, channel switch | Defer to the owner and replan without elevation or downgrade |
| Busy runner, leader change, database failover, long offline interval | Fence, reconcile and reauthorize before new work |

Block qualification on any lost committed data, untrusted execution, preventable duplicate effect, unauthorized deletion, orphan process, unrequested download or unapproved budget overrun. Record explicit unsupported combinations and missing evidence.
