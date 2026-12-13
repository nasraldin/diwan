# DIW-951 spike: Neo4j on a laptop

What does Neo4j Community Edition cost on a 16 GB machine as a program the node manages, how fast does it start on demand, what does it do at its memory limit, and what happens on an edition change ([ADR-0026](../../docs/adr/0026-replaceable-engines.md) points 10–11 and its consequences)? Task and acceptance cases: [migration plan, DIW-951](../../docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-951-spike-neo4j-on-a-laptop). Spike code: nothing here is product code. The licence terms are recorded separately, with no conclusion: [LICENCE-RECORD.md](LICENCE-RECORD.md).

## Result

On a fresh Ubuntu 24.04 VM with 16 GB and 8 processors, Neo4j Community 2026.10.2 on Java 21 ran as a managed program with fixed limits at every size tried. A rebuild of the sample project graph from 1,000,000 events (414,989 nodes, 1,546,663 relationships) took 19–21 s **whatever the memory size**, from 512 MB of heap up (18.9–20.5 s in the run kept as evidence; up to 26 s, and once 38 s, in earlier runs on the same host), and the impact query answered in 2–4 ms (median). Memory at idle is set almost entirely by the configured heap, because Neo4j's default `-XX:+AlwaysPreTouch` commits it at start, plus a constant 171–185 MB for a launcher JVM. Started on demand, it answers its first query 6.3–8.6 s after it is started (a few starts took 14–18 s on the busy host).

**Recommendations, for DIW-985 (managed services), the Resources tool and the graph's interface:**

1. **Default size: the smallest profile measured, 512 MB heap and 256 MB page cache, on a 16 GB machine**, and size it from the machine, as the owner asked (22 November 2026): a graph budget of about 1/16 of the memory, never under 512 MB heap, raised only when the store outgrows the page cache. At 1 million events the smallest profile rebuilt as fast as 4 GB of heap; more memory bought nothing measurable at these sizes. On 16 GB the graph then uses about 1 GB at idle with Neo4j's own defaults, about 6 % of the machine.
2. **Turn off `AlwaysPreTouch` and start the server JVM directly** (not through `bin/neo4j`'s launcher JVM). Measured: without pre-touch the 1 GB-heap profile idled at 928 MB against 1,514 MB with it; the launcher JVM is 171–185 MB every time.
3. **Give the operating-system limit room above heap plus page cache.** Neo4j reads a cgroup limit as the machine's memory: with heap plus page cache above it, it refuses to start (exit 3, "Invalid memory configuration - exceeds physical memory"); with 512 MB + 256 MB under a 900 MB limit, the kernel killed it during a rebuild (exit 137, `Memory cgroup out of memory`). The launcher and server measured 1,187–1,245 MB together at the peak of a 1 M rebuild with that configuration, of which 171–185 MB is the launcher, so the limit should be at least heap + page cache + 600 MB.
4. **How the node should react at the limit:**
   - `Neo.TransientError.General.MemoryPoolOutOfMemoryError` (one transaction above `dbms.memory.transaction.total.max`): Neo4j refuses the transaction and stays up. The Go driver treats it as transient and retries it for its full 30 s before giving up, and a retry of the same transaction fails the same way. The projection should treat it as permanent for that batch: halve the batch and go on, with no driver retry.
   - Killed by the system, or any exit: mark the graph stale (work continues on the record alone, ADR-0026 point 8), restart with backoff, and resume the rebuild from the last applied event; every write is a `MERGE`, so re-applying is harmless. Measured: restarted and answering 6.8–8.4 s after the kill, and the rebuild then completed.
   - **A kill during the first rebuild can leave a constraint's index without its constraint** (measured: after the restart `CREATE CONSTRAINT file_path IF NOT EXISTS` failed with `Neo.ClientError.Schema.IndexWithNameAlreadyExists`). The projection must repair it: drop the index of that name and create the constraint again, as [`internal/projection`](internal/projection/projection.go) now does.
   - Refuses to start because the limit is too small: lower the profile to fit and say so in Resources; do not retry the same configuration.
5. **Start on demand is practical for a personal installation** at about 7 s to the first answer; a stop takes 10.2–10.9 s every time, so the node should stop it in the background.
6. **Edition change:** not run, by the owner's decision (Community only; see below). The fallback the plan names is measured instead: rebuilding from the event log took 18.9–20.5 s for 1,000,000 events (111 MB of log) and 3.7–5.8 s for 100,000 (11 MB) in the run kept as evidence, so a licence that ends costs a rebuild of that order, and no operational data either way.

## Measurements

Machine: a QEMU VM (HVF) with 8 virtual processors and 16 GB (16,729,264,128 bytes), Ubuntu 24.04.5 LTS, kernel 6.8.0-147, arm64, 61 GB disk; on the owner's MacBook Pro (Apple M1 Max, 10 cores, 64 GB, macOS 27.2.1 (26B131)), 22 November 2026, with the owner's desktop apps and idle CI runner VMs running on the host (timings carry that noise). Neo4j Community 2026.10.2 (tarball), Eclipse Temurin JRE 21.0.11+10. Measured four times as the code changed (lint fixes, then review fixes); one round ran while this session's own builds loaded the host and is not used. The last round, with the code as committed and the host quiet, is kept as evidence and is what the tables show; the limit cases are from the round before it, with the same code. Reports [`results/linux-16gb.json`](results/linux-16gb.json) (profiles) and [`results/linux-16gb-limits.json`](results/linux-16gb-limits.json) (limits), guest details [`results/linux-machine.txt`](results/linux-machine.txt).

The sample graph: a synthetic project written as an event log ([`internal/eventlog`](internal/eventlog), the same seed every time): tasks, people, dependencies, agent runs, files touched, commits, decisions and documents, about one task per 60 events. The rebuild ([`internal/projection`](internal/projection)) creates uniqueness constraints, then applies 5,000 events per transaction with one `UNWIND … MERGE` per event type.

| Profile: heap / page cache / transactions | 512m / 256m / 256m | 1g / 512m / 512m | 2g / 1g / 1g | 4g / 2g / 2g | 1g / 512m / 512m, no pre-touch |
|---|---|---|---|---|---|
| First start, empty store | 6.5 s | 6.7 s | 7.1 s | 7.5 s | 7.8 s |
| Memory at idle, empty (launcher + server JVM) | 984 MB (174 + 811) | 1,514 MB (174 + 1,339) | 2,552 MB (171 + 2,381) | 4,657 MB (175 + 4,482) | 928 MB (174 + 755) |
| Rebuild, 100,000 events (41,452 nodes, 154,142 relationships) | 3.9 s | 5.1 s | 3.7 s | 5.8 s | 4.2 s |
| Rebuild, 1,000,000 events (414,989 nodes, 1,546,663 relationships) | 19.4 s | 20.5 s | 18.9 s | 19.6 s | 19.0 s |
| Peak memory during the 1 M rebuild | 1,205 MB | 1,759 MB | 2,792 MB | 4,899 MB | 1,469 MB |
| Memory at idle with the 1 M graph | 1,242 MB | 1,786 MB | 2,830 MB | 4,938 MB | 1,513 MB |
| Impact query, 1 M graph, median / 95th percentile | 2.4 / 3.9 ms | 2.3 / 4.9 ms | 2.2 / 4.0 ms | 2.1 / 4.0 ms | 2.1 / 4.1 ms |
| Start on demand, 1 M graph: first query answered (three starts) | 7.0, 6.5, 6.3 s | 6.9, 6.9, 7.2 s | 7.4, 14.5, 7.2 s | 7.5, 6.6, 8.6 s | 7.2, 6.7, 7.0 s |
| …first impact query answered | 7.5, 7.2, 6.9 s | 7.5, 7.5, 7.9 s | 8.3, 15.3, 7.8 s | 8.0, 7.2, 9.8 s | 7.7, 7.3, 7.5 s |
| Stop | 10.3 s | 10.3 s | 10.4 s | 10.4 s | 10.3 s |

Disk: the store is 527 MB after 100,000 events and 636 MB after 1,000,000 (Neo4j preallocates); the unpacked installation is 258 MB (Neo4j) + 157 MB (Java runtime). Memory is the resident size of the launcher and the server JVM, read by gopsutil every 500 ms (peak) or once after 10–20 s of idle.

### At the limits

| Case | What Neo4j did | Server after |
|---|---|---|
| One transaction (200,000 events) above `dbms.memory.transaction.total.max=128m` | Refused: `Neo.TransientError.General.MemoryPoolOutOfMemoryError` ("The allocation of an extra 2.0 MiB would use more than the limit 128.0 MiB"); the driver retried 5 times over 30 s, then gave up (36 s in all) | Up, answering |
| One read collecting every run–file pair above the same limit | Refused, same error, same retries (33 s) | Up, answering |
| systemd `MemoryMax=900M`, heap 512m + page cache 512m | Did not start: exit 3, "Invalid memory configuration - exceeds physical memory" | Not running |
| systemd `MemoryMax=900M`, heap 512m + page cache 256m, rebuild of 1 M events | Killed by the kernel after 41–69 s in four runs (`Memory cgroup out of memory: Killed process … (java)`, exit 137) | Restarted without the limit and answering in 6.8–8.4 s. In two runs the resumed rebuild then failed on `Neo.ClientError.Schema.IndexWithNameAlreadyExists` (the kill had left `file_path`'s index without its constraint); with the repair in the projection, the two runs since resumed to completion (restarted in 8.4 s and 6.8 s). |

## The edition change: not run

The acceptance case "whether a store written under the commercial edition opens under the Community edition" needs the Enterprise Edition to write the store, which means accepting Neo4j's commercial or evaluation terms. The owner decided on 22 November 2026 to build on the open-source edition only, so it was not run; per the plan, the time to rebuild from an event log of stated size is measured instead (above). Every profile and size is a rebuild from the log, so the graph can be thrown away at any time.

## How to rerun

```sh
cd spikes/graph-footprint
go build -o .build/ ./cmd/footprint
.build/footprint --work /tmp/gf --sizes 100000,1000000      # here (macOS or Linux, arm64)
node vm.mjs                                                 # in a fresh 16 GB Ubuntu VM (scripts/e2e)
FOOTPRINT_REPORT=linux-16gb-limits FOOTPRINT_ARGS="--limits-only --sizes 1000000" node vm.mjs
```

Flags: `--profiles name=heap/pagecache/transactions[/nopretouch],…`, `--sizes`, `--batch`, `--limits`, `--limits-only`. Supply positive event counts separated by commas, a positive batch size, and unique profile names. Each profile needs all three memory sizes. The command rejects malformed profiles before downloading archives or producing a report. The archives are downloaded once and checked against the SHA-256 their publishers list ([`internal/neo/install.go`](internal/neo/install.go)). The operating-system limit cases need Linux with systemd and `sudo` (the e2e image has both). Neo4j is configured with Bolt on 127.0.0.1 only, HTTP and the browser interface off, usage reports off, and a password made on the machine.

## Not run, and why

- **The edition change** (above).
- **x64, macOS and Windows.** One arm64 Linux VM, as the plan asks for one 16 GB machine; other systems and x64 are part of DIW-1010. The node's own Neo4j supervision on Windows (no `SIGTERM`) is DIW-985's.
- **Larger graphs** than 1,000,000 events, and more than one run per case.
- **Passing the password without the process list**: `neo4j-admin dbms set-initial-password` takes it as an argument, so it is visible while that short command runs; the product needs another way (DIW-985).
