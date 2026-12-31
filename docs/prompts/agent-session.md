# Agent session prompt

Start a scoped task with the [repository rules](../../AGENTS.md). Replace the task key and describe the evidence expected.

~~~text
Work on Diwan task <KEY>. Read AGENTS.md, scoped instructions, ADR-0033, ADR-0034, ADR-0035, ADR-0036, ADR-0037,
docs/diwan/README.md, the owning contract, roadmap and traceability first.
Check authorization, status, dependencies, branch and existing code before edits.
State the acceptance tests and distinguish beta behavior from migration work.

Preserve compatibility and rollback. Separate persistent identity, task, attempts,
leases and project knowledge. Never infer authority from a model or layout.
Keep personal data off shared workspaces. Test stale grants and retries.
For client work implement semantic actions and switchable presentation.
Do not copy a historical Figma shell. Test Arabic and English, both themes,
keyboard use, safe reset, state retention and resource disposal.

Update decisions, requirements, diagrams and test evidence together.
Follow the verification, review, sign-off and handoff workflow in AGENTS.md.
Report what ran, what failed, what remains unverified and the next safe step.
~~~
