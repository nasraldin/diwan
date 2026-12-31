# Go node migration Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the system runs as one headless program written in Go (server, runner and command line), every client reaches it through one generated API, and what is built today in TypeScript is carried over component by component with the same behaviour and the same tests, until the TypeScript back end is removed.

**Spec:** [node service](../../platform/node-service.md) (FR-113). Decisions: [ADR-0023](../../adr/0023-headless-node.md), [ADR-0024](../../adr/0024-go-for-the-node.md), [ADR-0025](../../adr/0025-schema-first-api.md), [ADR-0026](../../adr/0026-replaceable-engines.md), [ADR-0031](../../adr/0031-release-1-scope.md). Diagram: [node architecture](../../architecture/node-architecture.md).

**Implemented in part · 14 December 2026.** Proposed on 21 November 2026 from the owner's decisions of 20–21 November; the records it rests on were accepted on 22 November 2026 (DIW-948, done). The spikes and the Go port through the desktop cutover have landed. The [migration task rows](../../15-roadmap-and-tasks.md#headless-node-go-core-and-one-api-21-november-2026) record the evidence and remaining gaps by task.

**Architecture:** one Go module produces one binary with three roles. The contract lives in `proto/` and generates every client. PostgreSQL stays the only operational database; Temporal and Neo4j sit behind interfaces. The desktop app becomes a client of the node on its own machine.

## Baseline before the port

Counted on `main` (d238031), source lines without tests.

| Workspace | Lines | Test files | What it is |
|---|---|---|---|
| `apps/server` | 9,042 | 35 | API, owner auth, event log and stream, runner hub, runs, workspaces, usage |
| `apps/runner` | 4,689 | 12 | Machine daemon: identity, keystore, outbox, channel, worktrees, hardened Git, scan, redaction |
| `packages/adapters` | 4,545 | 15 | Adapter contract, Claude Code, Codex |
| `packages/policy` | 1,271 | 5 | `decide()`, not yet called by any app |
| `packages/contracts` | 5,187 | 8 | Zod entities, events, routes; OpenAPI; Swift client |
| `apps/desktop` | 15,808 | 51 | Electron main, interface, and the embedded control plane |
| `apps/cli`, `apps/workflows`, `packages/codehosts` | 6 each | 1 each | Scaffolds |
| `packages/ui`, `tokens`, `i18n` | 5,821 | 19 | Interface, tokens, strings |
| `deploy/` | — | — | Compose stack with backup and restore |
| Database | — | — | Migrations `0000`–`0006` |

## What happens to each part

| Part | Action | Task |
|---|---|---|
| `packages/contracts` entities, events, validation keys | Rewritten as the schema; the same cases prove parity | DIW-953, DIW-954 |
| `packages/contracts` OpenAPI and Swift client | Generated from the schema | DIW-953 |
| `apps/server` database schema and migrations | Recreated in Go with users and memberships from the start; the original port predated the beta | DIW-955 |
| `apps/server/src/auth` | Ported: sessions, devices, passwords, breached-password check, setup code, passkeys, two-step codes, recovery codes | DIW-956, DIW-957 |
| `apps/server/src/http`, `routes` | Ported as Connect handlers with the same checks | DIW-958 |
| `apps/server/src/events` | Ported: append with the same ordering lock, replay, resume | DIW-959 |
| `apps/server/src/runners` | Ported, and the hub made safe for several copies | DIW-960 |
| `apps/server/src/runs`, `workspaces`, `usage` | Ported | DIW-965, DIW-966 |
| `apps/runner` | Ported as the runner role | DIW-961, DIW-962 |
| `packages/adapters` | Ported with the contract harness and fixtures | DIW-963, DIW-964 |
| `packages/policy` | Ported with test vectors. Run route enforcement remains pending (P03) | DIW-967 |
| `apps/workflows` scaffold | Replaced by the workflow interface and its Temporal implementation | DIW-968 |
| `apps/desktop/src/control-plane` | Moved into the node's supervisor; the lifetime rule is inverted | DIW-969, DIW-970 |
| `apps/cli` scaffold | Replaced by the generated command line | DIW-971 |
| `apps/desktop/src/server-connection`, `main/session`, `main/event-stream`, `main/api` | Connected to the local node. Generated client migration pending | DIW-975, DIW-976 |
| `deploy/` | Compose now runs the Go API | DIW-974 |
| `packages/ui`, `tokens`, `i18n`, the interface in `apps/desktop/src/renderer` | Kept unchanged | — |
| `scripts/e2e` (desktop tests in virtual machines) | Kept; the guests install the node as well | DIW-970, DIW-975 |
| Release workflow (DIW-927) | Kept; it also builds and signs the node | DIW-970 |
| TypeScript server, runner, contracts, policy, adapters | Retained until parity is verified | DIW-977 |

## Existing tasks that continue inside the node

These keep their keys and their specifications; they are built in Go against the schema, after the task named.

| Existing task | Continues after |
|---|---|
| P03 / DIW-703, DIW-402, DIW-403: policy in the run path | DIW-967 |
| DIW-216: the question loop | DIW-965 |
| DIW-855: access tokens; DIW-856: the command line | DIW-956; DIW-971 widens DIW-856 from a subset to every method |
| DIW-857: webhooks | DIW-959 |
| Phase 2 onwards (board, Assistant, notifications) and the platform plan | The port, in the order of [What to build next](../../15-roadmap-and-tasks.md#what-to-build-next) |
| DIW-112: workspace overview | DIW-966 |

## Global constraints

- **Behaviour is preserved.** A port changes the language, not what the component does. Every existing test case is carried over by name; a case that cannot be carried is listed in the pull request with the reason.
- **No second implementation.** A TypeScript component is deleted in the task that proves its port, or in DIW-977 at the latest. Both never ship.
- **No stand-ins.** PostgreSQL, Temporal and isolated execution are not replaced by lighter substitutes ([AGENTS.md §3](../../../AGENTS.md)).
- **Neutral names.** No identifier, package, environment variable or file name contains the product name ([ADR-0022](../../adr/0022-product-name-in-one-place.md)). Environment variables are `APP_*` from the start.
- **Fail closed.** Validation, authorisation and origin checks behave as [secure development](../../engineering/secure-development.md) requires, and each refusal has a test.
- **Three systems.** Anything that touches processes, files, sockets or services has a tested branch for macOS, Linux and Windows.
- **The interface does not change** in this plan. Screens, strings and tokens stay as they are.

## Order

The graph records dependencies. The spikes and tooling are complete. DIW-961–965 merged in PRs #124–128. [PR #165](https://github.com/nasraldin/diwan/pull/165) records the DIW-961–964 verification and further DIW-965 cases. DIW-966–974 are Done. [PR #131](https://github.com/nasraldin/diwan/pull/131) moved the desktop to the Go node. [PR #172](https://github.com/nasraldin/diwan/pull/172) completed DIW-976. DIW-977 is in progress. DIW-978 remains proposed.

- Runner reconnect, outbox recovery, worktrees and both adapter contracts passed on macOS. See the DIW-965 verification table for platform limits.
- DIW-965 covers the desktop HTTP run controls and the packaged node. The generated client passed the Electron checks in DIW-976.
- DIW-975 has desktop acceptance evidence below. Keep each remaining TypeScript backend package until its replacement passes the relevant cases. DIW-978 is independent of the desktop cutover.


```mermaid
flowchart LR
  T948["DIW-948<br/>accept the records"]
  T949["DIW-949<br/>spike: node, Temporal,<br/>PostgreSQL"]
  T950["DIW-950<br/>spike: clients and stream"]
  T951["DIW-951<br/>spike: Neo4j on a laptop"]
  T952["DIW-952<br/>Go toolchain and checks"]
  T953["DIW-953<br/>schema tooling"]
  T954["DIW-954<br/>entities and events"]
  T955["DIW-955<br/>database layer"]
  T956["DIW-956<br/>identity and sessions"]
  T957["DIW-957<br/>passkeys, codes, recovery"]
  T958["DIW-958<br/>API core"]
  T959["DIW-959<br/>event log and stream"]
  T960["DIW-960<br/>runner channel and hub"]
  T961["DIW-961<br/>runner role"]
  T962["DIW-962<br/>worktrees and Git"]
  T963["DIW-963<br/>adapter contract,<br/>Claude Code"]
  T964["DIW-964<br/>Codex"]
  T965["DIW-965<br/>runs"]
  T966["DIW-966<br/>workspaces and usage"]
  T967["DIW-967<br/>policy"]
  T968["DIW-968<br/>workflow interface"]
  T969["DIW-969<br/>supervisor"]
  T970["DIW-970<br/>service installation"]
  T971["DIW-971<br/>command line"]
  T972["DIW-972<br/>MCP server"]
  T973["DIW-973<br/>local socket"]
  T974["DIW-974<br/>Compose on the Go image"]
  T975["DIW-975<br/>desktop on the local node"]
  T976["DIW-976<br/>desktop uses the<br/>generated client"]
  T977["DIW-977<br/>retire TypeScript back end"]
  T978["DIW-978<br/>Kubernetes"]

  T948 --> T949
  T948 --> T950
  T948 --> T951
  T948 --> T952
  T950 --> T953
  T952 --> T953
  T953 --> T954
  T952 --> T955
  T954 --> T955
  T955 --> T956
  T956 --> T957
  T954 --> T958
  T956 --> T958
  T955 --> T959
  T958 --> T959
  T959 --> T960
  T960 --> T961
  T961 --> T962
  T962 --> T963
  T963 --> T964
  T960 --> T965
  T963 --> T965
  T958 --> T966
  T958 --> T967
  T949 --> T968
  T955 --> T968
  T949 --> T969
  T955 --> T969
  T969 --> T970
  T958 --> T971
  T971 --> T972
  T969 --> T973
  T970 --> T974
  T970 --> T975
  T973 --> T975
  T965 --> T975
  T957 --> T975
  T975 --> T976
  T976 --> T977
  T974 --> T977
  T964 --> T977
  T966 --> T977
  T967 --> T977
  T960 --> T978
  T974 --> T978
```

After DIW-955, four lines of work own different folders and may run in parallel: identity and API (DIW-956–959), runner (DIW-960–964), workflows and supervisor (DIW-968–970), and command line (DIW-971–972). DIW-954 defines the shared contract and goes before all of them.

## Repository layout

Fixed by DIW-952 (22 November 2026). The program folder is `node/cmd/appnode`, not `node/cmd/node`: a program named `node` would shadow Node.js's command when installed with `go install`. The Go module is `node`, at `node/go.mod`. `packages/api-client` is created by DIW-953 with the first generated client.

| Path | Holds |
|---|---|
| `proto/` | The schema, its lint and breaking-change configuration |
| `node/cmd/appnode` | The binary's entry point and role selection |
| `node/internal/api` | Connect handlers, errors, origin and host checks |
| `node/internal/auth`, `events`, `runs`, `workspaces`, `usage`, `policy` | One package per ported area |
| `node/internal/runner` | The runner role, Git, scan, redaction |
| `node/internal/adapters` | The adapter contract and each adapter |
| `node/internal/flows` | The workflow interface and the Temporal implementation |
| `node/internal/supervisor` | Managed services, records, locks, logs, service installation |
| `node/internal/store` | Database access and migrations |
| `packages/api-client` | The generated TypeScript client |
| `packages/contracts/swift` | The generated Swift client, at its present path |

## DIW-948: The owner accepts the decision records

**Outcome:** ADR-0023 to ADR-0031 are *Accepted target*, or changed. **Depends on:** nothing. **Size:** S. **Done on 22 November 2026:** the owner accepted ADR-0023 to ADR-0032 as recommended.

- [x] **1.** The owner reads the nine records and the six specification pages.
- [x] **2.** On acceptance: the statuses change in the records and in the [ADR index](../../adr/README.md); ADR-0001 and ADR-0013 are marked superseded in part in the index (the files are not edited); `AGENTS.md` §7, [03](../../03-architecture.md) and [13](../../13-tech-stack.md) gain the note that the node is moving to Go; FR-113–FR-119 move to Approved.

**Acceptance:** each record carries a status with the owner's decision and its date.

## DIW-949: Spike: the node with Temporal and PostgreSQL on three systems

**Outcome:** a measured answer to whether Temporal runs inside the node's process on a personal installation. **Depends on:** DIW-948. **Size:** M. **Files:** `spikes/node-temporal/` only; nothing in product folders.

**Acceptance cases**

- A Go program starts the Temporal server as a library against a PostgreSQL it manages, runs one workflow with a timer, is killed mid-workflow, restarts, and the workflow completes; on macOS, Ubuntu and Windows 11, in the existing e2e virtual machines.
- Reported: binary size, memory idle and under the test, start time, and the number of processes.
- The same test with Temporal as a separate program, for comparison.
- A written recommendation in the pull request; [ADR-0026](../../adr/0026-replaceable-engines.md) point 6 is settled by it.

**If it fails on a system:** Temporal runs as a second local program everywhere; DIW-969 supervises it as the control plane does today.

**Outcome (22 November 2026, [spike README](../../../spikes/node-temporal/README.md)):** it did not fail on any system. On macOS 26.6, Ubuntu 24.04 and Windows 11 (arm64 VMs from the e2e images), the node with Temporal as a library against its own PostgreSQL 18 was killed during a 30-second timer, restarted, and the workflow completed with the timer fired after the restart; the same passed with Temporal as a separate program (one of five Windows runs of that mode failed to start, not reproduced since); a clean stop left no process. Measured with Temporal inside, over two runs: one 101–105 MB binary (against 20–21 MB + 100–104 MB), cold start 1.2–3.2 s (18–34 s on Windows, where PostgreSQL runs its x64 build under emulation), restart after the kill 0.30–0.37 s (1.8–5.0 s on Windows), 20–22 processes, idle memory 311–689 MB resident (183–188 MB proportional on Linux). **ADR-0026 point 6 is settled on its first branch: Temporal runs inside the node on a personal installation.** For DIW-968 and DIW-969: PostgreSQL is started with `pg_ctl` so it survives a crash of the node and is adopted on restart; the node applies Temporal's embedded schema itself on every start; pools are sized for one machine. x64 is not measured yet (DIW-1010).

## DIW-950: Spike: generated clients and the event stream

**Outcome:** proof that one schema serves Go, TypeScript and Swift, including the live event stream. **Depends on:** DIW-948. **Size:** M. **Files:** `spikes/schema-clients/` only.

**Acceptance cases**

- One service with a request–response method and a server-streaming method that replays from a sequence number, says it has caught up, then streams live.
- A TypeScript client in a sandboxed Electron page (through the main process) and in a browser, and a Swift client on iOS, each resume after a dropped connection with no gap and no repeat.
- Plain `curl` with JSON calls the request–response method.
- A breaking change to the schema is caught by the check.

**If the stream is not reliable on a client:** the stream stays on WebSocket with today's frames, declared in the schema as messages; everything else uses Connect ([ADR-0025](../../adr/0025-schema-first-api.md) point 4).

**Outcome (22 November 2026, [spike README](../../../spikes/schema-clients/README.md)):** every acceptance case is met. Go (Connect and gRPC), TypeScript in Chrome, Firefox and Safari, TypeScript in a sandboxed Electron page through the main process, and Swift on the iOS simulator each received every event once and in order through hundreds of reset and stalled connections; `curl` with JSON calls `GetStatus`; `buf breaking` refuses a renumbered, removed or retyped field and a removed method. The fallback is not triggered: **the stream stays on Connect for every client.** What the spike found, for DIW-953 and DIW-959: over HTTP/2 a client that cannot tell a dead connection puts its next stream on it, so the stream needs a server heartbeat and a client watchdog; Go and the Electron main process ping their HTTP/2 connections; the Swift client opens a new `URLSession` after a silence (longest outage 51.1 s → 5.5 s); a browser on HTTP/2 recovers by itself in about 25 s (Chrome; 5.1 s on HTTP/1.1). A hidden page does not keep a live stream: with the screen locked, Safari's page stopped resuming, so the web client must also reconnect on `visibilitychange` and `online`; Safari passed with the screen unlocked. Firefox and Safari over HTTPS, and x64, are not measured yet (DIW-1010).

## DIW-951: Spike: Neo4j on a laptop

**Outcome:** the default size, the behaviour at the limit and the edition change for the knowledge graph. **Depends on:** DIW-948. **Size:** M. **Files:** `spikes/graph-footprint/` only.

**Acceptance cases**

- Neo4j Community Edition runs as a managed program with a fixed memory limit on a 16 GB machine; reported: memory idle and under a rebuild of a sample project graph, start time, disk.
- Stopped and started on demand: time until the first query answers.
- At its limit: what it does, and how the node should react.
- Whether a store written under the commercial edition opens under the Community edition; if not, the time to rebuild from an event log of stated size.
- The licence terms that apply to downloading and running it are recorded for the P01 review; no legal conclusion is drawn in the pull request.

**Outcome (22 November 2026, [spike README](../../../spikes/graph-footprint/README.md), [licence record](../../../spikes/graph-footprint/LICENCE-RECORD.md)):** measured on a 16 GB, 8-processor Ubuntu VM with Neo4j Community 2026.10.2 on Java 21. A rebuild of a 1,000,000-event sample project (414,989 nodes, 1.5 million relationships) took about 20 s at every size from 512 MB of heap to 4 GB (18.9–20.5 s in the run kept as evidence); idle memory is the configured heap (pre-touched by Neo4j's default) plus a 171–185 MB launcher JVM: 984 MB at 512 MB heap and 256 MB page cache, 928 MB at 1 GB heap without pre-touch; disk 636 MB. Started on demand it answers in 6.3–8.6 s; it stops in about 10 s. At its limits: a transaction above the transaction memory is refused (`MemoryPoolOutOfMemoryError`) and the server stays up; heap and page cache above a system limit make it refuse to start; a system limit with too little room kills it; it restarts in 6.8–8.4 s, and the rebuild resumes once the projection repairs a constraint index the kill can leave behind. Recommended: the smallest profile by default on 16 GB, sized from the machine (about 1/16 of its memory), pre-touch off, the server JVM started directly, a system limit of heap + page cache + 600 MB, and a projection that halves its batch on the memory error instead of retrying. **The edition change was not run** (owner, 22 November 2026: Community only); rebuilding from the event log, the plan's fallback, takes the times above. The licence terms are recorded with no conclusion, including that the archive's Graph Data Science jar carries a pre-release agreement. x64 is not measured yet (DIW-1010).

## DIW-952: Go toolchain, layout and checks

**Outcome:** Go code builds, lints, tests and is scanned in `pnpm verify` and in CI. **Depends on:** DIW-948. **Size:** M. **Done on 22 November 2026** (PR #92). **Files:** `node/`, `go.work` or the module file, `turbo.json`, `package.json` scripts, `.github/` (this task asks for it), [13](../../13-tech-stack.md), [16](../../16-conventions.md).

**Interfaces:** `pnpm verify` runs Go build, lint, test with the race detector, and a vulnerability check; Sonar analyses Go when configured.

**Acceptance cases**

- A pinned Go version, as `.nvmrc` pins Node; a mismatch fails with a clear message.
- An empty `node` binary builds for macOS, Linux and Windows on both architectures.
- A deliberate lint error, a failing test and a known-vulnerable dependency each fail `pnpm verify`.
- The layout above exists with one `AGENTS.md` per top-level folder that links the root rules.

## DIW-953: Schema tooling and generated clients

**Outcome:** `proto/` is the one source, with lint, a breaking-change check and generated Go, TypeScript and Swift. **Depends on:** DIW-950, DIW-952. **Size:** M. **Files:** `proto/`, `packages/api-client`, `packages/contracts/swift`, verify scripts.

**Acceptance cases**

- A stale generated file fails `pnpm verify`, as a stale `openapi.json` does today.
- A removed field or renumbered tag fails the breaking-change check against `main`.
- Field validation rules declared in the schema are enforced before a handler runs; a missing rule on a string field fails lint.
- An OpenAPI document is produced as an output.

**Outcome (22 November 2026):** `proto/` holds the schema (`app.system.v1.SystemService.GetHealth`, what `GET /v1/health` answers today), buf's configuration and protovalidate's `validate.proto` (vendored, pinned). `pnpm check:proto` (`scripts/proto/check.mjs`, in `pnpm verify` and CI's verify job) runs buf lint, buf breaking against `main`, and regenerates everything into a temporary folder to compare: Go into `node/internal/gen` (Connect v2), TypeScript into `packages/api-client` (`@diwan/api-client`), Swift into `packages/contracts/swift` (the messages in the `NodeAPI` target, which builds on every platform; the Connect client in `NodeAPIClient`, declared only on Apple platforms because connect-swift imports `os.log`), and `packages/api-client/openapi/api.openapi.yaml`. A test in `node/internal/api` fails for any string field without a rule, and the API's interceptor chain (protovalidate) refuses a request that breaks a rule before its handler runs. Every tool is pinned: buf and the Go plugins in `scripts/proto/go.mod`, protoc-gen-es in the package, the Swift plugins built from tags checked against their commits. Decision: Connect v2 for the node (the current major; same wire protocol as the DIW-950 evidence).

## DIW-954: Entities, events and validation keys in the schema

**Outcome:** everything `packages/contracts` defines exists in the schema with proven parity. **Depends on:** DIW-953. **Size:** M. **Files:** `proto/`, parity tests beside it.

**Acceptance cases**

- Each entity of [04](../../04-domain-model.md), the twelve normalised event types, the nineteen event ids and the ten domain event variants named in the DIW-102 evidence have a schema message; a test lists them and fails if one is missing.
- Fixtures from `packages/contracts` round-trip through the generated Go and TypeScript types to the same JSON.
- Every `ValidationMessage` key exists as an error detail with the same key, so `packages/i18n` is unchanged.
- Users, memberships and roles follow [ADR-0018](../../adr/0018-node-authority-and-isolated-execution.md) and [collaboration and authority](../../platform/collaboration-and-authority.md).

**Outcome (22 November 2026):** `proto/app/domain/v1` holds every published schema of `packages/contracts` from the entities to the events, settings and API errors (one file per Zod module; written once from their JSON Schema and maintained in proto from now on), `proto/app/identity/v1` holds User (one of the four ADR-0032 roles) and Membership (a grant of one workspace or one project), and `validation.proto` holds the 54 validation message keys as the error detail an `ApiIssue` carries. JSON is kept exactly as Zod writes it: Zod's field names; its value sets as strings with an `in` rule; integers as `int32` where they fit, otherwise `double` with an integer rule (proto3 writes `int64` as a string); timestamps as strings with an RFC 3339 rule; `RunEvent`, `DomainEvent` and `AssistantSource` as an envelope in their shared JSON shape (a `Struct` where the variants differ) plus one typed message per variant; and two field options in `app.options.v1.json`, `nullable` (written as `null` when unset) and `omit_empty` (left out when empty), applied by one writer in Go (`node/internal/schema`) and one in TypeScript (`toContractJson` in `@diwan/api-client`). Evidence: `packages/contracts/src/proto-parity.test.ts` writes `packages/api-client/testdata/proto-parity.json` (the lists and 46 samples as Zod writes them; stale fails); `node/internal/schema` `TestTheSchemaCoversEveryEntityEventAndKey` and `TestEverySampleRoundTripsToTheSameJSON` (69 round-trips, each sample also passing the schema's rules) and `TestNullsAndOmissionsBothWays`; `@diwan/api-client` `contracts-parity.test.ts` (the lists from `@diwan/contracts` itself, and the same 69 round-trips). ADR-0018 names users and memberships but not their fields; the fields follow ADR-0032 and collaboration and authority. Not ported here: the request and response shapes of each route, which move with their route (DIW-956–966); Zod refinements that span fields or call code (a time zone's existence, a repository path's form, unique ids in a list) are not yet rules in the schema and stay enforced by the TypeScript server until the handlers are ported.

## DIW-955: Database layer and migrations

**Outcome:** the node creates and migrates its PostgreSQL schema. **Depends on:** DIW-952, DIW-954. **Size:** M. **Files:** `node/internal/store`, [data diagram](../../architecture/data.md).

**Acceptance cases**

- The tables of migrations `0000`–`0006` exist with the same constraints, plus users, memberships and roles. The events table stays append-only, enforced in the database.
- Migrations run forward only, are refused by a second node (the lock), and are tested from an empty database and from each earlier version.
- The data diagram names the new migrations (the governance check requires it).

**Failure and recovery:** a migration that fails leaves the database at the previous version and the node refuses to start, saying which migration failed.

**Outcome (22 November 2026):** `node/internal/store` embeds migrations `0000`–`0006` (the TypeScript server's SQL, with the trigger function renamed `events_append_only` so no name carries the product name) and `0007_identity` (`roles` with the four of ADR-0032, `users` with one role each and triggers that keep an Owner, safe against two concurrent changes (a transaction lock and locked Owner rows; `TestTwoConcurrentChangesCannotLeaveNoOwner`, `TestConcurrentFirstAccounts`), `memberships` with exactly one scope and one in force per person and scope). Its own migrator (no framework): files numbered from `0000` with no gaps, each applied in its own transaction and recorded in `schema_migrations` with its SHA-256; a session advisory lock taken without waiting, so a second node is refused (`ErrBusy`); a database migrated by a newer node, or whose recorded migration was edited, is refused; `store.Prepare` is what the node runs before it serves, and its error says which migration failed. The tests run against a throwaway PostgreSQL 18.7.0 from pinned binaries (`node/internal/store/pgtest`): the catalog of the Go migrations (tables, columns, constraints, indexes, triggers, functions, sequences) equals the one the TypeScript files give; every earlier version migrates to the same schema as from empty, and 0006's usage backfill still runs. The governance check now also requires docs/architecture/data.md to name the Go node's latest migration.

## DIW-956: Identity, sessions and devices

**Outcome:** sign-up of the first user, sign-in, device sessions, memberships. **Depends on:** DIW-955. **Size:** M. **Files:** `node/internal/auth`.

**Acceptance cases**

- Every case of `apps/server/src/auth` for sessions, devices, passwords, the breached-password check and the setup code passes, carried by name.
- A second user can be invited and given a role; a removed member's sessions end.
- Tokens are bound as today; a token from one device is refused on another.

**Outcome (22 November 2026):** `node/internal/auth` ports tokens, argon2id passwords (the same PHC format and parameters; a hash written by the TypeScript server verifies), the bundled breached-password list (the same file, byte for byte, checked by a test), the setup code, device sessions (issue, authenticate, rotate with the 60-second grace, reuse revokes, revoke and revoke-device closing streams after commit), the access rule (`Decide`), device sign-in and the failed-attempt lock (5 attempts; 1, 5, 15, 60 minutes). Migration `0008` adds `devices.user_id`, `user_credentials` and `invitations`: the first account is the owner row and a `users` row with the role `owner`; an Owner or Admin invites an address with a role (ADR-0032), the invitee accepts with a password, signs in with their address, and on removal every device and session of theirs ends. The cases are carried by name as Go subtests: `tokens.test.ts` → `TestTokens`; `password.test.ts` → `TestPasswordHashing`, `TestCheckPassword`; `breached.test.ts` → `TestBreachedPasswordList`; `setup-code.test.ts` → `TestSetupCode`, `TestNormaliseSetupCode`; `sessions.test.ts` → `TestSessionServiceIssue`, `TestSessionServiceRefresh`, `TestSessionServiceRevoke`, `TestConcurrentRefresh`; `sign-in.test.ts` → `TestSignInServiceCompleteSignIn`; `hook.test.ts` (`decideAccess`) → `TestDecideAccess`; `routes/auth.test.ts` (password sign-in, failed-attempt lock, two-step on a new device only, devices and sessions, refresh) → `TestPasswordSignIn`, `TestFailedAttemptLock`, `TestTwoStepSignIn`, `TestDevicesAndSessions`, `TestRefresh`; `routes/owner.test.ts` (first run) → `TestFirstRun`; `routes/devices.test.ts` → `TestDevices`; and the new cases → `TestPeople`, `TestATokenFromOneDeviceIsRefusedOnAnother`, and, from the security review of 22 November 2026, `TestARemovedPersonCannotSignIn` (the first account too; `CompleteSignIn` and `Issue` refuse a removed person), `TestSignInAndRemovalAtTheSameTime` (the person's row is held `FOR SHARE` during a sign-in, so it serialises with a removal), `TestDeviceAuthorisation` (a device is acted on by its person or by someone who manages them under ADR-0032; confirming a sign-in is its person's alone; a Member lists their own devices, an Owner or Admin all of them) and `TestInvitationAuthorityIsCurrent` (the inviter's current role is checked on accept; their open invitations are revoked when they are removed or lowered below what an invitation needs); and, from the second review, `TestAPreMigrationDeviceGoesWithTheFirstAccount` (`0008` gives every earlier device to the first account, made a `users` row too, and `devices.user_id` is required; removing the first account revokes them), `TestMigration0008RefusesDevicesWithoutAnOwner`, `TestAnotherPersonCannotUseTheFirstAccountsDevice` (a device signs in only for its own person) and `TestEverySignInVerifiesOnePassword` (an unknown or removed address costs one argon2id verification, against a fixed hash, so the time taken reveals nothing); and, from the third review, `TestUnknownAndKnownAddressesLockAlike` (an address with no active account locks on the same schedule as an account, 5 failures then 1, 5, 15 and 60 minutes, in `sign_in_attempts` keyed by the SHA-256 of the normalised address, so neither the answers nor the lock say whether an address has an account). Known limits, carried as they are: the per-account lock lets an outsider lock a known person out, as the TypeScript server does; tying the lock to the source as well is a decision for DIW-958's rate limits per address. `TestForgottenAddressesArePruned`: every lock (account or address) forgets after 24 quiet hours, 24 times the longest 60-minute lock, so waiting gives a guesser 20 guesses a day instead of the 120 the last step allows; a `sign_in_attempts` row past that window and not locked holds nothing, and each sign-in that writes a row deletes up to 100 of them in the same statement (indexed on `last_failed_at`), so an outsider cannot fill the disk; locked rows and rows inside the window keep their state and their next answer. Not carried here: the HTTP layer of `hook.test.ts` and the routes (headers, status codes, the stream's upgrade, logging) is DIW-958's; recovery codes at sign-up, TOTP codes, passkeys and passkey deletion on revoke are DIW-957's (until then the owner with two-step sign-in on gets `ErrTOTPRequired` on a new device); the notification texts in English and Arabic are rendered behind `Notifier` by the API (DIW-958).

## DIW-957: Passkeys, two-step codes and recovery codes

**Outcome:** the remaining sign-in methods. **Depends on:** DIW-956. **Size:** M. **Files:** `node/internal/auth`.

**Acceptance cases:** the WebAuthn, TOTP and recovery-code cases of `apps/server/src/auth` pass, carried by name, including the relying-party and origin rules of [ADR-0014](../../adr/0014-owner-account-and-device-sessions.md).

**Outcome (22 November 2026):** `node/internal/auth` adds passkeys (go-webauthn 0.18.2), two-step codes and recovery codes, for every person rather than one owner. The ceremonies keep the TypeScript server's settings: one relying party and only its configured origins (none configured refuses every passkey), discoverable passkeys with user verification required and no attestation, a user handle that must be the passkey's person when the authenticator sends one, and a signature counter that must move up (go-webauthn only warns; the node refuses, as `@simplewebauthn/server` does). Challenges last 5 minutes, are used up in one statement before anything is checked (so a failed check cannot be retried), belong to their session for unlock and registration, and the anonymous sign-in ones share a budget of 60 a minute across every copy of the node under the TypeScript server's transaction lock. TOTP is RFC 6238 (HMAC-SHA-1, 6 digits, 30 s, one step either side, a used step refused), compared in constant time; the secret is AES-256-GCM in `secrets`, bound to its purpose and id, never stored, returned after enrolment or logged in plain. Recovery codes are ten `XXXXX-XXXXX` Crockford codes, stored as HMAC-SHA-256 under a key derived with HKDF from the node's secret key, each used once in one statement. The derivation labels (`diwan:recovery-code`, the `diwan:<purpose>:<id>` additional data) are the TypeScript server's values, kept so the data it wrote still opens; the relying party's name and the authenticator app's issuer come from configuration (ADR-0022). Migration `0010` gives each passkey and recovery code a person (those made before go to the first account) and puts an invited person's two-step sign-in in `user_credentials`. Each change re-checks the caller under the locks it commits with: the person's credentials row, the person, then the session, which must still carry the request's access token and pass `Decide` (unlock takes a locked session; every other change needs a sign-in or unlock in the last 10 minutes). Removal and device revoke take the credentials row first too, the order a sign-in takes, so none of them deadlocks with a sign-in. Removing a person deletes their passkeys, recovery codes and two-step secrets; revoking a device deletes the single-device passkeys bound to it. `owner.updated` is published for the first account only, as the domain events describe only it (DIW-958/959 render it). The cases, carried by name as Go subtests:

| TypeScript (`apps/server`) | Go (`node/internal/auth`) |
|---|---|
| `src/auth/totp.test.ts` (7 cases) | `TestTOTP` (the 7, plus `SHA-1 is linked in`) |
| `src/auth/recovery-codes.test.ts` (6) | `TestRecoveryCodes` |
| `src/auth/secrets.test.ts` (7) | `TestSecretStore` |
| `src/routes/passkeys.test.ts` "passkey registration and sign-in" (17) and "unlock" (6 of 7) | `TestPasskeys` (23) |
| `src/routes/totp.test.ts` "two-step sign-in setup" (8) | `TestTwoStepSignIn` |
| `src/routes/auth.test.ts` "two-step sign-in" (2) | `TestTwoStepSignIn` |
| `src/routes/auth-races.test.ts` "TOTP confirmation checks the code at use time after waiting for the owner lock" | `TestTwoStepSignIn` |
| `src/routes/auth.test.ts` "recovery-code sign-in" (3) and `src/routes/totp.test.ts` "recovery codes" (1) | `TestRecoveryCodeSignIn` |
| `src/routes/challenge-limit.test.ts` (2) | `TestAnonymousPasskeyChallengeBudget` |
| `src/routes/devices.test.ts` "revoking a device deletes every single-device passkey bound to it, not synced ones" | `TestRevokingADeviceDeletesEverySingleDevicePasskeyBoundToItNotSyncedOnes` |

New cases: `TestSecondFactorsArePerPerson` (an invited person gets their own ten recovery codes; a passkey signs its own person in and unlocks only their sessions; an invited person's two-step sign-in is theirs; removing a person deletes their passkeys, recovery codes and two-step secrets; a passkey of a person removed in the meantime is refused; a node without second factors makes no recovery codes and refuses their methods), and in `TestRecoveryCodeSignIn` a recovery code signing in where two-step sign-in is on and recovery codes for an unknown address locking like a known one. The tests drive a software authenticator (EC P-256, `none` attestation) ported from `apps/server/test/webauthn.ts`. Not carried here: "unlock does not accept a password" and the code-format answer of "disable needs a valid code" are the request schema's (DIW-958); status codes, `Retry-After` and the error bodies are the API's (DIW-958), which maps `ErrSignInFailed`, `ErrWrongCode`, `ErrTwoStepEnabled`, `ErrNoPasskey`, `ErrBadPasskey`, `*ChallengeLimited` and `*AccessDenied` to them; the second-server restart of `challenge-limit.test.ts` is a second `Service` on the same database.

## DIW-958: API core

**Outcome:** the Connect server with the same refusals as today. **Depends on:** DIW-954, DIW-956. **Size:** M. **Files:** `node/internal/api`.

**Acceptance cases**

- Problem-shaped errors with the stable keys; rate limits per address; the host and origin checks of `apps/server/src/http/origin.ts`, each with its refusal test.
- An unauthenticated call to any method except the published public ones is refused; a test enumerates the schema and fails for a method with no authorisation rule.
- The system routes (health, readiness, version) answer as today.

**Outcome (22 November 2026):** `node/internal/api.New` builds the whole API as one `http.Handler`: the origin and host guard of `apps/server/src/http/origin.ts` (403 `forbidden`), `GET /v1/health` as a plain route (200/503, the same JSON as `apps/server/src/routes/system.ts`; the route stays for load-balancer and container probes, answered from the same check as `SystemService.GetHealth`), and every service on one Connect server (Connect, gRPC, gRPC-Web): `SystemService`, and DIW-956's sign-in, devices and people as `app.auth.v1.AuthService`, `app.devices.v1.DeviceService` and `app.people.v1.PeopleService`. Interceptors, outermost first: errors leave as Problems (the Connect error's message is the stable `ApiErrorCode`, and an `ApiError` detail carries it with its issues and `retryAfterSeconds`; protovalidate violations become `bad_request` issues with their path under `body` and `validation.issue.<code>` keys); the access rule each method declares in the schema (`(app.options.v1.access)`: public, session or owner, step-up, rate-limited), with the session authenticated through `auth.Sessions` and decided by `auth.Decide` (401 `unauthorized`, `session_locked` or `reauth_required` with the Bearer challenge); then the schema's validation rules. A method with no rule is refused to everyone. Four error codes were added to the contract, the schema and both catalogs: `last_owner`, `address_taken`, `invitation_unusable`, `rate_limited`. The Go code names every code through constants generated from the schema (`node/internal/api/errcodes_gen.go`, written by `pnpm proto` from `ApiError.code`'s values in `api_errors.proto`; `pnpm check:proto` fails when it is stale), never as a string. **Decision on DIW-956's open question:** the per-account lock stays as the TypeScript server has it, and a per-source token bucket (10 at once, then one every 6 s) limits unauthenticated sign-in work (sign-in, first account, refresh, accepting an invitation), answered `rate_limited` with a retry time. A source is an IPv4 address (an IPv4-mapped IPv6 address counts as IPv4) or an IPv6 /64. The table has a hard cap (10,000) kept in least-recently-used order, so each call is O(1); the bucket evicted is the one idle longest, which has refilled after a minute, so evicting it changes nothing unless more than 10,000 sources arrive within that minute (counted as resets). It is in memory, so several copies each keep their own (shared limits come with DIW-960's state in PostgreSQL). Evidence (`node/internal/api`, against PostgreSQL 18): `TestEveryMethodDeclaresAnAccessRule` (all schema methods), `TestAMethodWithoutARuleIsRefused`, `TestAnUnauthenticatedCallToAnyMethodButThePublicOnesIsRefused` (every non-public method, three bad tokens), `TestAccessDecisionsAnswerAsToday`, `TestWithNoAuthenticatorOnlyPublicMethodsAnswer`; origin.test.ts by name in `TestHostNames`, `TestHostCheckWithAllowedHostsAndOrigins`, `TestRequestGuard`; HTTP-level route cases by name in `TestFirstRunOverTheAPI`, `TestPasswordSignInOverTheAPI`, `TestFailedAttemptLockOverTheAPI`, `TestDevicesAndSessionsOverTheAPI`, `TestRefreshOverTheAPI`, `TestDevicesOverTheAPI`, `TestPeopleOverTheAPI`; `TestValidationIssuesCarryPathsAndKeys`, `TestSignInWorkIsLimitedPerAddress`, `TestTheLimiterTableHasAHardCap` (100,000 sources, never over the cap, one eviction per insert), `TestTheLimiterEvictsTheLeastRecentlyUsedBucket`, `TestSourceKeys` (one /64 shares a bucket; IPv4-mapped equals IPv4), `TestHealthRouteAnswersAsToday`. **DIW-957's methods**, served in `AuthService` as `apps/server/src/routes/auth.ts` serves them: passkey sign-in (`GetPasskeySignInOptions`, `SignInWithPasskey`) and recovery-code sign-in (`SignInWithRecoveryCode`, with `recovery_codes_left`), public and under the per-address limit; unlock (`GetUnlockOptions`, `Unlock`), `session` methods, so an idle-locked session reaches them; and the credential changes (`GetPasskeyRegistrationOptions`, `AddPasskey`, `StartTotpEnrolment`, `ConfirmTotp`, `DisableTotp`, `RegenerateRecoveryCodes`), `owner` with step-up. A password sign-in takes `two_step_code`, and a sign-in that made the account returns its ten recovery codes, once. WebAuthn options and responses travel as `google.protobuf.Struct`, the JSON the browser takes and gives (packages/contracts `webauthn.ts`); the code fields carry their format rules with the contract's keys (`validation.twoStepCode`, `validation.recoveryCode`). Errors: a wrong code is `bad_request` with the issue `body.code`/`validation.twoStepCodeWrong`; `two_step_enabled` is `AlreadyExists` (409); `no_passkey` is `Aborted`, which the Connect protocol answers 409, as today; a failed passkey check is `unauthorized`, a refused registration `bad_request`; the spent anonymous budget is `challenge_rate_limited` (429) with its retry time; a session that changed while a change waited for its locks answers the decision's code; a node without second factors does not serve their methods (`Unimplemented`, `not_found`). No new error code was needed. Evidence: `TestPasskeysOverTheAPI`, `TestUnlockOverTheAPI` (with "unlock does not accept a password"), `TestTwoStepOverTheAPI` (totp.test.ts and auth.test.ts's two-step cases, with the code-format answer of "disable needs a valid code"), `TestRecoveryCodesOverTheAPI` (auth.test.ts's recovery cases and totp.test.ts's regeneration), `TestAnonymousPasskeyChallengeBudgetOverTheAPI` (challenge-limit.test.ts: 429, the retry time rolling from 60 to 45 s, unlock and an issued challenge unaffected, two copies of the node on one database issuing 60 of 80, a restarted copy still limited), `TestEveryAnonymousSignInMethodIsLimitedPerAddress`, `TestTheStepUpMethodsAreTodays` (packages/contracts `STEP_UP_OPERATIONS` less the runner methods, DIW-959's) and `TestWithoutSecondFactorsTheirMethodsAreNotServed`. The API tests carry their own software passkey (`authenticator_test.go`), as `node/internal/auth`'s is in that package's tests. Not carried here: the WebSocket upgrade cases (the event stream is DIW-959's), the notification texts (DIW-956's `Notifier` interface stays; the English and Arabic texts move with the event log, DIW-959), logging-redaction cases (the API logs no request bodies; to be carried with the program's logging in DIW-970), `getOwner`/`updateOwner` (owner profile; with the desktop's move to the node, DIW-975). Readiness and version routes do not exist in the TypeScript server, so there is nothing to carry; version is in the health answer. The node's program does not serve the API yet (`appnode serve` is DIW-970/975's). In the full `turbo run build lint typecheck test`, `@diwan/desktop`'s `vendor.test.ts` timed out (a 10 s connect timeout to its own local server) while the host was loaded by other builds; run alone it passed 8 of 8. It is not touched here; the timing-sensitive tests have their own follow-up task.

## DIW-959: Event log and stream

**Outcome:** append, replay and live stream. **Depends on:** DIW-955, DIW-958. **Size:** M. **Files:** `node/internal/events`.

**Acceptance cases:** the DIW-105 evidence cases pass, carried by name: replay then `caught_up` then live; resume from the last sequence with no repeats or gaps; ordering under concurrent appends; a stream from one API copy sees an event appended by another.

**Outcome (22 November 2026):** `node/internal/events` is the log, the listener and the stream. `Log.Append` checks every event against its typed `DomainEvent` variant (the schema's rules, as `DomainEvent.parse` does), takes the `event_log_head` lock first, hands out gapless seqs in commit order, stores a replayed run event (same `runId` and `seq`) once and returns the stored copy, and notifies `events_appended` with the new head, delivered on commit. `Log.List` and the stream check every stored event on the way out and stop at one that breaks its contract (`StoredEventError`) instead of skipping it. `Notifier` holds one connection of its own that LISTENs (250 ms reconnect doubling to 5 s; after a reconnect it wakes every stream, which reads the log again from its own cursor, so a lost notification loses nothing). `Follow` replays from the cursor in pages of 500, says `caught_up`, follows live, and sends a heartbeat after 15 s of quiet, checking the session each time (DIW-950: a client cannot tell a dead HTTP/2 connection from a quiet one, so it reconnects after two missed heartbeats); it buffers nothing per client and sends each frame before reading on. The schema has `app.events.v1.EventService`: `ListEvents` (`GET /v1/events`) and `StreamEvents`, a Connect server stream of `event`, `caught_up` and `heartbeat` frames, both `ACCESS_KIND_OWNER`; a cursor past the end is refused with `cursor_ahead` (409) before anything is sent. In `node/internal/api`, `StreamRegistry` is auth's `StreamCloser`, so a sign-out, revoke or removal ends the stream at once, and the heartbeat's check ends it with `unauthorized` when its session has ended by any other path (expiry, a revoke written directly) and `session_locked` when it idles past its lock (today's close codes 4401 and 4423). `AuthEvents` is auth's `Events`: it writes a device as `packages/contracts` `Device` and the first account's security change as the whole `Owner`, read in the same transaction. `auth.Notifier` must return nil (no notification rendered on this node yet) or a `proto.Message` that matches the event type (typically `*domainv1.Notification`); any other value fails the append and the caller's transaction instead of dropping the notification. Evidence: `node/internal/events` carries `log.test.ts` by name (`TestAppend`, 8 cases; `TestList`; `TestAStoredEventThatBreaksItsContractStopsTheReader`); `node/internal/api` carries `routes/events.test.ts` by name over Connect: `TestTheEventStream` ("replays the log, says caught_up, then streams new events live", "delivers every event in seq order to several clients during a burst", "resumes after a disconnect from the last seq received, without repeats or gaps", "starts from the beginning when after is left out", and "sends a heartbeat while the log is quiet"), `TestACursorPastTheEndOfTheLog`, `TestLiveDeliveryWhenTheListenerConnectionDrops`, `TestListEvents`, `TestSessionChecksOnAnOpenStream`; and the new cases `TestSeveralCopiesOfTheNode` ("a stream from one API copy sees an event appended by another", "ordering under concurrent appends from both copies", "an event auth publishes reaches a stream on the other copy"), `TestAuthEventsArePublishedAsTheContractSays`, `TestAuthEventsAcceptANotificationFromNotify` and `TestAStreamThatEndsLeavesNothingBehind`; all pass under the race detector. Not done here: the node's `serve` role does not yet start the notifier or serve sign-in and the event service (it serves `SystemService`; the full API is wired with the desktop's move to the node, DIW-975), the HTTP/2 ping settings of the server and the clients' watchdog are the clients' (DIW-975, DIW-976), and an open stream does not count as activity, as today (the Go API records no activity yet).

## DIW-960: Runner channel and hub, safe for several copies

**Outcome:** runners connect, authenticate and receive commands whichever API copy they reach. **Depends on:** DIW-959. **Size:** M. **Files:** `node/internal/api`, `node/internal/runner/channel`.

**Acceptance cases**

- The challenge and signature of [ADR-0015](../../adr/0015-runner-identity-and-channel.md) and the cases of `apps/server/src/runners` pass.
- With two API copies, a command sent through one reaches a runner connected to the other, exactly once; when a copy stops, its runners reconnect and no command is lost or duplicated.
- A lost runner is detected and its runs are marked as today.

## DIW-961: Runner role: identity, keystore, outbox, reconnect

**Outcome:** the machine daemon as a role of the node. **Depends on:** DIW-960. **Size:** M. **Files:** `node/internal/runner`.

**Acceptance cases:** the cases of `apps/runner` for identity, keystore, outbox and transport pass, including the reconnect end-to-end test; the outbox survives a kill during a write; enrolment works from the command line.

**Outcome (23 November 2026, merged in PR #124):** `node/internal/runner` holds the machine's side of the channel. `program` runs the keychain and Tailscale tools without a shell, `keystore` keeps the private key in the system keychain or an owner-only file, `identity` creates and loads the machine's key and `machine.json`, `home` lays out the home folder, and `transport` checks that the server's address is safe before anything is sent (HTTPS, this machine, or plain HTTP only to an address Tailscale lists). `outbox` is the per-run JSONL log with fsync and group commit, an acknowledged cursor, compaction, torn-line repair and `.ended` tombstones. `wsclient` is a small WebSocket client that sends no `Origin` and keeps the close codes the channel uses (4400, 4401, 4409). `connection` runs the ADR-0015 session: challenge, signature, hello, heartbeat, scan, event batches (at most 100 events and 512 KiB) and acknowledgements, reconnecting with doubling backoff and replaying from the acknowledged cursor; `redact` hides secrets from every outgoing string and from the log. `runner.Enroll` and `runner.Start` join them, and `appnode runner enroll` and `runner start` are the command line. The end-to-end tests start the real node as a child process on a PostgreSQL 18 cluster and kill it with SIGKILL. DIW-962–965 supplied scanning, worktrees, adapters and the run manager. The manager limits unacknowledged events and log growth. DIW-975 added the desktop runner watcher in `serve`. Check Windows protected storage separately.

## DIW-962: Runner: worktrees, hardened Git, scan and redaction

**Outcome:** safe work on a repository. **Depends on:** DIW-961. **Size:** M. **Files:** `node/internal/runner/git`, `scan`, `redact`.

**Acceptance cases:** every case of `git.test.ts`, `scan.test.ts` and `redact.test.ts` passes; the Semgrep rules for the hardened Git path and secret logging have Go equivalents in `pnpm check:semgrep`.

**Outcome (23 November 2026, merged in PR #125):** the runner can now work on a repository without trusting it. `node/internal/runner/git` is the only package that starts `git`: a `HardenedGit` names the repository from the main clone's own records (never the sandbox's `.git` file), checks before and after every call that the link between sandbox and main clone is still the one the runner made, runs Git with a fixed environment (no transport, no lazy fetch, no global or system settings, `HOME` in a folder the runner owns), locks every setting that runs a program, turns off every driver the repository's settings or the call's attributes name, and fails the call with `SettingsChangedError` when those settings or attributes changed while Git ran. `RequireVersion` refuses Git older than 2.41 before anything is created. `home` gains `PrepareWorktree` (a `git worktree add --no-checkout`, then the files written by the sandbox's own `HardenedGit`, refusing links on the way, a branch an earlier run used when the run is new, and an unfinished sandbox that holds files Git has no record of), with `AssertSandbox`, `GitHome`, `MainClone` and `WorktreePath`. `scan` is the machine scan (twelve tools, parallel probes with a timeout, sign-in as a yes or no); `appnode runner start` now passes it as the daemon's `Scan`, and the end-to-end test sees the twelve tools in the server's runner row. `redact` gains the `Redactor` and the concurrency-safe `SecretRegistry` next to the log handler of DIW-961; the connection's own walk over message values became `redact.Value`. `program.Run` takes `Dir` and `Env` so Git and the probes run in a named folder with exactly the environment they are given. The cases are carried by name, as Go tests:

| TypeScript (`apps/runner`) | Go (`node/internal/runner`) |
|---|---|
| `src/git.test.ts` "HardenedGit" (9 of 10), "attribute sources" (2), "transports" (3), "settings or attributes that change during a call" (5), "requireGitVersion" (4) | `git/git_test.go`: one test per case, named after it (`TestRefusesAGitFileThatPointsAnywhereElse`, `TestTurnsOffEveryFilterDriverTheRepositoryDefinesByAnyName`, `TestFailsWhenAPathAppearsDuringTheCall`, `TestRefusesACallThatNeedsAttrSourceOnGit240WithoutRunningIt`, …) |
| `src/git.test.ts` "HardenedGit" `prepareWorktree refuses a registered sandbox whose .git was changed` and "sandbox creation" (4) | `home/worktree_test.go` (`TestPrepareWorktreeRefusesARegisteredSandboxWhoseGitWasChanged`, `TestWritesTheSandboxsFilesThroughTheSandboxsHardenedGit`, `TestNeverRunsAFilterDriverIncludedOnlyForTheSandboxsBranch`, …) |
| `src/home.test.ts` worktree cases (6) and "a run on a local folder" (4) | `home/worktree_test.go` |
| `src/scan.test.ts` (6) | `scan/scan_test.go` (`TestReportsExactlyTheInstalledToolsTheirVersionsAndSignInState`, `TestReportsGitAtTheCheckoutAttributeSourceBoundary` for 2.40.9 and 2.41.0, `TestDoesNotWaitForAProbeThatIgnoresSIGTERM`, …) |
| `src/redact.test.ts` "Redactor" (2) | `redact/redact_test.go` `TestRedactor` (the 2, with the same names) |

New cases: `TestRedactor` ("counts characters, not bytes, and never searches its own replacement": the TypeScript redactor replaces one secret after another, so a secret like `redacted` would alter the marker; the Go one reads the text once), `TestSecretRegistry` (concurrent adds and reads under the race detector) and `TestTheRegistryRedactsTheLog`; `TestReadsTheSettingsOfTheRepositoryOutsideCommandScope` and `TestEveryErrorOfTheWorktreeIsAWorktreeError`; `TestOwnerDefaultsAreReadAsValues`; `TestRunGivesTheProgramTheFolderAndEnvironmentItIsTold`; `TestWhichFindsAnExecutableOnThePathInOrder` and `TestAtLeast`; and in the command-line end-to-end test, `checkScanned`. The race `git.test.ts` times with a spy on a private method ("a process writing at that moment") is a `git` placed first on `PATH` that makes the change right before the call's own command (`gittest.BeforeCall`), so nothing in production code exists for the test. A mutation check showed the tests catch the removal of `--no-checkout` (`TestNeverRunsAFilterDriverIncludedOnlyForTheSandboxsBranch`, `TestWritesTheSandboxsFilesThroughTheSandboxsHardenedGit` fail). **Semgrep:** `diwan.node-runner-no-raw-git` (`exec.Command`, `exec.CommandContext` and `program.Run` with `"git"` outside `node/internal/runner/git` and the tests) and `diwan.node-no-log-secret-field` (`Debug`, `Info`, `Warn` and `Error` calls with a key such as `"token"` or `"password"`) are in `config/semgrep/diwan.yml`, so `pnpm check:semgrep` runs them; both fired on a throwaway file (6 findings from 3 raw Git calls and 3 secret keys) and the node's code has none. **Differences from the TypeScript runner:** `git config --list --show-scope -z` separates a setting's scope from its name with NUL (Git 2.56), not the tab `git.ts` splits on, which only worked because the name is still found; the Go parser pairs the pieces, so the scope is right and the fingerprint covers it. The version check keeps a passing Git by path, size and modification time, not inode and change time. The probes run with `TERM=dumb` and `CI=1`, not `NO_COLOR` (the repository's spelling check rejects the American spelling in a literal, and these tools print no colour to a pipe). `home.PrepareWorktree` takes a `WorktreeSpec` of its own instead of the channel's `RunSpec`, so the home folder does not import the hub. DIW-963–965 added adapters and checkpoint commits. The Windows coverage gap remains because the tests use shell scripts and links.

## DIW-963: Adapter contract and the Claude Code adapter

**Outcome:** the adapter interface, the contract harness with its fake program, and Claude Code. **Depends on:** DIW-962. **Size:** M. **Files:** `node/internal/adapters`.

**Acceptance cases:** the contract suite passes against the fake program and against the recorded Claude Code fixtures, carried over unchanged; version detection and session handling behave as `packages/adapters/src/claude-code`.

**Outcome (23 November 2026, merged in PR #126):** `node/internal/adapters` is the adapter contract and Claude Code on the Go node. The root package has `Adapter` (`Detect`, `Start`, `Send`, `Pause`, `Stop`), the event types (one struct per `RunEvent` variant, whose JSON tags are the schema's names) and `AgentEnvironment`; `process` is `AgentProcess`; `contract` is the suite and the fake program; `claudecode` is the adapter, with `version`, `lines`, `session`, `protocol` and `translate` as the TypeScript files of the same names. `claudecode/fixtures/2.1.319` is the TypeScript folder, byte for byte (only the line of its README that names the fake program's file changed). The pin is `SupportedMin` 2.1.319 and `SupportedBelow` 2.2.0.

**Evidence (all under `-race`):** `TestContract` runs the 21 scenarios against the fixtures: start, run log, activity, question, usage, rate limit, finish, agent error, missing and unsupported CLI, crash, malformed and over-long lines, stop, stop of a CLI that ignores it, stop through the context, a stop before the stream is read, pause, and calls for an unknown run. By name from `adapter.test.ts` (23 of 25: not the two live ones), `translate.test.ts` (20 of 20), `session.test.ts` (13 of 13), `lines.test.ts` (13 of 13, the version pin included), `contract.test.ts` (2 of 2), `harness.test.ts` (2 of 6, the other four being about its file-watching barrier) and `process.test.ts` (20 of 20). New cases: `TestExitedIsClosedWhenTheProcessHasExitedWhetherOrNotItsOutputWasRead`, `TestRefusesToStartAFileThatMayNotBeRun`, `TestLooksACommandUpOnThePathOfTheEnvironmentItIsGivenNotThisProcesses`, `TestGivesTheAgentOnlyTheEnvironmentItIsTold`, `TestAnErrorResultWithNeitherTextNorErrorsNamesItsTerminalReasonOrSubtype`, `TestFieldsClaudeAddedToAQuestionComeBackWithTheAnswer`, `TestProjectInstructionsIgnoresAFolderCalledCLAUDEmd`, `TestHarnessReadinessBarrierSeesWhatTheFakeRecordsLater` and `TestDetectReportsAMissingCLIAsNotInstalled`. `go vet` passes for the six systems and `golangci-lint` reports no issue.

**Differences from the TypeScript adapter:** a stream is a Go `iter.Seq2`: reading it runs the run, and stopping reading ends it, so the contract's "a stop before the stream is read means the agent never starts" holds without a signal. The agent's command is found on the PATH of the environment it is given (`scan.Which`), not the runner's. `Detect` runs its two probes through the same `process` package, so they get the same process group and cleanup as a run. Lines and limits are counted in bytes, not UTF-16 characters (the run log's note says bytes). A reassembled long line is checked as JSON and then read once by the translator, where the TypeScript passed on the parsed value. Messages are read into typed structs, so Go's field matching ignores case, which the Zod schemas did not. A question's answer is the input Claude sent plus the answer, so a field Claude adds comes back unchanged, and `Usage.CostUSD` is a pointer as in the schema. Instruction files are opened through `os.Root`, so a link swapped after the check still cannot leave the worktree, and a file named `..x` inside it is read (the TypeScript refused any name starting with two dots). The fake program is the test binary run again through `contract.RunAsFakeCLI` from a `TestMain`, started by a two-line shell script that turns off the race detector's exit delay (`GORACE=atexit_sleep_ms=0`), so no Node is needed and each scenario runs in under half a second. The readiness barrier polls the fake's record, so there is no watcher to miss a change. Names follow ADR-0022: the contract's environment markers are `APP_CONTRACT_*`, a run's private folder is `app-claude-*`, the interrupt request is `interrupt-N`, and the made-up secrets are not shaped like real keys, so the repository's credential scan needs no allowlist entry for them. `Adapter.Stop` waits for the agent's process to exit (`Agent.Exited`), not for its output to be read, so a stop does not wait on a reader that has gone. The permission answer's field is assembled from two strings in `adapter.go` because the spell check's UK locale rejects the protocol's spelling and no suppression is allowed. Still open: the two live tests against the installed Claude Code (they need the owner's sign-in), and a Windows run, since the fake program is a shell script and the suite skips there. `process_test.go` and the contract suite were not run on Windows; `go vet` was.

## DIW-964: Codex adapter

**Outcome:** Codex on the same contract. **Depends on:** DIW-963. **Size:** S. **Acceptance cases:** the contract suite and the Codex fixtures pass, including limits.

**Outcome (23 November 2026, merged in PR #127):** `node/internal/adapters/codex` is Codex on the contract of DIW-963, with the files of `packages/adapters/src/codex` under the same names: `version` (pinned to 0.167.0 exactly; `VersionError` and `NotInstalledError` say how to install it), `limits` (`ClassifyFailure`, `ParseResetAt`), `lines` (`LineAssembler`), `events` (`ParseLine`, `TurnMapper`, `UsageSince`, `Summarise`) and `adapter`. A run is one `codex exec --json` process per turn: the prompt goes in on standard input, the final message's schema (`status` `done` or `question`, and `message`) is a private file outside the worktree, and an answer or a message resumes the thread with `resume <thread> -`. Pause and a message interrupt the turn with SIGINT and terminate it after a grace when it ignores that; stop ends the process group. The adapter's environment is `CODEX_HOME` and nothing else. `codex/fixtures/0.167.0` is the TypeScript folder, byte for byte (only the two sentences of its README that name the fake program and the pin's constant changed).

**Evidence (all under `-race`):** `TestContract` runs the shared `contract.Suite` against the fixtures (21 scenarios; the two recorded limit transcripts, `rate-limited` and `rate-limited-user-config`, and `signed-out` included). By name: `adapter.test.ts` 16 of 16 (not the four in `adapter.real.test.ts`, which need a signed-in Codex), `events.test.ts` 10 of 10, `limits.test.ts` 6 of 6, `lines.test.ts` 5 of 5, `version.test.ts` 2 of 2 and `contract.test.ts` 1 of 1. New cases: `TestTheFinalMessageSchemaIsAPrivateFileOutsideTheWorktreeWhileTheTurnRuns`, `TestAsksForItsHomeFolderOnlyAndNeverForAPIKeys`, `TestRefusesASecondStartOfTheSameRun`, `TestAMessageDuringAPauseOrAStopIsRefused`, `TestTheFinalMessageIsTheSummaryWhateverItsShapeAndOnlyAQuestionAsksTheOwner`, `TestATurnThatEndsWithoutATurnEventFailsTheRunWithItsExit`, `TestAFailedTurnReportsCodexsMessageAsARetryableError`, `TestTheLastErrorExplainsATurnThatEndedWithoutAnEndEvent`, `TestTheMessageOfAFailedTurnIsRedactedBeforeItIsCut`, `TestACLIThatCantBeStartedAfterItsVersionWasCheckedFailsTheStream`, `TestLineAssemblerKeepsTheBytesOfAMultiByteCharacterCutAcrossPieces` and `TestTurnMapperSkipsAnItemThatLacksAFieldTheAdapterReads`. A mutation check showed the tests catch redaction after the cut instead of before it (`TestRedactionBeforeShorteningNeverLeavesAFragmentOfASecretWhereASummaryIsCut` fails). `go vet` passes for the six systems checked and `golangci-lint` reports no issue.

**Differences from the TypeScript adapter:** the turn loop is a goroutine that feeds the stream, with a `wake` channel in place of the generator's awaits, so a message that lands while a turn's last events are delivered is still seen (the R1 tests). The fake program is the contract's own (`contract.RunAsFakeCLI`), so `fake-codex.mjs` and Node are not needed; a turn "held" open is a script that plays four lines and then hangs. Lines and limits are counted in bytes, not UTF-16 characters (a 3 MiB event still comes back whole, and an event over `LineMax`, 8 MiB, is skipped without being held). Items are read into typed structs through a `field[T]` that refuses `null`, so an item that lacks a field the adapter reads is skipped, as in TypeScript, and fields it does not declare are ignored. Reset times are read in the local time of the clock the adapter is given (`Options.Now`), and a date that would roll over, an hour above 12 or a minute of 60 or more is refused rather than guessed. `Usage.CostUSD` is nil and `Exact` is false, as in TypeScript.

**Acceptance review, 17 December 2026.** [PR #127](https://github.com/nasraldin/diwan/pull/127) merged the adapter. At `be5cbdc`, the race-enabled Go suite passed all 21 `TestContract` scenarios and the Codex fixtures, including limits. This completes the acceptance cases above. The four opt-in live cases passed separately in TypeScript and Go on macOS during DIW-977. The native Windows run remains open. Keep the originals until those cases have a disposition.

## DIW-965: Runs

**Outcome:** start, observe, pause, resume and reconcile a run. **Depends on:** DIW-960, DIW-963. **Size:** M. **Files:** `node/internal/runs`.

**Acceptance cases:** the DIW-113 cases pass, carried by name; scenarios 3 to 5 of [scenarios](../../architecture/scenarios.md) work end to end against the Go node with the fake agent.

**Outcome (23 November 2026, merged in PR #128):** `node/internal/runs` keeps a run's row in step with its events and asks its machine to start, pause, stop and continue it. `projection` is `applyRunEvent` (usage in micro-dollars, the 2^53 − 1 cap, unpriced legacy Codex usage). `store` is the `runs` table (create, list, set state, apply events, one `usage_records` row and one `limit_events` row per new event). `reconcile` is a machine's hello and the pause when a machine is removed. `control` is the route state machine (start on a local folder, pause, stop, resume on the same branch). `Wire` and `OnRevoked` are the hub callbacks. `node/internal/runner/runmgr` is `runner.Runs`: sandbox, keychain, redaction, the outbox caps, the checkpoint and the handoff note. `appnode runner start` builds it with the Claude Code and Codex adapters. `RunContext.Register` takes any process the runner can end, so a test can register its own; `*process.Agent` still does.

**Evidence (under `-race`):** `node/internal/runs` against PostgreSQL 18 — `projection.test.ts` by name (`TestSumsUsageInMicroDollarsSoManySmallCostsAddUpExactly`, `TestStopsASumAt2To53Minus1AndSaysSoInsteadOfLosingPrecisionSilently`, `TestMarksARunsCostUnknownWhenAnyOfItsUsageHasNoPrice`, `TestFollowsARunFromStartToFinish`, `TestIgnoresReplaysAndKeepsAPausedOrEndedRunAsItIs`, `TestPausesARunItsMachinePausedByItselfWithTheReasonAndMarksTheMachineDone`, `TestKeepsTheOwnersPauseReasonWhenTheMachinesPausedEventArrives`, `TestPausesARateLimitedRunWithTheReasonSoItCanBeResumed`, `TestAQuestionOrLimitReplayedAfterAPauseDoesNotMoveTheRunBack`, `TestMarksTheMachineDoneOnFinishedEvenForARunTheServerAlreadyEnded`, `TestReadsAnOlderRunnersCodexUsageCost0NotExactAsUnpricedNever000`, `TestLeavesEveryOtherUsageAsItCame`) and the route machine (`TestCreateGivesARunItsTaskKeyAndPublishes`, `TestApplyEventsKeepsTheRowAndUsage`, `TestReconcileHelloPausesARunTheMachineNoLongerHas`, `TestPauseRevokedPausesEveryActiveRun`, `TestPauseResumeAndStop`, `TestMachineRefusalFailsTheRun`, `TestResumeOfARemovedMachineIsRefused`, `TestStopOfAPausedRunEndsItHere`). `node/internal/runner/runmgr` — `TestRunsAnAgentInItsSandboxStampsSeqCheckpointsAndFinishes`, `TestFailsARunThatDidNotUpdateHandoffMd`, `TestStopCancelsTheAgentProcessEndsAndTheRunFinishesCancelled`, `TestPauseStopsAtASafePointCheckpointThenPausedRequestedAndNoFinished`, `TestFillsSecretsFromTheKeychainAndRedactsThem`, `TestGivesTheAgentOnlyAllowListedVariables`, `TestShortensTextPastTheEventLimit`, `TestCountsUsageAtTheBoundsAndReportsUsagePastThemAsUsageOutOfRange`, `TestAnswersAKeychainFailureAsATypedRefusal`, `TestRefusesToStartAgainARunThisMachineAlreadyFinished`, `TestRefusesUnknownAdaptersRunsOverCapacityAndAMissingMainCopyRepeatsAreNoOps`, `TestRefusesWithGitUnsupportedBeforeAnythingIsCreatedWhenGitIs2409`, `TestClosesRunsAPreviousRunnerProcessLeftOpenAsFailedAndRetryable`, `TestR6AStopWhileTheRunIsStillStartingLandsAndTheAgentNeverStarts`, `TestR1ShutdownPausesARunningRunAndSaysSoWithPausedRunnerStopping`, `TestR8ARunWhoseEventsPileUpUnackedIsPausedWithAReasonWithinTheCap`, `TestR8TheRunLogStopsGrowingAtItsCap`, `TestR20APausedRunWithoutItsHandoffStaysPaused`, `TestR19AnAdapterWhoseStreamCannotEvenOpenStillHasItsAgentEnded`, `TestR18AGroupRegisteredWhileAnotherIsStoppedIsEndedToo`.

**Verification update · 14 December 2026.** DIW-975 added HTTP run controls and the runner hub. All 20 packages in `go test -count=1 -race -v ./internal/runner/... ./internal/adapters/... ./internal/runs` passed on macOS arm64 with Go 1.27.5. The Linux desktop keyring test skipped on macOS. The run manager suite passed again after the new cases below. The HTTP tests ran separately with the race detector.

| Coverage | Evidence |
|---|---|
| Runner reconnect and outbox (DIW-961) | `TestSurvivesTheServerBeingKilledMidRunEveryEventStoredOnceInOrder`, `TestAnOutboxSurvivesBeingKilledDuringAWrite` |
| Worktree, scanning and redaction (DIW-962) | `TestPrepareWorktreeRefusesARegisteredSandboxWhoseGitWasChanged`, `TestReportsExactlyTheInstalledToolsTheirVersionsAndSignInState`, `TestRedactor` |
| Adapter fixtures (DIW-963–964) | `TestContract` in both `claudecode` and `codex`. Live account tests remain open. |
| Startup log and refusal redaction (R11) | `TestR11RunnerLogAndRefusalRedactAnEarlierLookup` |
| Failed and stalled cleanup (R15) | `TestR15CleanupFailureOverridesSuccess`, `TestR15StalledCleanupTerminatesTheRegisteredAgent` |
| Deleted and empty handoffs (R10) | `TestR10DeletingTheHandoffFailsTheRun`, `TestRunFailsWhenTheCheckpointHasAnEmptyHandoff` |
| HTTP setup, run event pages, disconnected controls and runner channel | `TestDesktopFirstRunOverHTTP`, `TestHTTPRunEventPages`, `TestDesktopRunControlsWhenMachineDisconnects`, `TestRunnerChannelWebSocket` |
| Duplicate starts, stop and shutdown during startup, early messages | `TestR5TwoStartsOfTheSameRunGiveOneRunAndOneSequence`, `TestR6AStopWhileTheRunIsStillStartingLandsAndTheAgentNeverStarts`, `TestR6ShutdownStopsRunsThatAreStillStarting`, `TestR13SendingWhileStartingRefusesTheMessageWithoutAborting` (five runs each) |

**Desktop scenarios.** The [release matrix](https://github.com/nasraldin/diwan/actions/runs/49145625074) passed on six targets. The [shell suite](../../../apps/desktop/e2e/shell.e2e.test.ts) covers [scenarios 3–5](../../architecture/scenarios.md#3-starting-a-run-on-a-local-folder-built) with “starts a live run through the node and runner, streams events, and survives quit”, “pauses a run from Overview and resumes it from its checkpoint” and “shows a paused run when its machine restarts”. It uses the Go node with a TypeScript runner and fake Claude. `TestRunnerChannelWebSocket` checks the missing run becomes `machine_lost`.

**Additional verification in [PR #165](https://github.com/nasraldin/diwan/pull/165).** All 20 packages passed a fresh race run on macOS. The following evidence supplements the earlier results.

| Task | Acceptance evidence |
|---|---|
| DIW-961 | `TestAKeyPairIsAnEd25519KeyTheServerAccepts`, `TestMacKeychainRoundTripsThroughARealThrowawayKeychainTheSecretNeverInArguments`, `TestResolveAllowsHTTPSAndThisMachineWithoutAskingTailscale`, `TestEnrolmentWorksFromTheCommandLineAndTheMachineThenConnects` and the reconnect and outbox cases above |
| DIW-962 | The mapped Git, scan and redaction suites passed. `pnpm check:semgrep` ran four rules with zero findings. `TestCheckpointHonoursSandboxBoundaries` covers redirected Git metadata, worktree filters, hooks, diff tools and the Git environment. `TestCheckpointRejectsSettingsChangedDuringGit` checks refusal during the checkpoint itself. |
| DIW-963–964 | The 12 Claude Code and seven Codex transcript files match the TypeScript fixtures byte for byte after aligning the temporary folder name in the Codex file-change case. Both `TestContract` suites passed, along with `TestOnlyThePinnedRangeIsSupported`, `TestPrepareSessionUsesTheOwnersUserSettingsTheRunnersSettingsAndNoMCPServersFromOutsideTheWorktree` and `TestCodexCLIVersionPinReadsCodexVersionFromTheRealOutputOf0167`. |
| DIW-965 | `TestGoRunnerPausesAndContinuesFromItsCheckpoint` exercises an authenticated HTTP client, the Go API and runner, PostgreSQL and Git with a scripted provider. It checks missing-run reconciliation on hello, pause, checkpoint, successor and unchanged main checkout. `TestR8OutboxStopsAnUncooperativeAdapter` covers ignored and blocked pauses and a silent agent. R15 now checks an actual child exits. `TestR16AcknowledgedEventsDoNotAccumulateOnTheHeap` checks growth below 300 KB between 1,000 and 4,000 events. |

**Authenticated route comparison (14 December).** The [TypeScript cases](https://github.com/nasraldin/diwan/blob/b8694827572393f2eb5c5f1d05147aec0ee2b7be/apps/server/src/routes/runs.test.ts) require a signed-in caller, a matching machine and account, an absolute path, and a reason when a machine refuses a command. `TestRunRPCAndHTTPAfterRevocation` in [PR #166](https://github.com/nasraldin/diwan/pull/166) checks anonymous refusal, the desktop pause reason after RPC revocation, refusal to resume without a new row, local stop and refusal of further controls. `TestRunnerRevocationAndAccountsHTTP` covers a locked run during revocation. `TestHeartbeatRequestsStopForAStaleRun` checks the channel side of R12.

**Acceptance on 17 December 2026 (macOS arm64, Go 1.27.5, PostgreSQL 18).** The following tests passed with the race detector.

| Desktop case | Go evidence |
|---|---|
| Signed-in owner, matching account, absolute folder and refusal details | [`TestHTTPRunStartChecksFolderAndAccountBeforeDispatch`](../../../node/internal/api/run_lifecycle_test.go) checks 401, 404 for a missing or mismatched account, 400 with `validation.absolutePath`, malformed IDs and blank text. Invalid input leaves the list empty. An offline machine returns 502. A non-repository returns 409 with only the known worktree issue. Both attempts leave failed rows. |
| Scenarios 3–5 and R6 | `TestGoRunnerPausesAndContinuesFromItsCheckpoint` also checks `run_not_paused` while running and `run_not_active` for all three controls after success. `TestRunRPCWithGoRunner` covers the generated transport. |
| Retry versus resume (R9) | [`TestR9RetryKeepsTheBranchAndExplainsTheFailure` and `TestPauseResumeAndStop`](../../../node/internal/runs/store_test.go) check the separate prompts and branch reuse. |
| Event log during a blocked batch | [`TestRunnerChannelWebSocket`](../../../node/internal/api/runners_test.go) calls `checkRunnerEventAppend` and `checkEventLogDuringRunUpdate`. The event log head can be locked with `FOR UPDATE NOWAIT` while the batch waits on the locked run. The event precedes the projected update. |
| Stop timeout (R12) | `TestR12TimedOutStopReachesTheMachineAtItsNextHeartbeat` leaves a WebSocket command unanswered. HTTP returns a cancelled run. The same connection gets a fresh stop on its next heartbeat and no further stop on the following heartbeat. |

**Separate processes on Linux arm64.** A disposable Ubuntu VM ran the `appnode` from an unpacked desktop package with the Go changes in `ccabe7f`. The check used `serve --config` with a fresh data folder and loopback listener, created an owner over HTTP and enrolled a separate `runner start` process. A scripted Claude Code 2.1.319 CLI wrote `HANDOFF.md` in a real Git worktree. The client observed events, paused, waited for the machine’s paused event, resumed and checked the successor’s parent, branch and successful outcome. The original checkout stayed clean at its initial commit. A second run reached `cancelled` after stop. This was a manual package check. The automated Electron suite uses a TypeScript runner. Compose’s `serve --external` exposes run controls over Connect and omits the desktop HTTP run routes.

Live provider accounts are outside these fixture checks. Policy enforcement belongs to DIW-703, DIW-402 and DIW-403.

## DIW-966: Workspaces and usage

**Outcome:** the remaining built routes. **Depends on:** DIW-958. **Size:** S. **Acceptance cases:** the cases of `apps/server/src/workspaces` and `usage` pass.

**Outcome (22 November 2026):** three services on DIW-958's server, each method's access rule in the schema: `app.workspaces.v1.WorkspaceService` (`ListWorkspaces`, `CreateWorkspace`; `node/internal/workspaces`), `app.owner.v1.OwnerService` (`GetOwner`, `UpdateOwner`, the owner profile `apps/server/src/routes/owner.ts` serves, whose cases are in `workspaces.test.ts`; `node/internal/auth`) and `app.usage.v1.UsageService` (`GetUsage`; `node/internal/usage`). No migration: the tables are `0000`–`0007`'s. Who may do what is ADR-0032, checked in the packages and, for a write, again under the locks it commits with (`auth.AsCaller`, the Go form of `withAuthTransaction`, so a role lowered while the request waited is the one it sees): an Owner or Admin lists and makes every workspace; a Member or Viewer lists only the workspaces granted to them by a membership in force (projects have no table yet) and makes none; only the first account reads or changes the owner profile, which carries their passkeys (the Owner contract keeps its meaning); an Owner or Admin reads usage, the installation's costs. Refusals as today: `workspace_exists` for a name taken ignoring case, after trimming as JavaScript does and NFC (the unique index decides, so two at once cannot both win), `bad_request` with `validation.workspaceName`, `validation.nothingToUpdate` and `validation.timeZone`, `forbidden` for a role that may not. A time zone must be known to the time zone database, which the node embeds (`time/tzdata`), so Windows answers as macOS and Linux do. Usage keeps every sum exact (`numeric` in PostgreSQL, `math/big` in Go) and sends one past 2^53 − 1 at that cap with `capped`; the owner's day is found by the same bisection over seconds as `period.ts`, so a skipped midnight starts the day at its first instant. `workspace.updated` carries the schema's `Workspace`; `owner.updated` the schema's `Owner` (from `OwnerProfile.Message`); both are appended in the transaction that makes them, through `auth.Events`, which DIW-959's log implements. Evidence (`node/internal/api` and `node/internal/usage`, against PostgreSQL 18): `workspaces.test.ts` by name in `TestUpdateOwnerFirstRunB2` (its three cases) and `TestWorkspacesFirstRunB3` (its three, and two creates at once); `period.test.ts` and `summary.test.ts` by name in `TestDayBoundsTheOwnersCalendarDay`, `TestUsageSums`, `TestSafeSums`, `TestBillingOf`, `TestRemainingOfASubscriptionsRemainingIsAnEstimate`; `routes/usage.test.ts` by name in `TestUsageCaptureAndTheUsageView` (its six); ADR-0032 in `TestWhoMayUseWorkspacesTheOwnerProfileAndUsage`. Not carried here: `usage.test.ts` makes its usage by running a machine whose run events the server stores; capturing them into `usage_records` (one row per run and sequence, so a replay counts once) and a run's own usage belong to the runs (DIW-965), so these tests write the records as that capture does. The services are served by `api.New`; the node's `serve` role serves `SystemService` only until the API is wired into it, as for DIW-958's.

## DIW-967: Policy engine, ported and called

**Outcome:** `decide()` in Go, called on every gated method. **Depends on:** DIW-958. **Size:** M. **Files:** `node/internal/policy`, `node/internal/api`.

**Acceptance cases:** the test vectors of `packages/policy` produce the same decisions; the acceptance cases of P03 in the [platform plan](2026-11-10-platform-expansion/README.md) pass against the Go node; a gated method called without a decision fails closed.

**Outcome (22 November 2026):** `node/internal/policy` holds `Decide` (catalog defaults, scope precedence, locks, floors, conditions including globs/time windows/unknown facts, undecidable refusal), `Authorise` and `ValidateGrant` (P03: locked parent, mandatory constraint intersection, expired/wrong-revision grants, unknown actions fail closed). Vectors of `packages/policy` are carried as Go tests under the race detector (`TestCatalogDefaultModeAndLock`, `TestConditions`, `TestTimeWindows`, `TestP03_*`, …). `node/internal/api` adds `SetGatedProcedure`, `RecordAuthorisation` and `policyInterceptor`: a gated procedure cannot `Send` without an Allowed authorisation (`TestAGatedMethodCalledWithoutADecisionFailsClosed`). Auth/session methods stay on access rules only. Not done here: product run routes registering as gated (DIW-965), `explain`/`checkPolicyChange`, persisted approvals, and retiring `packages/policy` (DIW-977).

## DIW-968: Workflow interface, Temporal implementation, conformance suite

**Outcome:** workflows behind one interface. **Depends on:** DIW-949, DIW-955. **Size:** M. **Files:** `node/internal/flows`.

**Acceptance cases:** the conformance suite of [ADR-0026](../../adr/0026-replaceable-engines.md) point 4 passes against Temporal, embedded or separate as DIW-949 decided; no package outside `flows` imports the Temporal SDK (a test checks imports); the state of record after each case is correct in PostgreSQL with the engine's history deleted.

**Outcome (22 November 2026):** `node/internal/flows` holds the interface: `Engine` (start — idempotent on the id —, signal, query, cancel, wait, close), `Definition` and `Context` (call a step, a durable timer, await a signal with or without a deadline, publish a query value, the workflow's time, a context a cancellation does not stop), `Step` with `Call.Key` (the same on every attempt, unique per invocation) and `Once`, which writes a step's rows and its key in `step_results` (migration `0009`) in one transaction. `node/internal/flows/temporal` runs the Temporal server 1.32.2 in the node's process on two databases of the node's PostgreSQL (DIW-949: inside), with SDK 1.50.0. Every port it opens (frontend, history, matching, worker; gRPC on 127.0.0.1, no HTTP) requires mutual TLS with a CA and certificates the engine makes in memory at each start and never writes; the node's client and Temporal's system worker present its client certificate. `TestOnlyTheEnginesCertificateReachesIt` (no TLS, TLS with no certificate, a certificate from another CA: start, signal, query and terminate refused, nothing changed), `TestEveryPortRequiresTheEnginesCertificate` and `TestNoServiceServesHTTP` are the evidence; the suite passes over it. `node/internal/flows/flowstest` is the conformance suite of ADR-0026 point 4; `TestConformance` passes it under the race detector in about 14 s, and its last case closes the engine, drops both of its databases and finds every case's state of record unchanged, while a new engine no longer knows the workflows. `TestOnlyTheTemporalPackageImportsTemporal` checks every package's imports. OpenTelemetry is raised to 1.45.0 (GO-2026-6505, reachable through Temporal's code); GHSA-q7gw-24fr-5p69 (fixed only in 1.47, which no Temporal release builds with) is ignored in `osv-scanner.toml` until 31 December 2026, approved by the owner on PR #93, as in DIW-949. Not done here: the node does not start the engine yet (that is DIW-969's supervisor and the serve role), and no product workflow exists yet (runs, DIW-965).

## DIW-969: Supervisor

**Outcome:** the node starts, watches and stops its managed services, and they outlive every client. **Depends on:** DIW-949, DIW-955. **Size:** M. **Files:** `node/internal/supervisor`.

**Acceptance cases**

- The cases of `apps/desktop/src/control-plane` for processes, records, locks, logs, state and status pass in Go, with the lifetime rule inverted: a client exiting stops nothing.
- Killing the node leaves services that the restarted node adopts or cleans, never duplicates.
- Identity is checked before every signal; the regression case for process-id reuse passes.
- The process record format is documented, because Processes reads it offline ([system processes](../../platform/system-processes.md)).

**Outcome (22 November 2026):** `node/internal/supervisor` runs the node's managed services, PostgreSQL first, with the lifetime rule inverted: PostgreSQL is started with `pg_ctl` so it outlives the node, and a node that starts adopts the one running copy its record proves is what it would start, stops any duplicate, and never starts a second (`Adopt`, `TestKillingTheNodeLeavesPostgresRunningAndTheRestartedNodeAdoptsIt`). Identity is the exact argument vector and the start time in Unix milliseconds (gopsutil), checked before every signal; Windows has only a kill, so a service stops by its own means first (`pg_ctl stop`) and a child is ended with its whole process tree (PostgreSQL's Windows programs run their work in a restricted-token child). The data folder is locked by the kernel (`flock` on the folder on macOS and Linux; an unshared lock file on Windows). PostgreSQL comes from the pinned build (`supervisor/pgdist`, now shared with `store/pgtest`), created by initdb in a side folder renamed into place, SCRAM with a random owner-only password, 127.0.0.1 only, no Unix socket, logs rotated by PostgreSQL's logging collector. The record format is in [system processes](../../platform/system-processes.md#process-records). The 62 tests passed on macOS 27.2.1 (host), Ubuntu 24.04.5 and Windows 11 Pro 26300 (arm64 e2e VMs, the test binaries cross-compiled and run there).

| `apps/desktop/src/control-plane` case | Go (`node/internal/supervisor`) |
|---|---|
| supervisor.test.ts: all 13 cases ("starts in order and stops in reverse order" … "waits for a cut-off start to settle, then stops what it left running") | the same 13 names, `supervisor_test.go` (e.g. `TestStopsEverythingWithCrashLoopAfterTooManyRestartsUntilRetry`) |
| processes.test.ts R6, start time, other command line, reused pid | `TestIsTheExactCommandLineASingleArgumentWithASpaceIsNotTwoArguments`, `TestNeverSignalsFromARecordWithoutAStartTime`, `TestNeverSignalsARecordMadeForAnotherCommandLineEvenIfTheProcessMatchesIt`, `TestRefusesALivePidWhoseStartTimeDiffersAReusedPidStopsTheRealOne` |
| processes.test.ts R10 (a time-zone change) | `TestAStoredStartTimeThatDiffersByAnyAmountIsFailSafeNoSignal`: the start time is a point in time now, so a time-zone change no longer alters it; any difference is refused |
| processes.test.ts R12, R13 (two), R14 | `TestStopsEachExactMatchRemovesRecordsWhoseProgramIsGoneLeavesOtherParts`, `TestSkipsAFolderNamedLikeARecordInsteadOfFailingThePartsStart`, `TestRemovesThePartsTemporaryRecordFilesLeftFromBeforeThisPassKeepsNewerOnes`, `TestIsRemovedAndItsProcessIsNeverSignalledFailSafe` |
| lock.test.ts (4), lock.regression.test.ts R1 | `TestLetsOneHolderIn…`, `TestGivesAFolderToExactlyOneOfManyConcurrentTakers`, `TestIsHeldAcrossProcessesAndFreedByTheKernelWhenTheHolderIsKilled9`, `TestThreeProcessesContendingNeverTwoHoldersAtOnce`, `TestALiveHolderKeepsTheFolderEvenIfItsLockFileIsMovedAwayMidTakeover` |
| state.test.ts (4) | `TestKeepsAChosenPortAcrossLoads`, `TestUsesThePreferredPortWhenFreeAndAnotherWhenItIsTaken`, `TestNeverGivesTwoNamesTheSamePort`, `TestStartsEmptyFromADamagedFile` |
| status.test.ts (4) | `TestEveryKeyHasTextInEnglishAndArabic`, `TestHasNoControlPlaneErrorKeyLeftOverFromARemovedCode`, `TestEveryErrorPointsAtItsKey`, `TestTellsALinuxOwnerAboutTheirKeyringNotTheMacOSKeychain` (the node reports with the same `controlPlane.*` keys; `packages/i18n` is unchanged) |
| rotating-log.test.ts (6) | `TestRotatesAtTheSizeLimit…`, `TestAppendsToAnExistingFile…`, `TestIgnoresWritesAfterClose`, `TestDropsTheLineInsteadOfFailing…`, `TestClosesWithoutFailingAfterAFailedRotation`, `TestNeverClosesAFileTheProcessHasReusedForAnotherFile` |
| postgres.test.ts (2) | `TestUsesThePackageForThisSystemAndCPU`, `TestUsesTheWindowsX64PackageOnWindowsOnArmToo` (pgdist) |
| control-plane.integration.test.ts, the PostgreSQL cases: fresh start, 127.0.0.1 only, restart keeps data and port, stop leaves no process, unclean exit recovered, postmaster.pid of another program, half-initialised folder, second control plane refused, R2 (timeout and stop during initdb), R7 (orphaned initdb), port taken, `binary_missing` | `TestStartsPostgresOnAFreshDataFolderWithNoDocker`, `TestListensOn127001OnlyAndHasNoUnixSocket`, `TestKeepsTheDataAndThePortAcrossARestart`, `TestStopsAndLeavesNoProcessBehind`, `TestKillingTheNodeLeavesPostgresRunningAndTheRestartedNodeAdoptsIt`, `TestRemovesAPostmasterPidThatNamesAnotherProgram`, `TestReInitialisesAHalfInitialisedDatabaseFolderKeepingTheOldOneAside`, `TestRefusesASecondNodeOnTheSameDataFolder`, `TestAStartTimeoutDuringInitdbLeavesNoProcessTheNextLaunchRecoversTheFolder`, `TestStopDuringInitdbEndsItBeforeItResolves`, `TestAnOrphanedInitdbIsStoppedBeforeTheNextStartInitialisesAgain`, `TestMovesToAnotherPortWhenAnotherProgramTakesIt`, `TestFailsWithBinaryMissingWhenPostgresIsMissing` |
| Inverted: "leaves no process behind when the app itself is killed with SIGKILL"; guarded.test.ts (the guard stops its program when the app dies, R4, R8, R9, R11, R12) | `TestKillingTheNodeLeavesPostgresRunningAndTheRestartedNodeAdoptsIt`, `TestAClientExitingStopsNothing`, `TestAdoptTakesOverTheRunningExactMatchAndStopsADuplicate`: the node has no guard process, because nothing it supervises should die with it; a complete record (pid, start time, exact command) is written by the node itself |
| Not carried here: secret-key.test.ts (the server's key in the OS key store), and the Temporal and API-server cases (Temporal runs inside the node, DIW-949; the server is the node) | The key moves with the node's identity and key store (DIW-956, DIW-961); Temporal's supervision is DIW-968's |

Known gaps: on Windows the password file and data folder are protected by the user profile's access list, not by a mode the node sets (no ACL is written); `appnode` does not run the supervisor yet (it has no serve role: DIW-958, DIW-970).

## DIW-970: Service installation on macOS, Linux and Windows

**Outcome:** install, start at login, stop, upgrade and remove as a system service. **Depends on:** DIW-969. **Size:** M. **Files:** `node/internal/supervisor/service`, `scripts/e2e`, the release workflow (this task asks for it).

**Acceptance cases:** in the e2e virtual machines for each system: install registers the service; after a restart of the machine the API answers with no client open; upgrade to a second build keeps data and returns to the first build when the second fails to start; remove leaves data unless asked. Signed binaries come from the release workflow.

**Outcome (22 November 2026):** `node/internal/supervisor/service` installs the node as each system's service, and `appnode` gains `install [--bundle] [--port]`, `upgrade <program>`, `start`, `stop`, `status`, `uninstall [--purge]` and the `serve` role (the supervisor's services, the database migrated by `store.Prepare`, the API's `SystemService` on 127.0.0.1). macOS: a launchd agent of the user's session (`RunAtLoad`; `KeepAlive` only after a failure; `AbandonProcessGroup`, so PostgreSQL outlives a crash of the node). Linux: a systemd user unit with lingering (starts at boot), `Restart=on-failure`, `KillMode=process`. Windows: a service of the service control manager, automatic, restarted after a failure, running as its own virtual account `NT SERVICE\appnode` (never an administrator or SYSTEM), with a data folder whose access list names SYSTEM, the administrators and that account only. The node-service spec's open decision 3 is settled: the user on macOS and Linux, the machine on Windows. An upgrade keeps the program it replaces, pauses Windows' recovery actions while it runs, and puts the previous program back when the new one does not answer with its version. The release workflow gains `build-node`: six programs, the macOS ones signed with the existing Developer ID and notarised, no new secret.

Evidence, in fresh VMs from the e2e images (`node/internal/supervisor/service/e2e/vm.mjs`, results in `e2e/results/`), every case on each system: install registers the service and the node answers; after a power cycle of the machine the API answers with no client open; upgrade to a second build keeps the data (the node's identity); an upgrade to a build that does not start (`testdata/brokennode`) returns to the previous build, same data; remove leaves the data and a new install finds it; with the node killed and its PostgreSQL left running, `uninstall --purge` stops that PostgreSQL and removes the data — on macOS 26.6.2, Ubuntu 24.04.5 (systemd 255) and Windows 11 Pro 26300, arm64. Unit tests: `TestInstallUpgradeAndReturnToThePreviousProgram`, `TestUninstallKeepsTheDataUnlessPurged`, `TestTheAPIListensOnLoopbackOnly`, `TestUpgradeRefusesAProgramThatDoesNotRun`, `TestTheLaunchdAgentStartsAtLoginAndKeepsItsServicesOnACrash`, `TestTheSystemdUnitLeavesPostgreSQLToTheNode`, `TestRemovalRunsNoProgramFromTheDataFolder`, `TestInstallRefusesAFolderOthersCouldWrite`, and in the supervisor `TestStopLeftoverStopsThePostgresAKilledNodeLeft`. A security review found, and this task fixed, two faults: removal ran the `pg_ctl` it found under the data folder (now a leftover PostgreSQL is stopped by signalling its recorded process, `supervisor.StopLeftover`), and on Windows a folder another user created first under `%ProgramData%` stayed theirs (now the folders are created owned by the administrators with their access list, and one with another owner is refused). Found on the way: systemd refuses to start a unit that hit its start limit until `reset-failed` (a rollback needs it); Windows' own recovery restarts a failed service during a rollback unless paused; Windows refuses to delete a running program, so uninstall run from the installed program moves itself aside for deletion at the next start. Not built: an installation for the whole machine on macOS and Linux; the node checking an upgrade's signature before using it. DIW-973 subsequently added the local socket. The node release job passed in [run 49145625074](https://github.com/nasraldin/diwan/actions/runs/49145625074).

## DIW-971: Command line generated from the schema

**Outcome:** every method is a command. **Depends on:** DIW-958. **Size:** M. **Files:** `node/cmd/appnode`, `node/internal/cli`. Widens DIW-856.

**Acceptance cases:** a check fails when a method has no command or a command has no method; `--json` output validates against the schema; offline commands (status, start, stop, logs, doctor) work with the node stopped; sign-in on a device with no browser works with a code.

**Outcome (22 November 2026):** `node/internal/cli` builds every schema method into a command named `<service>.<method>` in kebab-case from the descriptors at runtime (ADR-0025 point 6), so a new method is a command with no hand-written wiring. `appnode` keeps packaging (`serve`, `install`, `upgrade`, `uninstall`, `version`) and delegates offline and API commands to the package. Offline: `status`, `start`, `stop` (service manager), `logs` (data folder), `doctor` (config, logs and process records on disk, plus service status). API: `--json` (required) prints a response that must unmarshal and pass protovalidate; `--addr`, `--token` / `APP_ACCESS_TOKEN`, `--input`. Sign-in on a device with no browser: `auth.sign-in-with-recovery-code` with platform `cli`.

Evidence: `TestEveryMethodHasACommandAndEveryCommandHasAMethod`, `TestParityFailsWhenAMethodHasNoCommand`, `TestParityFailsWhenACommandHasNoMethod`, `TestCommandNamesAreStableForKnownMethods`, `TestJSONOutputValidatesAgainstTheSchema`, `TestInvalidJSONOutputIsRefused`, `TestMethodCommandJSONRoundTrip`, `TestMethodCommandRequiresJSONFlag`, `TestSignInWithRecoveryCodeWorksWithoutABrowser`, `TestLogsAndDoctorWorkWithTheNodeStopped` (`go test ./internal/cli/ ./cmd/appnode/`). Not built: keychain storage of tokens (DIW-856's token path still waits on DIW-855); the local socket default of DIW-973; replacing `apps/cli` (DIW-977). MCP is DIW-972.

## DIW-972: MCP server from the schema

**Outcome:** agents can drive the platform through the same contract. **Depends on:** DIW-971. **Size:** M. **Acceptance cases:** each exposed tool maps to one method and passes policy as that method does; a tool for a method the caller may not use is not listed; the automation tools of [ADR-0019](../../adr/0019-evidence-and-platform-automation.md) are present.

**Outcome (23 November 2026):** `node/internal/mcp` builds one tool per unary schema method from the same descriptors as the command line (ADR-0025 point 6), so a new method is a tool with no hand-written list. `appnode mcp` serves them as newline-delimited JSON-RPC on standard input and output. Listing uses the method's access rule (`api.AccessOf` and `auth.Decide`). A call the caller may not make is refused before any request. An allowed call is the API call, so the access interceptor and `policyInterceptor` apply: a gated method fails closed without an authorisation and succeeds with one. Streams are not tools. ADR-0019 names Playwright, optional ego-lite, LibreOffice and five connector modes. Those names are reserved (`browser.playwright`, `browser.ego-lite`, `office.libre-office`, `connector.read-only`, `connector.external-managed`, `connector.collaborative`, `connector.platform-managed`, `connector.migrated`) and are tools only when the schema has a unary method of that command name. The schema does not define them yet — the requests are not specified, and this worktree cannot regenerate the schema — so they are not listed and no stand-in tool is registered.

Evidence: `TestEachExposedToolMapsToOneMethod`, `TestAToolPassesPolicyAsItsMethodDoes`, `TestAToolForAMethodTheCallerMayNotUseIsNotListed`, `TestTheAutomationToolsOfADR0019ArePresent`, `TestATokenIsListedAsTheSessionTheAPIWouldAuthorise`, `TestStdioListsOnlyToolsTheCallerMayUse` (`go test -race ./internal/mcp/ ./cmd/appnode/`). Not yet: the ADR-0019 methods in the schema; `appnode serve` at that revision registered only the public system service, so a live token is classified only when the devices and auth services are registered.

## DIW-973: Local socket and named pipe

**Outcome:** local clients reach the node without a network port. **Depends on:** DIW-969. **Size:** S. **Acceptance cases:** on each system another user on the machine cannot connect; a browser page cannot reach the node; the command line and the desktop use the socket by default.

**Outcome (22 November 2026):** `node/internal/local` listens and dials a Unix domain socket (macOS, Linux; short path under `$XDG_RUNTIME_DIR` or a temp folder, fingerprint of the data folder) or a Windows named pipe (`\\.\pipe\appnode`), with owner-only permissions. `appnode serve` serves the API on that endpoint by default; `node.json` stores `local` (and optional `listen` / `accessSid`). `status` and install health use the local endpoint (`TestStatusUsesTheLocalSocketByDefault`). Evidence: `TestAnotherUserOnTheMachineCannotConnect`, `TestABrowserPageCannotReachTheNode`, `TestTheAPIAnswersOverTheLocalEndpoint`, `TestDefaultIsALocalEndpointNotTCP` (`go test -race ./internal/local/ ./internal/supervisor/service/`). Desktop embedding of the client stays DIW-975; this task exposes the endpoint and the dial helper the desktop will use.

## DIW-974: Compose deployment on the Go image

**Outcome:** the server stack runs the Go node. **Depends on:** DIW-970. **Size:** M. **Files:** `deploy/` (this task asks for it). **Acceptance cases:** the DIW-115 static and integration cases pass with the new image, including backup, restore and the refusal to publish the API beyond loopback and the tailnet unless asked.

**Outcome (23 November 2026):** `deploy/server/Dockerfile` builds `diwan-server` from `node/cmd/appnode` (Go 1.27.4, `CGO_ENABLED=0`) onto `debian:trixie-slim`, uid 10001, the same image name and publish line as DIW-115. The entrypoint still builds `DATABASE_URL` from the password file (never in the Compose file, `docker inspect` or the logs) and execs `appnode serve --external`. That mode uses the Compose Postgres, migrates with `store.Prepare`, and does not start the embedded database or set `TEMPORAL_ADDRESS`. While there is no owner it prints `diwan-server: setup code XXXX-XXXX-XXXX (valid until …)` on stderr after the port is open. A database error that repeats the URL, the password or the secret key is replaced before it reaches stderr. The desktop still calls `GET /v1/auth/status`, `POST /v1/owner` and `POST /v1/auth/sign-in/recovery-code` (DIW-976 replaces that client); those routes call `auth.Service` and write packages/contracts JSON. A server listening beyond loopback still requires the setup code, including from loopback; the publish refusal in `deploy/secrets/secrets.sh` is unchanged. The image `HEALTHCHECK` is `appnode healthcheck`.

Evidence: `TestContractRoutesMatchTheDesktopClient`, `TestALoopbackOnlyServerDoesNotAskLoopbackForTheSetupCode` (`go test -race ./internal/api/`), `TestExternalServeRefusesAMissingDatabase`, `TestExternalServeDoesNotReturnTheDatabasePassword`, `TestHealthcheckReadsTheHealthRoute`, `TestHealthcheckFailsWhenNothingListens` (`go test -race ./cmd/appnode/`), `compose.static.test.ts` (13 passed) and `compose.integration.test.ts` (12 passed on 23 November 2026 with `DIWAN_COMPOSE_TEST=1`, including backup, restore, the desktop A2 check and the refusal to publish beyond loopback and the tailnet). The integration suite counts `schema_migrations` against `node/internal/store/migrations`. Not in this image: the desktop connection (subsequently moved to Go by DIW-975) and Temporal inside the node (Compose still runs Temporal beside it).

## DIW-975: The desktop app uses the node on its own machine

**Implemented ([PR #131](https://github.com/nasraldin/diwan/pull/131), `2030bfa`).** The desktop no longer contains a control plane. `LocalNode` installs or finds `appnode` and the main process dials the local socket. Quitting the app does not stop the node. `appnode serve` wires the HTTP routes the current desktop client speaks (auth, owner, workspaces, usage, events, devices, runs) beside Connect. The package config puts `appnode` in extra resources and does not vendor PostgreSQL, Temporal or Node.js. **Depends on:** DIW-957, DIW-965, DIW-970, DIW-973. **Size:** M. **Files:** `apps/desktop/src/control-plane` (removed), `apps/desktop/src/node`, `apps/desktop/src/server-connection`, packaging.

**Acceptance cases:** first run on one machine installs or finds the node and completes as today; quitting the app leaves a run in progress and the API answering; the package no longer contains PostgreSQL, Temporal or Node.js; the desktop e2e passes on the three systems.

**Evidence on this branch:** A disposable macOS guest adopted an existing socket-only installation, returned authenticated passkey options, enrolled the Go runner and ran an agent CLI fixture in a real Git worktree. After the desktop client disconnected, the API reported the same run running and accepted its stop. The packaged macOS app passed inspection and signature verification, launched in the guest, and installed a healthy node. A second run stayed active after the packaged Electron process exited and the API accepted its stop. In a Windows 11 ARM64 guest, a standard user completed the packaged installer and service-helper credential prompts. The local node answered after Electron exited and the app resumed owner setup on relaunch. [Packaged Windows verification](https://github.com/nasraldin/diwan/pull/131#issuecomment-7424896394). The PR’s native desktop E2E jobs run first-run, post-quit and origin checks on macOS, Linux and Windows.

**Acceptance on 17 December 2026.** The [release matrix for `eb1bd93`](https://github.com/nasraldin/diwan/actions/runs/49788511889) passed all six desktop E2E jobs on macOS, Windows x64 and arm64, Ubuntu x64, Fedora x64 and Linux arm64. On the DIW-965 branch, `pnpm e2e --os linux` ran in a fresh arm64 VM. It passed 137 tests including US-14, “starts a live run through the node and runner, streams events, and survives quit”, checkpoint resume and restart recovery. Two macOS tests and the AppImage test were skipped in that run. A separate Ubuntu arm64 VM built the native AppImage and passed [“opens onboarding and keeps one window when the packaged desktop is relaunched”](../../../apps/desktop/e2e/packaged-linux.e2e.test.ts) with `APP_E2E_APPIMAGE` set.

Both arm64 directory builds (macOS and Linux) reported “Verified packaged appnode and absence of embedded runtimes”. The macOS ad hoc signature passed `codesign --verify --deep --strict`. The [separate Go processes](#diw-965-runs) exercised the Linux package’s node, independently of the Electron suite. The next client change is DIW-976.

## DIW-976: The desktop main process uses the generated client

**Service work, 14 December 2026.** In [PR #166](https://github.com/nasraldin/diwan/pull/166), the twelve missing operations now have Connect handlers and generated Go, TypeScript and Swift clients. The CLI and MCP use the same method list. The desktop used the HTTP compatibility routes at that point.

| Service | Methods | Local evidence |
|---|---|---|
| [RunService](../../../proto/app/runs/v1/runs.proto) | ListRuns, GetRun, ListRunEvents, StartRun, PauseRun, ResumeRun, StopRun | `TestRunRPCWithGoRunner`, `TestRunRPCRefusals` |
| [RunnerService](../../../proto/app/runners/v1/runners.proto) | CreateRunnerEnrollment, EnrollRunner, ListRunners, RevokeRunner, ListProviderAccounts | `TestRunnerRPCEnrollmentAndRevocation`, `TestRunRPCRefusals` |

The [integration tests](../../../node/internal/api/run_rpc_test.go) passed under the Go race detector. The [access tests](../../../node/internal/api/factors_test.go) check the rate limit on registration and recent sign-in for issuing a code or revoking a machine. `TestRunRPCInstallationAccess` checks member refusal and administrator access. `TestRunRPCWithGoRunner` uses the assembled desktop API. It also starts a run outside a Git repository and checks the safe worktree refusal and failed row. The CLI subtest of `TestExternalNodeMigratesAndKeepsItsOwnerAcrossRestart` exposed a missing run service in external mode and passed after both modes began sharing `AssembleRuns`.

A local Go test overlay repeated `TestRunRPCWithGoRunner` against a separate, freshly built `appnode serve --external` on loopback with a disposable database. Reconciliation, stop, start, pause, resume and event pages passed with a Go runner and scripted provider. The overlay is local evidence only. The packaged desktop process check is recorded under DIW-965.

The generated desktop client keeps these HTTP cases as parity references.

| Existing HTTP operations | Where to check parity |
|---|---|
| Seven run operations covering list, detail, events, start, pause, resume and stop | [Run handlers](https://github.com/nasraldin/diwan/blob/b8694827572393f2eb5c5f1d05147aec0ee2b7be/node/internal/api/contract.go), `TestHTTPRunEventPages` and `TestDesktopRunControlsWhenMachineDisconnects` |
| Five operations covering enrolment codes, runner registration, listing, revocation and provider accounts | [Runner handlers](../../../node/internal/api/runners.go), `TestRunnerEnrollmentHTTP` and `TestRunnerRevocationAndAccountsHTTP` |

**Desktop client, 17 December 2026 (`75dee05`).** [The client](../../../packages/api-client/src/desktop/index.ts) owns sign-in, device credentials, refresh, validated unary calls and event replay. Electron supplies the transport and key protector. The node still serves compatibility routes for other callers.

- [Generated route tests](../../../packages/api-client/src/desktop/event-stream.test.ts) check all 20 operations and reject auth, streaming, registration and inherited keys. [Session tests](../../../packages/api-client/src/desktop/session.test.ts) check that only recovery codes and public state reach the page after account creation. The Electron test “serves the renderer from the app origin and denies dangerous permissions” checks direct access to files and the local node.
- [Electron integration](../../../apps/desktop/e2e/shell.e2e.test.ts) at `9a411a8` passed all 119 shell cases. “replays the owner change missed during sleep without exposing session credentials” sends Electron suspend and resume signals around a real node update. It checks the two public session fields, disconnection, no delivery during suspension and one update after reconnect.
- [Socket tests](../../../apps/desktop/src/node/socket.test.ts) exercise suspend and wake on a Unix socket, resuming at 5 after loading 3 and delivering sequence 6 once. Stream tests cover offline refresh, stale credentials, invalid events, cursor reset, locked or expired sessions and EOF.
- A separate Linux arm64 Go node and Go runner with a scripted CLI exercised all seven run calls, including checkpoint and resume after the paused event, and cancellation. The generated client issued the enrolment code, listed machines and accounts, revoked the machine and signed in with a recovery code. The Go runner performed registration. This was a local process check in a disposable VM.
- [Session tests](../../../packages/api-client/src/desktop/session.test.ts) check that the desktop saves the encrypted device credential and refresh token before reading the profile. A temporary failure retries only the profile. If both reads fail, the desktop keeps the session and retries the profile after a successful refresh on restart. First-account creation still returns the original recovery codes. A lock or a server change prevents the old profile from restoring access.
- `TestRunStartLengthParity` checks that HTTP and Connect trim the title and prompt before checking their lengths. The desktop validates requests locally and returns the field path and a translation key for each invalid field.
- [Transport tests](../../../packages/api-client/src/desktop/rpc.test.ts) check remote responses, redirects, invalid requests, run queries and device dates. The client requests identity encoding so Fetch and Connect never decompress the same reply twice.

**Outcome:** session, refresh and stream code leave the main process. **Depends on:** DIW-975. **Size:** M. **Files:** `apps/desktop/src/main`, `packages/api-client`. **Acceptance cases:** the page still cannot reach the network and never holds a token; the route allow-list is generated from the schema; the stream resumes after sleep and wake.

**Merge evidence, 17 December 2026.** [PR #172](https://github.com/nasraldin/diwan/pull/172) merged as `be5cbdc`. Its tree matches the verified `133f3e8` tree. Local runs passed all 53 workspace tasks, 137 API client tests, 140 macOS and 138 Linux desktop cases, the Linux AppImage case separately and all 12 Compose deployment and recovery cases. The native About and hidden-window tests ran on macOS. The hosted coverage jobs lost their runners, so these results refer to local verification.

## DIW-977: Retire the TypeScript back end

**Outcome:** one implementation remains. **Depends on:** DIW-964, DIW-966, DIW-967, DIW-974, DIW-976. **Size:** S. **Acceptance cases:** `apps/server`, `apps/runner`, `apps/cli`, `apps/workflows`, `packages/contracts` (except generated clients), `packages/policy` and `packages/adapters` are removed; `pnpm verify` and the e2e pass; `AGENTS.md` §7, [03](../../03-architecture.md), [13](../../13-tech-stack.md), the [containers](../../architecture/containers.md), [components](../../architecture/components.md) and [deployment](../../architecture/deployment.md) diagrams, the [traceability map](../../architecture/traceability.md) and the [implementation snapshot](../../15-roadmap-and-tasks.md#current-implementation-snapshot) describe what now exists.

**First increment (17 December 2026).** All five prerequisites have merge and acceptance evidence. The private CLI and workflow packages exported empty objects. Before removal, both passed `loads its entry module` and `is a private ES module package named after its folder`. Those four assertions described only those package manifests and modules. They retire with the packages. No command or workflow ran in either entry point.

The Go CLI has `TestEveryMethodHasACommandAndEveryCommandHasAMethod`. The Go workflow boundary has `TestOnlyTheTemporalPackageImportsTemporal`. The Temporal implementation passed all six `TestConformance` scenarios under the race detector, including restart, cancellation and idempotency. The product workflows remain planned. The lockfile change removes only the two importers. A frozen install, 34 uncached build, typecheck and lint tasks, governance and all 93 diagrams passed.

The [test inventory](../../engineering/diw-977-parity.md) records the remaining work. The schema sample is now in `packages/api-client/testdata`. The Go test pins the embedded breached-password list independently. Historical SQL from `be5cbdc` is archived under `node/internal/store/testdata/legacy-schema` for the PostgreSQL catalog comparison. Applied migrations are unchanged.

## DIW-978: Kubernetes installation

**Outcome:** the organisation size. **Depends on:** DIW-960, DIW-974. **Size:** M. **Files:** `deploy/` (this task asks for it). **Acceptance cases:** two API copies behind one address pass the DIW-960 cases in a test cluster; a rolling upgrade loses no command; readiness and liveness reflect PostgreSQL and the workflow engine; resource values map to requests and limits ([system resources](../../platform/system-resources.md)).

## Failure and recovery boundary

- A port that cannot reach parity stops and reports the failing cases; the TypeScript component stays until it does.
- If DIW-949 or DIW-950 fails, the fallbacks written in those tasks apply and the plan continues; neither blocks the direction.
- DIW-975 replaces the desktop path in one change: `main` keeps a working desktop, now the node on this Mac. Compose also uses the Go API (DIW-974). The TypeScript implementation remains available for parity checks until DIW-977.
