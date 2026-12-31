# Extension qualification

[ADR-0041](../adr/0041-extensions.md) · [Tool boundary](tooling.md) · [Resource budgets](performance.md)

## Narrow beta observation

Linux x64, Go 1.27.5, revision `9a710ed`. From `node`, `go test -count=1 ./internal/mcp` passed in 0.031 s. The pre-publication repeat passed in 0.035 s with the same count and bytes in the overlay. This package time is independent of the following temporary overlay measurement. A fixed owner with step-up listed 42 visible tools, 14,262 bytes as a JSON array. No retained raw samples. Reproduce in a temporary package mcp test using context, encoding/json, sort, testing and time.

```go
func TestListEncode(t *testing.T) {
    now := fixedNow()
    s := at(now, ownerSession(now, true))
    ctx := context.Background()
    for run := 0; run < 3; run++ {
        var samples []time.Duration
        for i := -50; i < 1000; i++ {
            start := time.Now()
            items := s.listed(ctx)
            buf, err := json.Marshal(items)
            elapsed := time.Since(start)
            if err != nil { t.Fatal(err) }
            if i >= 0 { samples = append(samples, elapsed) }
            if i == 999 { t.Log(len(items), len(buf)) }
        }
        sort.Slice(samples, func(i,j int) bool { return samples[i] < samples[j] })
        t.Log(samples[499], samples[949])
    }
}
```

| Serial run | p50 ms | p95 ms |
|---|---|---|
| 1 | 0.230666 | 0.905481 |
| 2 | 0.228464 | 0.862266 |
| 3 | 0.233981 | 0.820734 |
| Repeat 1 | 0.209966 | 0.650407 |
| Repeat 2 | 0.206570 | 0.656918 |
| Repeat 3 | 0.208814 | 0.647198 |

List and encode only. Excludes transport, envelope, inference, tool execution and concurrency. At roughly 340 bytes each, 100 / 1,000 / 10,000 / 100,000 definitions imply approximately 34 KB / 340 KB / 3.4 MB / 34 MB. Linear size illustration only. Actual schemas and token counts vary.

![Qualification workloads](visuals/ext-load.svg)

## Proposed local p95 budgets

| Operation and measurement boundary | Below ms |
|---|---:|
| Indexed tool ID lookup | 1 |
| Local permission decision excluding human wait | 2 |
| Metadata search over 10,000 tools | 10 |
| Task selection through bounded schema shortlist | 20 |
| Indexed skill metadata read | 1 |
| Cached skill activation to ready | 10 |
| Warm WASM no-op call | 20 |
| Cold WASM component activation to ready | 100 |
| First extension metadata page | 50 |
| Broker dispatch overhead excluding tool work | 5 |
| Cached widget to first usable frame | 50 |
| Disable dormant extension to effective denial | 20 |

These are proposed thresholds. Publish independent end-to-end measurements including queues, I/O, process creation, authentication, tool and UI time. Pin revision, machine, OS, architecture, power mode, profile, data seed, payload distribution and cache state. Compare disabled, installed dormant and active cohorts. Use three fresh runs per condition with at least 1,000 measured operations each, discard 50 warmups for warm cases only. Reset cold state per sample. Archive raw durations, errors, p50/p95/p99, peak and retained memory, CPU, bytes and handles. Report misses individually without averaging away regressions.

## Scale and resilience

- Sweep 100 to 100,000 registered tools, 10,000 skills, 1,000 plugins and 1,000 registered MCP servers. Activate 100 servers and drive 500 concurrent calls over one million invocations. Measure fairness, queue bounds, backpressure, cancellation latency and UI responsiveness under simultaneous projects.
- Run 10,000 install/remove cycles and 10,000 hot reloads. Interrupt migration and rollback. Inject malformed results, permission revocation, expired credentials, server crashes, slow readers, disk pressure, network loss after commit and dependency removal. Verify zero duplicate effects, unauthorized dispatches, leaked secrets and orphan processes, watchers, sockets or reservations.
- Compare idle startup, refresh, shutdown and matched idle windows at days 1, 7, 30 and 90. Apply platform budgets, flag persistent growth even within thresholds and block release on unbounded retention. Attribute shared feeds separately. Run essential deterministic fixtures in CI, scale and endurance on dedicated runners. Missing evidence stays unqualified.
- Compare Wasmtime/WASI Component Model against an isolated process with equivalent no-op, parsing and cancellation workloads on macOS, Windows and Linux. Measure binary and installed size delta, cold startup, resident and peak memory, warm throughput, host-call overhead, denied imports, timeout and teardown. Record Lite without the host. Require resource and security gates before selecting a default implementation.
