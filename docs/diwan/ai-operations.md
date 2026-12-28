# AI operations and client parity

[ADR-0040](../adr/0040-ai-routing.md) · FR-218, FR-220 · [Evaluation](ai-benchmarks.md) · [Routing](ai-routing.md)

## Ten features

| ID | Feature | Owner and acceptance |
|---|---|---|
| AI-X1 | AI Routing Inspector | Router explains choice, eligible alternatives, exclusions and expected cost without revealing restricted routes. |
| AI-X2 | Model Playground | Evaluation runner compares identical authorized inputs in isolated, disposable environments. No production effects. |
| AI-X3 | Model Intelligence Dashboard | Quality service groups outcomes by project, phase, version, difficulty, time and sample size. Show confidence. |
| AI-X4 | AI Cost Advisor | Budget service proposes lower complete cost with quality and latency impact, without auto-raising limits. |
| AI-X5 | Quota Forecast | Quota manager estimates depletion with source, reset window and confidence. Show Unknown when unsupported. |
| AI-X6 | Local AI Advisor | Resource manager estimates hardware fit, power, concurrency and alternatives before any download. |
| AI-X7 | Context Inspector | Context engine explains included and omitted sources, revisions, token contribution and cache evidence within current grants. |
| AI-X8 | Model Upgrade Evaluator | Release owner compares old and candidate versions on representative tasks. Require explicit acceptance and rollback plan. |
| AI-X9 | AI Privacy Guard | Policy engine checks actual destination and classification before inference. Deny a disallowed fallback even if cheaper. |
| AI-X10 | Automatic Provider Recovery | Health manager proves recovery with bounded probes and staged readmission, without changing Fixed or duplicating work. |

## Connections and decisions

![Connections with different usage units](visuals/ai-connections.svg)

Show per-connection owner-visible status, scope, billing principal, allowed uses, freshness, concurrency, reset information and source. Team views expose authorized capacity only. Do not compare percentages across unlike units. Separate local memory, subscription allowance and monthly spend. Show the selected model under each answer, partial status during recovery and why execution is waiting.

An illustrative `diwan routing explain --task P-128` reports Balanced, Rust implementation, Coding Model B on the organization API, 24,800 required tokens, $1.42 expected against $3 maximum and expected quality 94 against floor 90. Exclude local A for insufficient verified quality and CLI C for cooldown. Display decision revision, uncertainty, time and redacted reason codes. This is a hypothetical decision, independent of the [mission ledger example](ai-economics.md#posta-p-128).

## Planned command surface

Use the same typed operations and permission checks in desktop, web, mobile where supported, CLI, MCP and agents. Support structured `--json` results, cancellation, progress and scoped audit. Redact prompts, private names, paths, credentials and endpoint details. Simulate without dispatch. Explicitly authorize paid tests, downloads and live benchmarks. Never put secrets into command arguments.

```bash
diwan ai status
diwan providers list
diwan providers add
diwan providers inspect
diwan providers health
diwan providers test

diwan models list
diwan models discover
diwan models inspect
diwan models compare
diwan models benchmark

diwan routing status
diwan routing explain --task P-128
diwan routing simulate
diwan routing policy

diwan context inspect
diwan context estimate
diwan context optimize

diwan usage summary
diwan usage tokens
diwan usage costs
diwan usage quotas
diwan usage forecast

diwan local models
diwan local hardware
diwan local load
diwan local unload
```

These commands are design contracts. Verify actual availability before advertising a release. Unsupported actions return a typed reason and never silently choose another provider.
