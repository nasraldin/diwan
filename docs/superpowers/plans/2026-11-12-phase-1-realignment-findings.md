# Phase 1 realignment: findings for DIW-107, DIW-108 and DIW-109 that were never applied

> **Status:** record, 22 November 2026. Not a plan and not approved work. On 12 November 2026 the control plane (DIW-107), the runner daemon (DIW-108) and the claude-code adapter (DIW-109) were checked again against the rewritten documents. Each check produced a list of confirmed findings and a planned change, kept only in a `HANDOFF.md` on its own branch (`diwan/DIW-107-realign`, `diwan/DIW-108-realign`, `diwan/DIW-109-realign`). The changes were not made and the branches were never merged; the realignments of DIW-102, DIW-104, DIW-105 and DIW-115 were (pull requests 58 to 61).
>
> The three notes are copied here unchanged so the branches can be deleted without losing them. The server, the runner and the adapters are now being ported to Go ([ADR-0024](../../adr/0024-go-for-the-node.md), [migration plan](2026-11-21-go-node-migration.md)). A finding that describes wrong behaviour is a case the port must get right, not behaviour to carry over; whoever ports the supervisor, the runner or the claude-code adapter reads the matching section first. File paths and line references below are those of 12 November 2026.

---

## HANDOFF: DIW-107 Embedded control plane — realign with current docs

Branch `diwan/DIW-107-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

### Why

The owner asked for every Phase 1 task to be checked again against the rewritten docs. A read-only audit (session scratchpad, `audit-DIW-107-107b-115.md`) found the control plane close to docs/03 §2.7a, with five small mismatches. Each was confirmed in the code before this plan was written.

### Plan

| # | Confirmed finding | Fix | Test (seen failing first) |
|---|---|---|---|
| F1 | `port_unavailable` is declared and has EN/AR text, but nothing produces it: three taken API ports end as `start_failed`, and a failed `freePort()` becomes `start_failed` through `asFailure` | `server.ts`: exhausted attempts raise `port_unavailable (server)`. `state.ts`: a failed free-port lookup raises `port_unavailable` naming the part the port is for | Integration: another program takes every port the API is given → `failed`, `port_unavailable`, `server`, nothing left running. `state.test.ts`: a lookup the OS refuses → `port_unavailable` |
| F2 | A missing vendored Node.js (or guard script) surfaces as `start_failed (postgres)` | `control-plane.ts` `prepare`: check both before the lock is taken; fail with `binary_missing` | Integration: Node.js path missing → `binary_missing`, no process, no lock held |
| F3 | A part that exits while a later part is still in its first start is ignored (`handleExit` returns unless `ready`/`degraded`) | `supervisor.ts`: such an exit fails the start at once with `start_failed` naming the part that exited | `supervisor.test.ts` (scripted) and integration (Temporal killed while the API starts; `retry()` then comes back ready) |
| F4 | Comment on `setupCode()` says the embedded owner needs no setup code | Rewrite the comment to match docs/14 and the code | none (comment) |
| F5 | The API child's stop-timeout path signals by pid alone (`terminate(child.pid)`) | Signal through the `ChildProcess` handle (`child.kill`), which Node refuses once the child is reaped, so a reused pid is never signalled | `server.test.ts`: an API process that ignores the stop message and SIGTERM is killed and leaves nothing. This path had no test; the fix changes no observable behaviour, so the test passes before and after |

Docs in the same PR: docs/03 §2.7a (when the control plane starts; exit during the first start; where `port_unavailable` and `binary_missing` come from; the API child's stop), `docs/architecture/components.md` control-plane diagram (wrong edges, missing modules), `docs/architecture/traceability.md` row (add §2.7b and 14 §5), docs/15 status row for DIW-107 only.

Not touched: packaging, fuses, `fresh-mac-check.sh` (DIW-107b), `deploy/**` (DIW-115), `apps/server` (DIW-105), `packages/contracts` (DIW-102), the renderer.

### Decisions

- **F3: fail the start, do not restart quietly.** The doc says a part that exits restarts after a backoff, which holds once the control plane has started. During the first start the later parts depend on the one that exited, so their own starts would fail and name the wrong part. Failing at once names the real one and offers **Try again**. Cost if wrong: one extra click after a rare early crash; changing it later is a few lines in `handleExit`.
- **F1 `freePort`: one optional constructor argument on `ControlPlaneState`** (the port lookup), so the test can use a lookup the OS really refuses. No fake in shipped code.

### Done

(nothing yet)

### Next

Implement F1–F5 test-first, then docs, checks, PR.

### Open questions

None for the owner.

---

## HANDOFF: DIW-108 runner daemon, realigned with the current docs

Branch `diwan/DIW-108-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

### Plan

Input: the DIW-108 section of the re-audit (six minor findings, four doc corrections). Each finding was confirmed in the code before it went on this list.

| # | Confirmed finding | Change | Test |
|---|---|---|---|
| F1 | `--max-concurrency` above 64 passes the CLI, then `hello` fails the contract and the runner reconnects for ever | Refuse it in the CLI and in `RunnerDaemon.start`, naming the limit | `runner.test.ts` (new): start refuses 65 and 0 |
| F2 | `rescan()` never tells the server; `scan.request` round trip untested | `rescan()` sends `scan` when connected; the daemon's `scan.request` handler goes through it | `reconnect.e2e.test.ts`: a tool installed after start reaches the server through `rescan()`, and through the server's `scan.request` |
| F3 | An implicit account is made for a signed-in CLI the runner has no adapter for; a run on it is refused `unknown_adapter` | Server: an implicit account is created or kept Active only when the runner reports an adapter for the tool | `runners.test.ts`: no account without an adapter; the account appears when the adapter does |
| F4 | Enrolment spends the token before the private key is stored | Store the key first; delete it if the server refuses | `runner.test.ts`: a key store that fails leaves the token unspent; a refusal leaves no key |
| F5 | The outbox tombstone is not made durable before the run folder is deleted | Write it atomically and sync `.ended` before `rm` | `outbox.test.ts` R12 extended |
| F6 | No test of the runner's watchdog or of close 4401 | Tests only | `connection.test.ts`: a silent server is dropped after three heartbeats and reconnected; 4401 is logged as revoked and retried |

Docs in the same PR: docs/03 §2.4 (paused runs on recovery, default concurrency and its cap, re-scan), docs/06 §2a (adapter rule), docs/17 §5 (folders the runner creates), docs/15 (task title wording, status and evidence for DIW-108 only), `docs/architecture/scenarios.md` §2 if the enrolment order differs.

### Decisions

- **F3: account needs an adapter.** FR-53 and docs/06 §2a say a signed-in CLI "is usable immediately". An account that every run refuses is not usable, so the account exists only for a tool the machine can run. The scan table still lists every detected tool. Trade-off: a signed-in Codex shows no account until DIW-110 registers its adapter. Cost if wrong: one condition in `syncAccounts` to remove. Effect on DIW-113: the picker needs no change, because it lists Active accounts.
- **F2: the machine-side re-scan is DIW-108's**; the API route and the S14 Re-scan button are DIW-112.

### Out of scope (recorded for the coordinator)

- Paused runs store `GIT_REFUSED` / `GIT_CHANGED` as retryable against docs/03 §2.5 (DIW-211/212).
- Re-scan API route and S14 button; workspace assignment of runners (DIW-112).
- Registering the Codex adapter in `cli.ts` (DIW-110 F1).

### Done / Next

Plan only. Next: tests first, then fixes, in the order F1, F5, F6, F4, F2, F3, docs.

---

## HANDOFF: DIW-109 realignment (claude-code adapter and the shared adapter seam)

Branch `diwan/DIW-109-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

Input: the re-audit of DIW-108/109/110 (12 November 2026). Each finding below was confirmed in the code and docs before it was planned.

### Plan

| Finding | Confirmed | Change | Test |
|---|---|---|---|
| F5 a limit followed by an exit with no `result` ends the run failed | Yes: `translate.ts` emits `rate_limited` only inside `result()`; `adapter.ts` falls through to `error` + `finished { failed }` | `ClaudeTranslator.end()` reports a limit still pending when the stream ends; the adapter calls it before it decides the outcome | `translate.test.ts` (pending limit at end of stream; none after a result), contract-style adapter test on a new synthesised script `rate-limited-no-result.synthesised.jsonl` |
| F6 a file named `..notes.md` counts as outside the worktree | Yes: `inside.startsWith("..")` in `translate.ts` and `session.ts` | one `pathInside()` helper (`src/paths.ts`) used by both and by the Codex mapper, which already had the right test | `paths.test.ts`, `translate.test.ts`, `session.test.ts` |
| S1 `ProcessGroupError` handled differently | Yes: claude-code swallows it, Codex rethrows it, so one cause gives `ADAPTER_FAILED`/`CLEANUP_FAILED` plus the runner's `PROCESS_GROUP` | One rule, written into the `AgentAdapter` contract: the adapter does not report it; the runner, which terminates every registered group itself, reports `PROCESS_GROUP` once per group. Shared `endAgent()` in `process.ts` | contract case in `contract/index.ts`, run for both adapters |
| S2 README shows `CodexAdapter({ executable })`, the option is `command` | Yes | `CodexAdapterOptions.command` → `executable`, as in claude-code; nothing outside the package constructs it with that option | typecheck, Codex suite |
| S3 Codex imports `LogJoiner` from the claude-code folder | Yes | move `LogJoiner` and `omittedLine` to `src/log.ts` | its tests move with it |
| S4 an empty tool name fails the whole run | Yes: `RunEvent` text needs one character; `tool_use.name` and Codex `collab_tool_call.tool` are passed unchecked | fall back to a fixed name | unit tests in both adapters, validated against `RunEvent` |
| F1 evidence wording | Yes | docs/06 §3 and docs/14 §2 say what is captured, what is built from documented shapes and what is a manual live run, with the date of the last run | live tests run once by hand (`DIWAN_LIVE_CLAUDE=1`) |
| F2 third environment variable undocumented | Yes | docs/06 §3 | — |
| F3 fixtures README misstates the capture command | Yes | correct the sentence and list the differences from the adapter's own arguments | — |
| F4 "docs/13 §6" references | Yes: the rule is docs/13 §5 | fix in `claude-code/version.ts`, `contract/README.md`; `codex/version.ts` too (one line) | — |

### Decisions

- **F5: fix the code, not the doc.** docs/06 already says each of the three signals pauses the run. Cost if wrong: a run that would have failed pauses and waits for the limit to reset; the owner can still stop it.
- **S1: the adapter stays silent.** docs/03 §2.5 says `PROCESS_GROUP` is reported once per group, with its id, and only the runner knows every registered group. Cost if wrong: none for the run's outcome, which still fails through the runner's own termination step.
- **S4: unit tests, not a new contract scenario.** A scenario would need a synthesised transcript per adapter for one field. Cost if wrong: a future adapter is not forced to handle it by the suite.
- **No re-capture of the fixtures (F3).** The installed CLI is 2.1.322, not the 2.1.319 the folder names; the live tests cover the adapter's real arguments instead.

### Not in scope (for the coordinator)

Filled in at the end.

### Verification

Filled in at the end.

