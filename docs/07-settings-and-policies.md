# 07 · Settings & policies

[Workflow automation](diwan/workflow-authority.md) · Recheck grants at dispatch.

[Interaction Engine](diwan/interaction-authority.md) · Keep private recording off by default.

[Infrastructure Engine](diwan/infrastructure-authority.md) · Preserve locked production Ask.

[Delivery Engine](diwan/devops-authority.md) · All proposed scopes preserve globally locked production Ask.

[Quality Engine](diwan/quality-operations.md) · Balanced defaults apply above mandatory evidence floors.

[Execution environments](diwan/environment-resources.md) · Broker preview routes and temporary credentials.

[Project architecture](diwan/project-integration.md) · Recheck grants, evidence, policy and exact revisions at publication.

[Session architecture](diwan/session-operations.md) · Use Balanced for ordinary sessions.

[Workspace architecture](diwan/ui-operations.md) · Scope style choice independently of policy.

[Reliability architecture](diwan/telemetry.md) · Adaptive collection does not expand consent.

[Communication architecture](diwan/network-operations.md) · Network profiles cannot grant permissions.

[Extension architecture](diwan/tooling.md) · Evaluate connector effects per call, including on handoff.

[Balanced routing and independent Local Only](diwan/ai-routing.md) · ADR-0040

[Offline access and sync settings](diwan/synchronization.md) · ADR-0039

[Adaptive default and live performance profiles](diwan/resources.md) · ADR-0038

For the target, apply [mandatory authorization](diwan/security.md#permission-resolution) after ordinary catalog resolution. The seven [security profiles](diwan/isolation.md) are independent of installation and automation. Recheck effective grants at each protected operation.

The [installation preset](diwan/setup.md) supplies editable component defaults. It is independent of FR-81 automation settings and workspace style. Persist versioned overrides, show value provenance, recheck policy on apply and use [migration controls](diwan/lifecycle.md) for stateful changes.

[Team grants](diwan/teams.md) constrain existing action modes. Resolve every scope on the server and runner at execution time. A layout preference cannot make an approval implicit. Deny absent grants and invalidate approvals on changed inputs.

> **Target requirement:** every setting and permission must be enforced by the system — never only written into an agent's prompt. The pure engine in `node/internal/policy` is implemented, but applications do not yet call it. Workflow gates, ApprovalWorkflow, policy management UI/API and full runner-side enforcement remain planned ([implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot)).

## 1. One settings model, every client

All settings are declared once as Zod schemas in `packages/contracts/src/settings`, each with metadata:

```ts
defineSetting({
  key: 'notifications.quietHours',
  type: z.object({ start: z.string(), end: z.string() }).nullable(),
  default: { start: '23:00', end: '07:00' },
  scopes: ['global', 'workspace'],
  risk: 'low',
  surface: ['desktop', 'web', 'ios', 'cli'],
});
```

- Labels and descriptions are not in the definition. They live in `packages/i18n` under keys derived from the setting key: `settings.notifications.quietHours.label` → "Quiet hours" / «ساعات الهدوء», `settings.notifications.quietHours.description`.
- `defineSetting` refuses a default that does not match its type. Scope levels are `global` · `workspace` · `project` · `agentProfile` · `workItem` · `run` (§2).
- Action modes (§4) are not settings: they come from the action catalog and policy rules.

- **Desktop/web** render the Settings screens from the schema (no hand-built form per setting).
- **iOS** shows the subset marked `ios`.
- **CLI**: `diwan config get|set|explain <key> [--workspace w] [--project p]`.
- **Assistant**: can explain settings and *propose* changes; changes go through `policy.change`.
- **Agents** read via an MCP tool (`diwan.settings.get`), never write.

## 2. Scopes, inheritance, locks

```
Global → Workspace → Project → Agent profile → Work item → Run
```

- The most specific scope wins.
- A value can be **locked** at any scope; lower scopes cannot override it.
- **Explain** returns the full resolution chain:

```
$ diwan config explain policy:git.merge --project ajrly --branch main
mode: ask   (locked at Global by you on 2026-10-29)
  Global      ask   🔒
  Workspace   —
  Project     auto  (ignored: locked above)
```

Every settings UI shows the effective value, its origin scope and a lock icon.

How an action's mode resolves (`node/internal/policy`):

1. Global starts at the catalog default (§4); for `git.merge` the default-branch row applies unless the context says the branch is not the default.
2. A rule applies when its scope is in the action's chain and its conditions hold. A rule whose condition needs a fact the context leaves out, or a `paths` condition that only some touched paths match (or match only when case is ignored), is unsure. Unknown never loosens: every combination of unsure rules matching or not is resolved and the strictest result wins, so the answer is at least as strict as for any value the facts could have. More than 12 unsure rules in one decision is refused (`undecidable`). The policy engine refuses malformed rule conditions (`invalid_policy`), including invalid provider, profile or risk values. Context and rules supplied as JSON must each be a complete document. Extra values produce `invalid_context` or `invalid_policy` respectively.
3. At one level, locked rules beat unlocked ones, then the strictest mode wins (ties: lowest rule id).
4. The most specific level wins, unless a more general level is locked; lower values then show "ignored: locked above".
5. Only a human Global rule may change an ordinary catalog lock. Apply the mandatory floor even to that rule, approved proposals and presets.
6. Require Ask or Off for `policy.change`, `language.change`, `deploy.production` and `git.merge` on the default branch or when branch status is unknown. Off vetoes. The executor refuses unattended grants for these actions.

The explain output names each level of the context (Global, Workspace, Project, Agent, Work item, Run), marks catalog values "(default)" and rules applied for safety "(applied to be safe: unsure of …)". English shows modes as the CLI's lower-case words; Arabic shows their names. Text lives in `packages/i18n` (`policy.explain.*`, `scope.*`).

## 3. Autonomy modes

| Mode | EN | AR | Behaviour |
|---|---|---|---|
| `off` | Off | إيقاف | Never allowed; agent receives a refusal with the reason |
| `ask` | Ask | اسأل | Creates an Approval; step waits |
| `notify` | Notify | أبلغ | Runs, then sends an Update notification |
| `auto` | Auto | تلقائي | Runs silently (still audited) |

## 4. Action catalog (v1)

| Action id | Description | Default mode | Default lock |
|---|---|---|---|
| `agent.run.start` | Start a run on a task | auto | — |
| `agent.run.resume_after_limit` | Continue on another provider after a limit | notify | — |
| `provider.fallback` | Switch provider for a task | notify | — |
| `provider.use_paid_api` | Use an API-key (pay-per-use) account | ask | — |
| `budget.exceed` | Request an authorized cap revision before further spend | ask | Mission ceiling remains binding |
| `plan.apply` | Apply a Planner proposal to the board | ask | — |
| `shell.exec` | Run a shell command outside the allow-list | ask | — |
| `shell.network` | Network access from a run (beyond package registries) | ask | — |
| `deps.add` | Add/upgrade a dependency | ask | — |
| `files.write.sensitive` | Write to sensitive paths (`infra/**`, `.github/**`, `**/migrations/**`, `*.env*`) | ask | — |
| `files.delete` | Delete files | notify | — |
| `git.push` | Push task branch | auto | — |
| `ci.run` | Run the tests and CI checks of a task | auto | — |
| `git.force_push` | Force-push | off | Global 🔒 |
| `git.pr.open` | Open a PR | notify | — |
| `git.merge` (branch = default) | Merge into default branch | ask | Global 🔒 |
| `git.merge` (other branches) | Merge into non-default branch | notify | — |
| `deploy.staging` | Trigger staging deploy | notify | — |
| `deploy.production` | Trigger production deploy | ask | Global 🔒 |
| `secrets.read` | Agent reads a secret value | off | Global 🔒 |
| `policy.change` | Any change to policies/settings proposed by an agent | ask | Global 🔒 |
| `task.create` | Agent creates new work items | notify | — |
| `project.create` | Create a project (wizard submit) | ask (you press Create) | — |
| `repo.create` | Create a repository on a code host | ask | — |
| `repo.protect` | Set branch protection on default branch | auto (during provisioning) | — |
| `repo.settings.change` | Change host settings of an existing repo (protection, webhooks, labels, drift fix) | ask | — |
| `repo.delete` | Delete a repository on a host | ask + typed confirmation | Global 🔒 |
| `assistant.act` | Assistant performs a non-destructive action (pause/resume, assign, comment) | ask (confirmation card) | — |
| `assistant.run_command` | Assistant runs a whitelisted Diwan CLI command | ask | — |
| `language.change` | An agent or the Assistant proposes text changes or a language pack (applied as a reviewed publish, [21 §9](21-languages-and-text.md)) *(planned)*. Ask is a floor: it can be locked at Ask or Off, never Notify or Auto | ask | Global 🔒 |

New actions default to **ask** until explicitly configured. An id that is not in the catalog at all is refused (Off), never guessed.

Each action also has a baseline risk (low/medium/high) in the catalog; the context can raise it, never lower it. Every Global-locked action and `files.write.sensitive` are high; `agent.run.start`, `agent.run.resume_after_limit`, `provider.fallback`, `git.push`, `ci.run`, `git.pr.open`, `task.create`, `repo.protect` and `assistant.act` are low; the rest are medium.

## 5. Rules with conditions

```yaml
# .diwan/project.yaml (optional config-as-code, synced both ways)
policies:
  git.merge:
    - when: { branch: main }                       mode: ask
    - when: { labels: [docs], diffLines: "<50" }   mode: auto
  files.write.sensitive:
    - when: { paths: ["infra/**", ".github/**", "**/migrations/**"] }
      mode: ask
      requireReview: [security]
  budget.exceed: { mode: ask, perTaskUsd: 5 }
  provider.fallback: { mode: notify }
approvals:
  timeout: 12h
  onTimeout: deny          # deny | escalate
```

Supported conditions: `branch`, `paths` (glob), `labels`, `diffLines`, `filesChanged`, `costUsd`, `provider`, `profile`, `timeWindow`, `risk`.

## 6. Policy engine

```ts
decide(action: unknown, ctx: unknown, rules: unknown): Decision
// Decision = { action, mode, risk, ruleId, scope, lock, requireReview, perTaskUsd,
//              requiresTypedConfirmation, chain, refusal }
explain(decision, t): string          // §2 format, through i18n
checkPolicyChange(change, ctx, rules)  // apply · decide (policy.change) · refused
```

- **Pure and deterministic.** Time is an input (`ctx.now`, `ctx.timeZone`); no I/O, clock or randomness. The decision is plain data.
- **Fails closed.** An unknown action, a context or a rule set that fails its `packages/contracts` schema (`ActionContext`, `PolicyRuleSet`) gives Off with a typed `refusal` (`unknown_action` · `invalid_context` · `invalid_policy` · `undecidable`), an i18n message and one issue per bad field. A refusal keeps the action's effective risk (the context can still raise it). Paths must be inside the repository and free of control characters; they are normalised (`./`, `//`, `..`, `\`) before matching, and `**` matches any character. The engine reads rules strictly (`StrictPolicyRule`): an unknown or misspelt key anywhere in a rule (`branches`, `lockd`) makes the policy unreadable, so every action is refused until it is fixed. The published `PolicyRule` stays open for API clients.

Enforced at two layers:

1. **Workflow layer** — Workflow adapters call `decide` before every step; `ask` creates an Approval and waits for a signal.
2. **Runner layer** — policies are compiled into each agent's native controls: Claude Code hooks and permission rules, Codex sandbox/approval mode, command allow/deny lists, path guards in the worktree wrapper. A blocked tool call returns the reason to the agent.

Use the approved decision fixtures for cross-language verification. Expiry consumes no approval and never issues a grant. A late reply cannot revive an old request.

## 7. Approvals

Approval card content (same on every surface):

1. **What** — action in plain words ("Merge PR #48 into main").
2. **Why it needs you** — the rule and its scope ("Policy git.merge · branch main → Ask · locked at Global").
3. **Evidence** — CI, review, criteria x/y, diff stats, cost so far.
4. **Risk** — low / medium / high (from action + conditions).
5. **Choices** — Approve · Always allow here · Deny (with note) · Edit & approve (commands only).

Rules:
- "Always allow here" shows the rule it will create (scope + conditions) before saving.
- High-risk approvals require authenticated in-app confirmation with device verification. Remote responses are limited to low or medium risk, subject to the channel policy. Reject higher limits at input.
- Batch approve: select several low-risk approvals in the inbox.

## 8. Presets and global controls

| Preset | Summary |
|---|---|
| **Supervised** | Every action Ask; good for new projects |
| **Balanced** (default) | Table in §4 |
| **Autopilot** | Ask becomes Notify and Notify becomes Auto |

For [supervisor decisions](diwan/controls.md), applying a preset cannot authorize a cap increase, change the mission or bypass release approval. In every preset, an action locked at Global keeps its §4 mode and lock, and an action that is Off stays Off. `presetMode` in `packages/contracts` (`actions.ts`) gives the mode of an action under a preset; S12 B3b shows it, read-only, for the actions agents take alone (decided by the owner on 7 December 2026).

- **Away mode** — switches notification routing profile; optional "pause new runs while away".
- **Quiet hours** — only Critical breaks through.
- **Kill switches** — Pause all · pause workspace · pause project · disable provider · stop run. Available on Home, menu bar, iOS widget and `diwan pause`.

## 9. Audit, versioning, dry-run

- Every setting change and decision → event: who (user/device/agent/channel), before, after, reason.
- Settings are versioned per scope; **Revert** restores a previous version.
- `diwan policy test --since 7d` replays recorded actions against draft rules: "would have asked 4 times, auto-approved 31, blocked 1".

## 10. Agents and permissions (P4)

Agents may read settings and *propose* changes (e.g. "allow me to run `pnpm install` in this project"). A proposal becomes an Approval for `policy.change`, which is Ask and locked at Global. No agent — including Manager — can raise its own permissions.

`checkPolicyChange` enforces this before an Approval is created:

- A proposal carries the rule without `createdBy`, `createdAt` or `version`; the server sets them (`user` for you, `approval:proposal` for an approved proposal).
- An agent or the Assistant can't lock a rule, or change or remove one you locked.
- A proposal looser than **any** lock that could cover it (every catalog row of the action and every locked rule at its level or above, whatever their conditions) is refused: only you can loosen a lock, in Settings › Policies.
- Nobody, you included, can set a value below a lock from a narrower scope, or take `policy.change` / `language.change` below Ask. If the locks above a rule can't be worked out (`undecidable`), the change is refused, never treated as unlocked.

## 11. Community permissions and Enterprise governance

Authentication, project RBAC, action policies, approvals, secret protection and local audit/export belong to Community. Enterprise adds organisation-wide policy distribution, delegated administration, separation of duties and compliance reporting ([23](23-editions-and-commercial-boundary.md#3-enterprise-modules)).

The current `global → workspace → project → agentProfile → workItem → run` chain resolves autonomy inside one installation. It is not a human membership model or an implemented organisation hierarchy. A future governance scope must have explicit conflict and lock rules; an Enterprise module cannot silently override an existing lock or grant an agent more access. Team approvals must identify both the authenticated actor and the current project authority. See [collaboration](platform/collaboration-and-authority.md).

## Automation presets and mandatory restrictions

`AutonomyMode` remains Off/Ask/Notify/Auto. [ADR-0036](adr/0036-supervision.md) resolves FR-81 to Supervised, Balanced (default) and Autopilot. Use §8 with mandatory restrictions for every [mission](diwan/supervision.md). All three remain Community.

Apply the mandatory floors and intersect project, installation and device restrictions after ordinary settings. Recheck current approval at dispatch and immediately before the effect.

Approvals bind authenticated identity, exact input/resource/revision, policy version, expiry and limits. Material changes need reevaluation. No model can self-approve, expand access or weaken a locked policy. Production/destructive/sensitive actions retain their scoped approvals. Presets do not grant unbounded retries, resources or financial authority.

Numeric retry/fix budgets and any migration from the existing low/medium/high risk schema are explicit task decisions; the historical R0–R4 suggestion is not an approved schema replacement. See [QA gates](platform/quality-engine.md) and ADR-0019.
