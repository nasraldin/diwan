# DIW-950 spike: generated clients and the event stream

Does one Protocol Buffers schema serve Go, TypeScript and Swift, including the live event stream, or must the stream stay on WebSocket ([ADR-0025](../../docs/adr/0025-schema-first-api.md) point 4)? Task and acceptance cases: [migration plan, DIW-950](../../docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-950-spike-generated-clients-and-the-event-stream). Spike code: nothing here is product code, and nothing is used outside this folder.

The harness reports a headless browser that exits before posting its result. A successful submission requires the result endpoint to answer with HTTP 204. The harness waits for each launcher to finish before it shuts down the servers. The CI integration also checks that the Go clients replay every event after a TLS stream stalls long enough to trigger the Connect client's watchdog.

## Result

**Every client receives every event exactly once, in order, across hundreds of dropped and stalled connections: Go (Connect and gRPC), TypeScript in Chrome, Firefox and Safari, TypeScript in a sandboxed Electron page through the main process, and Swift on the iOS simulator.** Plain `curl` with JSON calls the request–response method. A breaking change to the schema is refused by the check. No run had a gap, a repeat or an event out of order.

**Recommendation: keep the live event stream on Connect for every client** (ADR-0025 point 4 as written; the WebSocket fallback is not needed), with these four conditions carried into DIW-953 and DIW-959. Resuming lives in the messages (`after_sequence`, `caught_up`, `heartbeat`), not in the transport, so it held on every protocol tested.

1. **The server sends a heartbeat when the stream is quiet, and every client has a watchdog** (here 1 s and 3 s). Without them a stalled connection, one that neither delivers nor closes, is never noticed.
2. **Clients that own their HTTP/2 transport ping it**: Go (`http2.Transport` `ReadIdleTimeout`/`PingTimeout`) and the Electron main process (connect-node `pingIntervalMs`, `pingTimeoutMs`, `pingIdleConnection`). Without pings, a new stream after a stall goes onto the same dead HTTP/2 connection.
3. **The Swift client opens a new `URLSession` after a silence.** On HTTP/2 the longest outage went from 51.1 s to 5.5 s.
4. **Browsers cannot ping or choose their connection.** Chrome on HTTP/2 recovered by itself in 24.5–25.6 s; on HTTP/1.1, 5.1 s. That is the worst case the web client has after a black-holed connection; the desktop app is not affected, because its stream runs in the main process (condition 2). Firefox and Safari over HTTPS were not measured (see *Not run*).
5. **A hidden page is not a live client.** With the Mac's screen locked, Safari's page stopped resuming after the first broken connections (see *Cleartext* below); the web client must also reconnect on `visibilitychange` and `online`, from the last sequence number it has, which the stream supports as it is.

What the plan's fallback would have bought: WebSocket recovers as fast as HTTP/1.1 here only because each WebSocket has its own TCP connection, and it would need its own frames, resume logic and client code beside the generated clients. The measured difference is in the browser on HTTP/2 only, and is bounded (about 25 s in Chrome).

## What was built

| Part | Where |
|---|---|
| The schema: `GetStatus` (request–response) and `StreamEvents` (server streaming: replay from `after_sequence`, `caught_up`, then live, with `heartbeat`), mirroring `WS /v1/events` | [`proto/spike/events/v1/events.proto`](proto/spike/events/v1/events.proto) |
| Lint (buf `STANDARD`) and breaking-change rules (buf `FILE`) against a recorded baseline image | [`buf.yaml`](buf.yaml), [`baseline/events.binpb`](baseline/events.binpb) |
| Go, TypeScript and Swift generated with local, pinned plugins; committed; `./generate.sh --check` fails when stale | [`buf.gen.yaml`](buf.gen.yaml), [`generate.sh`](generate.sh), `gen/go`, `ts/src/gen`, `swift/Sources/EventClient/Generated` |
| The server (Connect handler: Connect protocol, gRPC and gRPC-Web; deny-by-default CORS; HTTP/1.1 and HTTP/2, cleartext or TLS; 127.0.0.1 only) | [`internal/server`](internal/server) |
| An in-memory append-only log and a feed that writes in bursts and quiet periods | [`internal/eventlog`](internal/eventlog) |
| A fault proxy that **resets** (RST) or **stalls** (stops forwarding, keeps the connection open) every connection after a random 1–4 s | [`internal/chaos`](internal/chaos) |
| The resuming client in Go, TypeScript and Swift: reconnect from the last sequence number, back off, watchdog | [`internal/client`](internal/client), [`ts/src/follow.ts`](ts/src/follow.ts), [`swift/Sources/EventClient/Follow.swift`](swift/Sources/EventClient/Follow.swift) |
| Browser page (posts what it received to the harness) | [`ts/web`](ts/web) |
| Electron: the stream in the main process (connect-node); each event passed over IPC to a page with `sandbox: true`, `contextIsolation: true`, no Node.js (the page reports `sandboxed page: true`) | [`ts/electron`](ts/electron) |
| iOS: an XCTest in the Swift package, run on the simulator by `xcodebuild` | [`swift/Tests`](swift/Tests) |
| The harness: runs the service, the proxy and every client; **checks each client's sequence numbers itself** (1 to the target, each once, in order) and counts a run only if the client lost the stream at least once and caught up at least once | [`cmd/spike`](cmd/spike) |

## Measurements

Machine for every run: the owner's MacBook Pro, Apple M1 Max, 10 cores, 64 GB, macOS 27.2.1 (26B131), on 22 November 2026, in use at the time (a browser, Transmission and Spotlight indexing were running, with idle CI runner VMs). Browsers: Chrome headless (`--headless=new`), Firefox headless, Safari (no headless mode), with their installed versions on that day; Electron 45.3.2; iOS 27.2 simulator (iPhone 17 device type), Xcode 27.2. All traffic on 127.0.0.1.

Each run: 500 events in the log before any client connects (the replay), then a live feed of one event every 10 ms for 1 s followed by 3 s of silence (only heartbeats), until each client has every event up to the target. Every proxied connection is broken after 1–4 s: 30 % stall (or 50 % where stated), the rest reset.

### Cleartext (HTTP/1.1, and HTTP/2 for gRPC): every client at once

`go run ./cmd/spike -label cleartext` — [`results/cleartext.log`](results/cleartext.log). Target 2,000 events, stalls held 20 s.

| Client | Protocol | Received | Gaps / repeats / out of order | Connections | Caught up | Silences | Longest gap |
|---|---|---|---|---|---|---|---|
| Go | Connect, `net/http` defaults (HTTP/1.1) | 2000/2000 | 0 / 0 / 0 | 20 | 20 | 4 | 4.8 s |
| Go | gRPC, HTTP/2 with pings | 2000/2000 | 0 / 0 / 0 | 22 | 22 | 3 | 4.1 s |
| Chrome 158 (headless) | Connect, HTTP/1.1 | 2000/2000 | 0 / 0 / 0 | 19 | 19 | 3 | 4.5 s |
| Firefox 160 (headless) | Connect, HTTP/1.1 | 2000/2000 | 0 / 0 / 0 | 18 | 18 | 8 | 5.1 s |
| Electron 45.3.2 (main → sandboxed page; the page reports `sandboxed page: true`) | Connect, HTTP/1.1 | 2000/2000 | 0 / 0 / 0 | 20 | 19 | 3 | 5.1 s |
| iOS 27.2 simulator | Connect, URLSession | 2000/2000 | 0 / 0 / 0 | 16 | 15 | 6 | 6.1 s |
| curl | Connect JSON, `GetStatus` | `{"latestSequence":"504"}` | — | — | — | — | — |
| Safari | Connect, HTTP/1.1 | timed out (see below) | — | — | — | — | — |

Proxy: 120 connections, 86 resets, 29 stalls.

**Safari.** In the first full run (02:12, the owner at the Mac) Safari received 2000/2000 with no gap or repeat, across 19 connections, 18 caught up and 5 silences. In this run and two Safari-only runs after it, made while the Mac's screen was locked (the owner away; `CGSSessionScreenIsLocked` true), its page stopped reconnecting after the first broken connections (6–7 connections in 6 minutes) and never reached the target. That is what WebKit does with a hidden page's timers, which the watchdog and the backoff depend on; it is not a gap or a repeat, but it means a backgrounded or hidden web page cannot be relied on to keep a live stream. The web client should reconnect on `visibilitychange` and `online`, not only on its timers. A Safari run with the screen unlocked, kept as evidence, is part of DIW-1010.

### HTTPS: HTTP/2 against HTTP/1.1, stalls held 120 s

A certificate made in memory for each run; each client trusts only it (Chrome by its public key, `--ignore-certificate-errors-spki-list`; the iOS simulator is a device created for the run, with the certificate added to its trust store and deleted afterwards; nothing on the Mac's own trust store changes). "Longest gap" is the longest time between two events a client received, quiet periods (3 s) and outages included: it is how long the client was cut off at worst.

| Client | HTTP/2 | HTTP/1.1 only |
|---|---|---|
| Go, gRPC with HTTP/2 pings | 4.6 s | — (gRPC needs HTTP/2) |
| Electron main, connect-node with pings | 7.0 s | 6.0 s |
| Chrome | **25.6 s** (and 24.5 s in a second run with 50 % stalls) | 5.1 s |
| iOS, one `URLSession` | **51.1 s** | 6.3 s |
| iOS, new `URLSession` after a silence | **5.5 s** | — |
| Go, `net/http` defaults (no pings) | **122.0 s** (until the proxy closed the stalled connection) | 6.0 s |

Every client received every event (2,500 or 3,500) with no gap, repeat or event out of order in all of these runs. Logs: [`results/tls-h2-stall120.log`](results/tls-h2-stall120.log), [`results/tls-h1-stall120.log`](results/tls-h1-stall120.log), [`results/tls-h2-stall120-fresh.log`](results/tls-h2-stall120-fresh.log). The numbers in the table are from the first runs; the logs are the reruns with the final code, which gave: Go gRPC 5.1 s, Electron 8.0 s, Chrome 25.6 s, iOS 51.0 s, Go defaults 122.0 s on HTTP/2; 5.2–5.9 s for every client on HTTP/1.1; 5.9 s for iOS with a new session, and 25.5 s for Chrome, with 50 % stalls.

Why: over HTTP/2 every stream to one origin shares one connection. After a stall the client's watchdog cancels the stream and opens a new one, and an HTTP/2 client puts it on the same, dead, connection; it fails again at each watchdog until the connection itself is declared dead (by a ping, the operating system or the peer). The Go gRPC client in the cleartext unit test showed it first: 15 silences for 3 stalls without pings, 8 for 8 with them.

### Breaking-change check

`go test ./internal/schemacheck` runs `buf breaking` against the baseline on edited copies of the schema: unchanged and *adding a field* pass; *renumbering a field*, *removing a field*, *changing a field's type* and *removing a method* are refused, and the message names the field or method.

## How to rerun

Needs Go 1.27.4 (`.go-version`), pnpm 12, Xcode with an iOS simulator runtime and an "iPhone 17" device (with `-tls` the harness creates its own simulator of that type), and Chrome, Firefox and Safari in `/Applications` for the browser clients.

```sh
cd spikes/schema-clients
./generate.sh --check                       # generated code current; lint
(cd ts && pnpm install --frozen-lockfile && node -e "require('electron')" && pnpm build && pnpm typecheck)
go test -race ./...                         # resume tests through the proxy, breaking-change test
go run ./cmd/spike -label cleartext         # every client, cleartext
go run ./cmd/spike -tls -stall-for 120s -events 2000 -clients go-connect,go-grpc,chrome,electron,ios -label tls-h2
go run ./cmd/spike -tls -http1 -stall-for 120s -events 2000 -clients go-connect,chrome,electron,ios -label tls-h1
go run ./cmd/spike -tls -stall-for 120s -stall-ratio 0.5 -events 3000 -clients chrome,ios-fresh -label tls-h2-fresh
go run ./cmd/spike -serve                   # only the service and the proxy, to try by hand
```

Each run prints one line per client and writes `results/<label>.json`. `curl` by hand: `curl -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:<api>/spike.events.v1.EventService/GetStatus`.

The macOS quality job runs the Electron client in a temporary profile. It requires all 200 events after cleartext resets and after a TLS stall, and the renderer fails the run if it loses sandbox or context isolation. The job also creates a disposable iPhone simulator to check ordered delivery of 1,450 events over TLS with reused and fresh URL sessions.

## Versions (all pinned)

Go: `connectrpc.com/connect/v2` 2.0.2, `google.golang.org/protobuf` 1.37.0-rc.1, `golang.org/x/net` 0.63.0; buf 1.76.0 as a Go tool. TypeScript: `@bufbuild/protobuf` and `@bufbuild/protoc-gen-es` 2.17.0, `@connectrpc/connect`, `-web` and `-node` 2.3.0, esbuild 0.28.2, TypeScript 7.0.2, Electron 45.6.1, with its own `pnpm-workspace.yaml` and lockfile (the repository's supply-chain rules, not one of its workspaces). Swift: connect-swift 1.2.3 and swift-protobuf 1.42.1 (`exact:`, `Package.resolved`), and their plugins built from those tags, checked against the tags' commits in `generate.sh`.

## Not run, and why

- **Firefox and Safari over HTTPS.** They would need the run's certificate trusted on the Mac itself, which changes the owner's trust store; not done. Their cleartext runs pass. Measuring them over HTTP/2 needs a trusted test CA in a VM: part of DIW-1010.
- **x64.** Everything ran on Apple silicon (arm64); the owner's x64 machines on Proxmox will run it later (DIW-1010).
- **A real device.** iOS ran on the simulator only, which uses the Mac's network stack.
- **The node's real event log.** The log here is in memory; the reading rules are the same as `apps/server`'s, which DIW-959 ports.
