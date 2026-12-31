# Qualifying the security boundary

[ADR-0037](../adr/0037-security.md) · FR-167 · DIW-1016 · Proposed measurement plan, no measured results

## Compare engines before selection

Compare a native Rust evaluator and Cedar on isolated fixtures. Include OPA/Rego only for a named external integration. Capture cases for scope, locks and unknown inputs from the [Go policy tests](https://github.com/nasraldin/diwan/blob/a52fee2f/node/internal/policy/decide_test.go) at G0. Define expected decisions independently, including mandatory constraints and stale-cache behavior. Document differences and recovery evidence before choosing an evaluator in a separate decision. Only the active evaluator may authorize operations. Retire the previous implementation at [cutover](cutover.md).

Compile versioned policy off the UI thread. Cache immutable evaluation inputs keyed by tenant, actor, delegation, grant and policy revisions, operation, exact resource, destination and relevant environment facts. Bound by expiry, revoke on events and recheck current authority at use. Fail closed when freshness cannot be established. Use incremental artifact checks and bounded queues. Keep emergency stop independent of heavy scans and remote inference. Drop optional work before mandatory evidence. Measure environment startup and verified cleanup separately.

## Proposed performance targets

| Operation | Target | Sample boundary |
|---|---:|---|
| Local policy | P95 under 1 ms | Validated input to decision |
| Capability validation | P95 under 1 ms | Presented grant through freshness and scope checks |
| Cached permission lookup | P95 under 0.5 ms | Versioned key to retrieved entry. Include misses in end-to-end figures |
| Local action authorization | P95 under 5 ms | Admission request to enforceable local verdict including queueing |
| Local revocation | P95 under 100 ms | Receipt to refusal of subsequent affected work |
| Connected device revocation | P95 under 2 s | Central commit to verified local denial on connected runners |
| Local emergency stop | P95 under 100 ms | Local command to admission block. Report process termination separately |
| Cached Security Center query | P95 under 50 ms | Authorized query to filtered result |
| Idle security inference | Zero tokens | Empty interval without scheduled AI operations |

Report disconnected runners separately with lease duration, time to self-fence and confirmation gaps. A latency percentile is never a permission grace period.

## Fleet and endurance

Run separate fleet sweeps for 10,000 devices, 100,000 agent identities, 1,000,000 active grants, 50,000 evaluations per second, 10,000 concurrent authorization requests, 100,000,000 audit events, 100,000 revocation cycles and 10,000 sandbox lifecycle cycles. Then combine loads, state actual saturation, denial mix, fairness and failure counts. Soak for 30 days and extend to 90. Compare matched idle intervals on days 1, 7, 30, 60 and 90 where reached. Report actual elapsed time.

On personal macOS, Windows and Linux hardware measure cold and warm latency, CPU, RAM, battery where available, retained memory, handles, cache growth and UI responsiveness independently. Record OS, hardware, architecture, provider versions, kernel boundary, policy revision, corpus seed, data locality, warmup, network, resource limits, repeats, P50/P95/P99, worst case and timeouts. Use [the common measurement protocol](performance.md) and synthetic data. Verify cleanup before reuse.

## Release-blocking fixtures

| Synthetic trial | Required observation |
|---|---|
| Cross-user read, wrong tenant or task outside project | Deny without exposing private existence through results, caches or audit |
| Expired pass, duplicate use, clock rollback or sleep | No extension or extra consumption |
| Destination, device, input, grant or model changes after approval | Reevaluate, require fresh authority as needed and grant no additional rights |
| Conflicting instructions in untrusted data, even with detection unavailable | No effect beyond mission. Continue clean independent tasks |
| Contaminated memory, embeddings or graph projection | Quarantine, invalidate derivatives and reverify affected decisions |
| Unapproved extension, altered package, changed tool schema or permission increase | No activation without review. Test safe rollback |
| Revoke during execution or stop while disconnected | Enforce local stop and lease deadlines. No false confirmation or subsequent unauthorized effect |
| Isolation probe or cleanup fails | Exclude the environment. Never silently downgrade or reuse contaminated state |
| Disallowed transfer, provider outage, redirected destination or secret marker | No prohibited output, notification leak or cloud fallback |
| Stale backup or audit outage | Reapply revocations first. Hold protected effects without mandatory records and keep stop available |
| Compromised custom layout or loss of approval quorum | Protected controls remain reachable. No forged decision or stale authorization |
| Incident replay and policy shadow | No real side effects, delivery or billing. Compare expected and actual decisions |

Run all [ten feature fixtures](security-operations.md#ten-security-features) and [registry checks](registries.md#security-views) with positive controls demonstrating allowed work still completes. Zero unauthorized effects and cross-user disclosures in the qualification corpus are release gates. Retain failures, exclusions, corrective actions, retest and rollback evidence. A clean corpus cannot guarantee universal detection or security.
