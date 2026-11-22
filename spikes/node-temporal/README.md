# DIW-949 spike: the node with Temporal and PostgreSQL on three systems

Can Temporal run inside the node's own process on a personal installation, against a PostgreSQL the node manages, on macOS, Linux and Windows, or must it run as a second local program ([ADR-0026](../../docs/adr/0026-replaceable-engines.md) point 6)? Task and acceptance cases: [migration plan, DIW-949](../../docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-949-spike-the-node-with-temporal-and-postgresql-on-three-systems). Spike code: nothing here is product code.

## Result

**It runs inside the node on all three systems.** On macOS, Ubuntu and Windows 11, in fresh virtual machines made from the e2e images, a Go program started the Temporal server as a library against the PostgreSQL it manages, started a workflow with a 30-second timer, was killed with no clean shutdown while the timer ran, was started again, and the workflow completed: the timer fired after the restart and the second activity ran after it. The same test with Temporal as a separate program also passed everywhere (one of its five Windows runs failed to start; see *Measurements*). After a clean stop no process of the node remained, on any system.

**Recommendation: Temporal runs inside the node's process on a personal installation** (ADR-0026 point 6: the "inside" branch; the fallback is not needed). On every system it is one program less to install, start, supervise and stop, for about the same memory and a smaller total download (one 101–105 MB binary against 20–21 MB + 100–104 MB). The node must still treat Temporal's code as heavy: it is most of the binary (the node without it is 21 MB), and on Windows on Arm everything waits on the emulated PostgreSQL. For DIW-968 and DIW-969:

1. **PostgreSQL outlives a crash of the node and is adopted on restart**: it is started with `pg_ctl`, not as a child that dies with the node, and a node that starts while it runs uses it (every restart above adopted it). So a node crash does not mean a database crash recovery.
2. **Temporal's schema is applied by the node itself** from the schema files embedded in the server module (`go.temporal.io/server/schema`, `tools/sql`), on every start, doing nothing that is already done. No `temporal-sql-tool` is shipped. Note: `tools/sql.DoCreateDatabase` overwrites the configuration it is given (found here; the spike passes it a copy).
3. **Connection pools sized for one machine**: 10 connections per store, 2 idle. Every PostgreSQL connection is a process (22 processes at idle here, 20–21 of them PostgreSQL).
4. **Temporal's dependencies become the node's.** Embedding the server puts both in one module graph. On 22 November 2026 the Temporal server 1.32.2 (the latest release, and the newest pre-release v1.33.0-168.0 too) does not build with OpenTelemetry 1.47, which fixes GHSA-q7gw-24fr-5p69, so this spike stays on OpenTelemetry 1.45 and the repository's osv-scanner reports the advisory (govulncheck: the code does not call it). DIW-968 must pick a Temporal release whose shared dependencies are current, and expect Temporal to hold some back now and then.
5. **Windows on Arm**: PostgreSQL has no Arm64 build for Windows and runs its x64 build under emulation, as the desktop does today (DIW-888). It is the slowest system by far (below); the measurement should be repeated when a native build exists.

## Measurements

Each system and mode was measured four times as the code changed (lint fixes, then review fixes; Windows's separate-program mode seven times), each in a fresh VM; one round ran while this session's own builds loaded the host (load average above 200) and is not used. The tables are the last round, with the code as committed and the host quiet cloned from the e2e images on the owner's MacBook Pro (Apple M1 Max, 10 cores, 64 GB, macOS 27.2.1 (26B131)), on 22 November 2026. The host was in use (a browser, Transmission, Spotlight indexing) and the CI runner VMs were running idle, so timings carry that noise. Guests: 6 virtual processors and 12 GB each (QEMU with HVF for Ubuntu and Windows, Tart for macOS); everything arm64. Release builds (`-trimpath -ldflags="-s -w"`, `CGO_ENABLED=0`), cross-compiled on the host. Temporal server 1.32.2, Go SDK 1.50.0, PostgreSQL 18.7.0 (zonky's builds; the same major as the desktop's). Reports: `results/<system>-<mode>.json`, guest details `results/<system>-machine.txt`, run logs `results/vms*.log`.

Between runs the numbers moved by this much: Windows cold start 18–34 s and restart after the kill 1.8–5.0 s inside the node; cold start 1.2–3.2 s on macOS and Linux; the 200 workflows 7–19 s on macOS and Linux. **Two things are not explained:** one of the five Windows runs of the separate-program mode failed with the node exiting before it was ready (its VM and log were deleted with it; the probe now keeps the log's end in its report, and four later runs passed), and one Windows run of that mode read a 5,512 MB peak under load against 860 MB in another, which may be a process-id reuse in the sampler or the working set; neither touches the embedded mode recommended here.

| | macOS 26.6.2 (25G83) | Ubuntu 24.04.5, kernel 6.8.0-147 | Windows 11 Pro 26300 (Arm64) |
|---|---|---|---|
| **Temporal inside the node** | | | |
| Binary | 105 MB | 101 MB | 102 MB |
| Cold start (cluster created, Temporal's schema applied, worker polling) | 2.6 s | 3.2 s | 18.8 s |
| Restart after the kill (PostgreSQL adopted) | 0.37 s | 0.32 s | 1.83 s |
| Memory at idle: resident, summed over processes | 311 MB | 408 MB | 689 MB |
| Memory at idle: proportional (shared pages counted once, Linux only) | — | 185 MB | — |
| Memory under load (200 workflows with a 5 s timer at once): resident peak | 453 MB | 553 MB | 866 MB |
| …proportional peak | — | 280 MB | — |
| The 200 workflows took | 8.5 s | 19.2 s | 45.2 s |
| Processes (node + PostgreSQL) | 20 | 21 | 22 |
| Clean stop | 2.2 s | 1.5 s | 2.7 s |
| **Temporal as a separate program** | | | |
| Binaries (node without Temporal + temporald) | 21 + 104 MB | 20 + 101 MB | 21 + 102 MB |
| Cold start | 2.2 s | 1.3 s | 19.3 s |
| Restart of the node after the kill (PostgreSQL and temporald adopted) | 0.11 s | 0.10 s | 0.26 s |
| Memory at idle: resident | 356 MB | 434 MB | 638 MB |
| …proportional (Linux) | — | 209 MB | — |
| Under load: resident peak | 518 MB | 560 MB | 853 MB |
| …proportional peak | — | 330 MB | — |
| The 200 workflows took | 11.4 s | 8.9 s | 34.3 s |
| Processes | 22 | 22 | 21 |
| Clean stop | 1.8 s | 1.6 s | 3.7 s |
| **Both modes** | | | |
| Workflow completed after the kill, timer fired after the restart, second activity after the restart | yes | yes | yes |
| Processes left after a clean stop | none | none | none |

How it was measured: `probe` (in each VM) starts the node and times it from the process starting to the node's ready file (written once the worker polls). Idle: 15 s after the start, ten readings over 10 s; resident size by gopsutil (RSS on macOS and Linux, working set on Windows) summed over the node, the postmaster and its children, and temporald; on Linux also PSS from `/proc/<pid>/smaps_rollup`. The resident sum counts PostgreSQL's shared memory once per process, so it overstates; the Linux PSS shows by how much. The kill: `Process.Kill` (SIGKILL; `TerminateProcess` on Windows) 2 s after the workflow's `TimerStarted` event. Load: readings every 250 ms while 200 workflows run. Clean stop: the node's stop file, then a check that none of the process ids it had remain.

The restart is faster with a separate program because the node then only reconnects: Temporal is already running. That is the one thing the separate program buys. In exchange it is one more program to start, supervise, upgrade and stop; and on Windows the two were within a few seconds in the last runs (35.4 s against 37.9 s), after 83 s against 35 s in the first.

## How to rerun

```sh
cd spikes/node-temporal
go test ./... && go build -o .build/ ./cmd/...
# on this machine (macOS or Linux):
.build/probe --bin .build --work /tmp/nt --timer 30s --load 200
.build/probe --bin .build --work /tmp/nt-ext --mode external
# in fresh VMs of each system (the e2e images of `pnpm e2e`; see scripts/e2e):
node vm.mjs                # or: node vm.mjs linux | macos | windows
```

`vm.mjs` cross-compiles the programs, downloads the PostgreSQL archive once (the guest checks its SHA-256 again), copies both in, runs the probe in each mode, writes `results/`, and deletes the VM. `PROBE_ARGS` changes the probe's flags; `E2E_KEEP=1` keeps the VM.

The programs: `node` (PostgreSQL, Temporal inside, the worker), `nodeworker` (the same without Temporal: the separate-program mode), `temporald` (Temporal alone), `probe` (the test). PostgreSQL listens on 127.0.0.1 only with SCRAM authentication and a random password in a file only the node's user can read; Temporal's services bind 127.0.0.1.

## Not run, and why

- **x64.** Every guest was arm64 (the e2e images); the owner's x64 machines on Proxmox will run it (DIW-1010).
- **Enough repetitions for averages.** Two to five runs per system and mode on a shared host; the tables are single runs, not averages.
- **A physical machine per system.** All three ran in VMs.
- **Upgrade of Temporal's schema across server versions**: one version only.
