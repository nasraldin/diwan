# Engineering Excellence & Zero Technical Debt

[ADR-0052](../adr/0052-delivery.md) extends FR-69 with [project pipelines](../diwan/devops-pipelines.md), [production controls](../diwan/devops-authority.md) and [qualification](../diwan/devops-benchmarks.md).

[ADR-0051](../adr/0051-quality.md) extends FR-68 through [independent verification](../diwan/quality.md), [integrity checks](../diwan/quality-integrity.md) and [qualification](../diwan/quality-benchmarks.md). Distinguish quality profile, autonomy and mandatory evidence floors.

[Reliability target](../diwan/reliability-benchmarks.md) · Account for monitoring inside resource budgets. Test retention and release against matched workloads.

[Communication target](../diwan/network-benchmarks.md) · Qualify session expiry under load, cursor integrity and fleet recovery independently.

[Extension qualification](../diwan/extension-benchmarks.md) separates beta measurements, proposed budgets and release evidence.

[AI qualification](../diwan/ai-benchmarks.md) uses deterministic mocks for pull requests. Preserve acceptance gates and isolate explicitly approved paid evaluation from production.

[Storage qualification](../diwan/storage-benchmarks.md) requires query bounds, recovery and integrity fixtures as each slice lands. Catalogue checks alone cannot prove runtime behavior.

[Performance qualification](../diwan/performance.md#endurance-and-regression-gates) separates proposed timing checks from current CI. Report missing evidence explicitly. Track DIW-1017 through measured closure.

**Adopted for DIW-1016.** Contributors, reviewers and agents own the quality of the code they change. Fix defects at their source. Delete superseded implementations and update callers, tests, examples and packaging together. A passing check covers only what it measures.

## How a change reaches review

```mermaid
flowchart TD
  A[Change] --> B[Shared tooling and dependency checks]
  A --> C[Workspace lint and types]
  A --> D[Applicable language checks]
  B --> E{All required checks pass?}
  C --> E
  D --> E
  E -->|No| F[Fix cause and add regression test]
  F --> A
  E -->|Yes| G[Review runtime paths and contracts]
  G --> H{Unused path or obsolete alias?}
  H -->|Yes| F
  H -->|No| I[Record evidence for review]
```

Run `pnpm check:quality` for fast feedback, `pnpm lint` and `pnpm typecheck` for all workspaces, then `pnpm verify` for the full local sequence. CI runs the shared check in [Verify](../../.github/workflows/verify.yml) even when Turbo selects affected workspaces. Fork pull requests use the same read-only verification matrix. Merge queue candidates and workflow changes run the full matrix. A failed required job fails the aggregate verification result. Repository branch protection is configured separately.

| Area | Required result | Verification |
| --- | --- | --- |
| JavaScript and TypeScript | Zero ESLint errors and warnings | Each workspace and the shared tooling command enforce `--max-warnings=0`. The site command uses the same limit. |
| Types | Zero compiler errors | Strict TypeScript, unused locals and parameters, typed exports and checked promises. The shared policy tests exercise good and bad samples. |
| Unused code | Remove unreachable modules and obsolete exports | The workspace usage check follows imports from entry points. Compiler checks, Go lint, code scanning and review cover additional cases. |
| Dependencies | Every declaration has a consumer | Scan direct dependencies and development tools, check Go module files with `go mod tidy -diff` and review dynamic loading. Keep the lockfile reproducible. |
| Go | Clean lint and tests | `pnpm check:go` checks the pinned node toolchain, module files, platform builds, lint, race tests and vulnerability scan. `pnpm check:proto` checks the schema tool module. |
| Rust | Zero Clippy warnings | Each tracked Cargo workspace runs `cargo clippy --locked --workspace --all-targets -- -D warnings` once. The root Cargo manifest is required. A missing workspace, toolchain or component, a stale lockfile, a formatting error or a failing test blocks the check. |
| Compatibility | No unjustified pre-release aliases | The shared gate checks the brand slug and rejects the retired archive prefix. Review command help, launchers, deployment and copied examples. External contracts require a named consumer and an explicit decision. |

## Why the release script failed

The 20 findings in `scripts/release/version.mjs` came from one syntax rule. Turning off type-aware checks for JavaScript still left the export annotation rule active. The [shared configuration](../../packages/eslint-config/index.js) now enables it only for `.ts`, `.tsx`, `.mts` and `.cts`. JavaScript retains syntax and correctness checks. The regression suite checks the same untyped export in both languages and verifies that unused JavaScript variables still fail.

## What the checks can see

The [usage check](../../scripts/quality/usage.mjs) reads repository and workspace manifests, follows static imports, re-exports, literal dynamic imports, literal require calls and CSS references. It detects isolated cycles. Entry points come from package exports, the Electron entry point, preloads and renderer. The check follows production imports before build tools and tests. Only production imports justify runtime dependencies. A test can keep a test helper reachable. It cannot justify an unused production module. Reviewers must still confirm that exported features have real consumers.

The tool recognises command names in package scripts, companion type packages, shared build tools and generated clients. Passing a package name as an argument to `echo` does not establish usage. Computed paths, optional providers, individual unused exports, reflection and feature combinations need a caller trace or a targeted test. Add a real entry point with its launch site and a test when necessary. A missing or stale registered entry point fails verification. Historical Figma evidence, generated protocol files and standalone experiments are outside the production TypeScript workspace graph. The shared script lint includes the experiment build scripts. Generated clients have a separate schema check.

The [authority fixtures](../../scripts/governance/authority.test.mjs) use temporary SQLite databases and separate connections to exercise revision conflicts, lease fencing, shared deployment targets and replay across a restart. These are executable examples of the target contract. Runtime qualification still requires the actual implementation, including deployment and provider behavior. The [retirement checks](../../scripts/governance/retired.test.mjs) reject the removed package paths, static imports and dependency declarations.

## Handling findings

1. Reproduce the finding with the smallest relevant command. Identify the caller, contract or build step involved.
2. Remove dead code and stale dependencies. For a rule applied to the wrong language, narrow its scope and prove both the accepted and rejected cases. Never raise the warning limit, reset a baseline or add a blanket exclusion.
3. A genuine tool limitation needs a named rule, a single affected line, a reason after `--` and a test or review reference. Remove the exception when the limitation ends. The quality gate audits comments with inline configuration disabled, so blanket disables, inline rule configuration and multi-rule exceptions fail even when ordinary lint would suppress the diagnostic. ESLint also rejects unused suppressions.
4. While developing Diwan, remove obsolete command names and all callers together. A compatibility requirement needs owner approval, an external consumer, tests and a retirement condition. Never silently discard user data.
5. Link the checks to the tested commit. Distinguish passed, failed, blocked and inapplicable checks. Record unrelated findings with an owner and task. An open issue does not clear a failing gate.

See the [pull request checklist](../../.github/pull_request_template.md), [engineering standards](engineering-standards.md) and [branch protection](branch-protection.md).
