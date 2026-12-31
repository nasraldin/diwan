# DIW-949 spike: the node with Temporal and PostgreSQL on three systems

Can Temporal run inside the node's own process on a personal installation, against a PostgreSQL the node manages, on macOS, Linux and Windows, or must it run as a second local program ([ADR-0026](../../docs/adr/0026-replaceable-engines.md) point 6)? Task and acceptance cases: [migration plan, DIW-949](../../docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-949-spike-the-node-with-temporal-and-postgresql-on-three-systems). Spike code: nothing here is product code.

## Result

This is a historical measurement archive. The [original implementation](https://github.com/nasraldin/diwan/blob/b8694827572393f2eb5c5f1d05147aec0ee2b7be/spikes/node-temporal/README.md) exercised embedded and separate processes. No active build, dependency or production default follows from those results. [ADR-0062](../../docs/adr/0062-clean-cutover.md) governs new work.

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

## Not run, and why

- **x64.** Every guest was arm64 (the e2e images); the owner's x64 machines on Proxmox will run it (DIW-1010).
- **Enough repetitions for averages.** Two to five runs per system and mode on a shared host; the tables are single runs, not averages.
- **A physical machine per system.** All three ran in VMs.
- **Upgrade of Temporal's schema across server versions**: one version only.
