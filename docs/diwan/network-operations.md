# Network profiles and operator experience

[Reliability target](../diwan/telemetry.md) · Keep bounded diagnostics private, reuse existing evidence and preserve independent mandatory audit.

[ADR-0042](../adr/0042-communication.md) · [Recovery policy](network-recovery.md) · [Try four offline examples](visuals/README.md#try-the-network-examples)

## Eight network profiles

Adaptive is the network default. Keep installation preset, performance profile, network profile, autonomy and access grants independent. Limits intersect. Choose a stricter safe bound when profiles disagree. These initial simulation settings require calibration.

| Profile | Active heartbeat s | Idle s | UI batch ms | Parallel transfers | Compression and intent |
|---|---:|---:|---:|---:|---|
| Adaptive | 15 | 120 | 100 | 4 | Dynamic, track connection and pressure |
| Local | — | — | 16 | 8 | Off, direct or IPC |
| LAN | 15 | 60 | 25 | 8 | Light, responsive parallel transfer |
| Balanced | 15 | 90 | 100 | 4 | Adaptive, stable connection |
| Low Bandwidth | 30 | 180 | 500 | 1 | High when beneficial, reduce optional updates |
| High Latency | 30 | 120 | 250 | 3 | Adaptive, reduce round trips |
| Metered | 30 | 180 | 1,000 | 1 | High when beneficial, defer optional downloads |
| Offline | — | — | — | 0 | Off, retain permitted drafts and local work |

Separate the preset's nominal idle setting from live state overrides. Initial Adaptive candidates are 5 seconds for critical execution, 15 active, 60 connected idle, 180 deep idle and 120 on battery saver. At suspension persist state, relinquish or expire rights and stop pulses. On disconnection use capped exponential backoff with jitter. Authenticate and reassess before resuming. Local liveness uses process supervision. Offline does not disable local UI updates.

Negotiate cadence and failure window together. Never use a 180-second interval with a 60-second failure threshold. Cap idle intervals below path timeouts. Renew leases, revalidate authority and check deadlines on separate clocks. Authenticated traffic can suppress redundant liveness frames. Critical control never waits for UI batching. Monitor RTT, loss, throughput, queue pressure, active tasks, battery, usage and metered cost. Smooth samples, use hysteresis and minimum dwell time, and expose the reason for each change.

## Ten operator features

| ID | Feature | Acceptance example |
|---|---|---|
| NET-X1 | Live Network Observatory | Show scoped latency, connections, bytes and five health signals. Distinguish a blocked agent from an offline runner |
| NET-X2 | Network Health Doctor | Separate DNS, proxy, TLS, reachability and authorization failures. Suggest bounded repairs without disabling verification |
| NET-X3 | Communication Time Machine | Reconstruct a task from permitted message IDs, receipts and ordered events. Never reissue an external effect |
| NET-X4 | Offline Continuity Center | Show eligible offline work, expiring leases, drafts, pending effects and sync conflicts after wake |
| NET-X5 | Adaptive Bandwidth Manager | Throttle background traffic by project, priority, device and cost. Demonstrate urgent control during upload |
| NET-X6 | Live Communication Graph | Show authorized message paths, dependencies and bottlenecks. Hide unauthorized peers and counts |
| NET-X7 | Network Chaos Simulator | Inject loss, latency, failure and recovery only in isolated fixtures without production credentials or effects |
| NET-X8 | API Permission Explorer | Explain effective rights by user, agent and device. Refresh after revocation without revealing hidden resources |
| NET-X9 | Smart Transfer Center | Change priority, pause and resume verified ranges. Show compression, bandwidth and estimated cost |
| NET-X10 | Connection Flight Recorder | Use a byte- and time-bounded diagnostic ring. Exclude secrets and private content by default. Test redacted export, expiry and reset |

[Self-healing communication](network-recovery.md#recovery-policy) is core behavior across all ten features. It does not require an open dashboard or model inference for routine monitoring. Human approval remains mandatory when policy requires it. Present state in English and Arabic with keyboard access and status text independent of color.

## CLI target

These are planned command surfaces, not a statement that the beta supports every command. Resolve the selected authority, require explicit target IDs for mutations and return typed errors and redacted receipts. Replay reads history without executing commands. Protect diagnostics and live probes by policy.

```sh
diwan server status
diwan server connect
diwan server disconnect
diwan devices list
diwan devices inspect
diwan devices revoke
diwan runners list
diwan runners health
diwan runners reconnect
diwan network status
diwan network diagnose
diwan network benchmark
diwan network connections
diwan events watch
diwan events replay
diwan events inspect
diwan sync status
diwan sync resume
diwan transfers list
```
