# Communication qualification

[ADR-0042](../adr/0042-communication.md) · [Gates](delivery.md#communication-evidence-across-gates) · [Offline calculators](visuals/README.md#try-the-network-examples)

## Beta evidence

Code inspection at `684c9d8`. Reproduce these observations with deterministic regression fixtures before replacing paths. No load test results are claimed.

| Evidence | Observed behavior | Acceptance for the target |
|---|---|---|
| [Events schema](../../proto/app/events/v1/events.proto), [desktop stream](../../packages/api-client/src/desktop/event-stream.ts) | Connect server stream, global sequence, jittered reconnect. A malformed event returns early and a later event or caught-up marker can advance the cursor | Feed valid 10, malformed required 11, valid 12, caught-up 12. Retain durable position 10 until replay or scoped snapshot restores continuity. Never acknowledge 12 across the gap |
| [Follower](../../node/internal/events/follow.go), [session checks](../../node/internal/api/events.go) | Pages of 500, 15-second quiet heartbeat. Event traffic resets the quiet timer. Explicit revocation has a separate cancellation path. Expiry and idle checks tied to quiet beats may be delayed | Keep traffic continuous across expiry, idle lock and revocation separately. Enforce independent checks during replay, blocked writes and live delivery. Verify cessation and cleanup |
| [Runner channel](../../node/internal/runner/channel/types.go), [connection](../../node/internal/runner/connection/connection.go), [outbox](../../node/internal/runner/outbox/doc.go) | Outbound WebSocket, 15-second heartbeat, 60-second offline window, reconnect jitter and per-run durable events until acknowledged | Exercise all profiles, lost acknowledgements, late generations, device revocation and a torn final write. Preserve confirmed events |
| [DIW-1017](performance.md#run-history-evidence) | Repeated processing grows with retained history | Compare scoped deltas and bounded rendering over growing history. Report merge time separately from visible paint |

## Twelve proposed p95 budgets

| Boundary | Below |
|---|---:|
| In-process command dispatch | 0.1 ms |
| Local IPC round trip | 1 ms |
| Local event delivery | 2 ms |
| Message routing | 1 ms |
| Subscription matching | 2 ms |
| Local permission check | 2 ms |
| API processing overhead | 5 ms |
| LAN command round trip | 10 ms |
| Critical event dispatch | 10 ms |
| Active UI update to visible frame | 50 ms |
| Warm reconnect after restored reachability | 2 s |
| Fleet recovery of 10,000 devices with staggered admission | 60 s |

Calibrate on reference hardware. For fleet recovery measure time to the last eligible resumption per trial and publish completion fraction, p95 across trials and worst case. Report network delay, queue, validation, storage, broker, rendering and end-to-end costs separately. Use synchronized clocks or a single monotonic observer. Count failures and timeouts. A batch timer is a ceiling for eligible low-priority data. Foreground interactions and urgent events need earlier flushes to meet their budgets.

## Test matrix

| Cohort | Target and evidence |
|---|---|
| Directory | 100,000 registered users and 100,000 agent identities, authorized discovery and memory at startup |
| Concurrency | 10,000 connected devices and 1,000 active agents, including many agents per runner |
| Fan-out | 100,000 events/s and 100,000 subscription filters. Publish payload sizes, matching ratios, sustained duration, lag and delivered bytes |
| History | One billion events. Compare cold snapshot, replay, expired cursor and steady-state paint |
| Recovery | 100,000 reconnect cycles and 10,000 network interruptions. Include simultaneous server return and rolling failures |
| Transfers | 500 concurrent transfers and a separate 100 GB file. Verify progress, control latency, integrity and resume at 93% |
| Endurance | 90 days with matched idle windows at days 1, 7, 30 and 90. Track RSS, CPU, handles, subscriptions, queue age, retained buffers and tail drift |

Run independent cohorts first, then disclose the combined workload and server topology. Do not imply one desktop meets every maximum at once. Record commit, fixture seed, reference machines, OS, transport, proxy, profile, warmups, repetitions, p50/p95/p99, maxima, raw samples and errors. Compare direct, IPC, Connect, runner WebSocket, gRPC and HTTP/3 where equivalent. Compare local outbox and distributed broker paths under matched durability. Include idle cost and deployment footprint. Qualify macOS, Linux and Windows.

Sweep latency 1–2,000 ms, 0–20% packet loss and bandwidth 64 Kbps–10 Gbps. Test Wi-Fi changes, Wi-Fi to mobile data, sleep/wake, server restart, leader failure, certificate and session expiry, permission changes mid-stream, proxy rejection, uncertain writes and large transfer interruptions. Use disposable isolated fixtures. Run deterministic smoke cases in CI, then dedicated scale and endurance campaigns.

## Release gates

Zero unauthorized actions, lost acknowledged durable events, duplicated effects where deduplication is enforceable, orphan connections and unbounded memory or queue growth. Hold uncertain effects. Verify unrelated clients progress under a slow reader and all resource caps hold. Investigate sustained drift under the [performance gates](performance.md). Record missing evidence as unqualified.

## Calculator assumptions

At 1,000 devices, 20% active and 120-second idle pulses, daily sends fall from 5,760,000 at fixed 15 seconds to 1,728,000. Compute devices × 86,400 × (active fraction / 15 + idle fraction / idle interval). Exclude responses and network overhead. At 500 agents × 10 events/s × 500 bytes the raw rate is 2.5 MB/s. A 2% selection sends 50 KB/s to one viewer before compression, framing and mandatory control. These are illustrations only.
