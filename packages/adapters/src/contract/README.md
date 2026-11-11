# Adapter contract suite

Every agent adapter implements `AgentAdapter` and passes this suite (docs/13 §6, docs/16 §3).
It runs the adapter against a scripted **fake CLI** that replays transcripts of the real CLI, so
it is fast, free, and runs in CI. It is test code only: `src/contract/**` is not built into
`dist`.

## Use it from an adapter

```ts
// packages/adapters/src/<adapter>/contract.test.ts
import { describeAdapterContract } from "../contract/index.js";

describeAdapterContract({
  name: "codex",
  makeAdapter: (executable) => new CodexAdapter({ executable, graceMs: 500 }),
  scenarios: {
    finish,
    activity,
    question,
    usage,
    rateLimited,
    agentError,
    crash,
    malformedLine,
    longLine,
    cancel,
    cancelUnresponsive,
    pause,
    unsupportedVersion,
  },
});
```

`makeAdapter` gets the path of a fake executable to run instead of the real CLI. Keep grace
periods short so the cancel and pause cases are quick. `src/claude-code/contract.test.ts` is a
complete example.

## What it checks

| Case                | The adapter must                                                                                                                                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| start               | yield `started { adapter: id, adapterVersion ⊇ version }` first; run the CLI in `RunContext.workdir` with `RunContext.env` (a runner-only variable must not reach it); get `CONTRACT_PROMPT` to the CLI (argv or stdin); register every process it starts, and only those (registered pids = recorded CLI starts); write raw output to `RunContext.output` |
| activity            | yield the scenario's expected events in order (partial match)                                                                                                                                                                                                                                                                                              |
| question            | (optional: `null` for a CLI that can't ask the owner) yield `question { questionId (uuid), text }`, deliver `send(runId, answer)` to the CLI, finish `succeeded`; a `stop()` while the question is open cancels the run                                                                                                                                    |
| usage               | yield exactly the expected `usage` events (the script reports usage at least twice). **Each is the usage since the previous one**, so the run's total is their sum (UsageRecord per event); `costUsd` null when the CLI gives no price (`RunUsageDelta`, within its bounds)                                                                                                                                                                 |
| rate_limited        | yield `rate_limited { resetAt }` (ISO time or null), end the stream **without** `finished` and without `error`; the runner then pauses the run                                                                                                                                                                                                             |
| finish              | end with exactly one `finished { succeeded }`, nothing after it                                                                                                                                                                                                                                                                                            |
| agent error         | yield `error { retryable }` then `finished { failed }`                                                                                                                                                                                                                                                                                                     |
| CLI missing         | yield a non-retryable `error` and `finished { failed }` (never throw); `detect()` says not installed                                                                                                                                                                                                                                                       |
| unsupported version | (optional: `null` when the adapter pins no CLI version) fail the run (non-retryable) before the agent gets the prompt                                                                                                                                                                                                                                      |
| crash               | `error` + `finished { failed }` when the CLI exits without finishing                                                                                                                                                                                                                                                                                       |
| malformed line      | log it, skip it, carry on                                                                                                                                                                                                                                                                                                                                  |
| long line           | handle a stdout line longer than 1 Mi characters, which arrives in `cut` pieces                                                                                                                                                                                                                                                                            |
| cancel              | `stop()` or aborting `RunContext.signal` ends the CLI and the stream with `finished { cancelled }`; a stop before the stream is read means the CLI never starts; a CLI that ignores the stop is ended after the adapter's grace period                                                                                                                     |
| pause               | `pause()` ends the CLI and the stream without `finished`                                                                                                                                                                                                                                                                                                   |
| unknown run         | `send`, `pause`, `stop` reject                                                                                                                                                                                                                                                                                                                             |

Every event is also validated against `RunEvent` from `@diwan/contracts` (with the envelope the
runner adds and its text shortening), so whatever passes here is accepted by the server.

## Fake CLI scripts

`fake-cli.ts` plays a `.jsonl` script, one step per line (full format in the file's header):
`respond` (answer a probe such as `--version` and exit), `stdout`/`stderr` lines (`{{CWD}}` is the
working folder, `{{PAD:n}}` is `n` letters), `stdin` waits (`{ "contains": [...] }`), `stdinEnd`,
`sleep`, `exit`, `hang`, and `when` (steps for starts whose arguments include or lack one argument, for CLIs that start one process per turn). It records argv, cwd, env names and every stdin line, so the suite checks
what the adapter really sent. A wait that isn't met within 10 s exits 98 with the reason on
stderr.

## Harness

`startRun(adapter, { prompt?, secrets?, onRegister? })` gives an adapter what the runner would and reads
its stream with per-event timeouts; `dispose()` ends registered processes first, then closes the
stream with a bound, like the runner's `finalizeRun`. With `secrets`, `RunContext.redact` and the recorded run log redact them as the runner does, so a test can check that no fragment of a secret survives. `fakeCli(script).until(ready)` is a
barrier on the fake's record (for example, “it has read the prompt”), driven by file changes counted before each read (so none is lost), with a bounded poll when the folder can't be watched:
use it instead of sleeps before acting on a running fake.

## Transcripts

Capture real transcripts with tiny, harmless prompts in a scratch folder, redact anything that
identifies the account or the machine (paths, hook output, plugin and MCP lists, emails), and keep
them under `src/<adapter>/fixtures/<cli version>/`. What the CLI can't be made to produce on
demand (a usage limit) is built from the documented message formats, named `*.synthesised.jsonl`,
with its sources in the header line. Upgrading the pinned CLI means new captures and a green suite
first.
