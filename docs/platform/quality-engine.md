# Quality Engine

[ADR-0051](../adr/0051-quality.md) extends FR-68 through [independent verification](../diwan/quality.md), [integrity checks](../diwan/quality-integrity.md) and [qualification](../diwan/quality-benchmarks.md). Distinguish quality profile, autonomy and mandatory evidence floors.

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#quality-engine). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

Diwan owns QA planning and coordination while using existing test frameworks as execution tools. A person can review an AI-suggested strategy, write manual cases or ask in natural language. Plans must follow actual project requirements; unknown expected behaviour remains a question, not an invented test oracle.

## Work and evidence model

Requirements link to plans, suites, cases, execution tasks, attempts, evidence and defects. Manual results include the authenticated tester and observed revision/environment. Automated results include framework/tool version, runner/device, timestamps, source, test configuration and artifacts. Preserve failures and retries as separate attempts. Keep passed, failed, skipped, cancelled, timed-out, not-run and unsupported outcomes distinguishable.

Detect and reuse existing frameworks before adding one. Use Playwright for web and current Electron coverage. Verify the GPUI client with native interaction tests. Reuse Vitest, pytest and standard reports where applicable. Maestro/Appium and native mobile frameworks are additional supported paths after validation. Existing Jest/Cypress/Detox/Flutter/Go/Rust/JVM/.NET suites need not migrate. Security, performance, accessibility, contract, fuzz, mutation and resilience tools enter through capability adapters; do not bundle every runtime into the installer.

## Automation and gates

Use Supervised, Balanced (default) and Autopilot under [ADR-0036](../adr/0036-supervision.md). Preserve [action policy](../07-settings-and-policies.md) and [independent evidence gates](../diwan/controls.md#evidence-gates) in every preset. A draft cannot dispatch without the relevant authority.

Classify application defects, test defects, infrastructure failures, flakiness, missing capability and authorisation failures separately. Bound retries/remediation; do not weaken assertions until tests turn green. Material fixes require an independent verifier attempt; a second paid provider is not mandatory. Protected actions/releases retain their approvals.

Gates bind the exact revision, environment, test selection, evidence and policy version. Required missing/stale/skipped tests block the gate unless a scoped authorised waiver explicitly permits it. Technical verification, deployment and business acceptance remain separate milestones. Reports name unverified targets and reproducible evidence.

## Browser tools

See [browser automation tools](quality-and-environments.md#browser-automation-tools). Playwright and optional ego-lite are tools below Diwan's orchestration layer. Agent browsing does not become a test pass without assertions. Preserve dedicated profiles, controlled takeover, session recovery and permission-checked evidence.

## Acceptance evidence

A requirement becomes editable manual/automated cases; a failing test produces a linked defect; bounded remediation preserves original evidence; independent retesting satisfies a revision-bound gate. Missing iOS infrastructure must remain unavailable, not passed. Tasks: DIW-716–720/726.
