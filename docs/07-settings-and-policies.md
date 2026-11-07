# 07 · Settings & policies

> Every setting and permission is enforced by the system — never only written into an agent's prompt.

## 1. One settings model, every client

All settings are declared once as Zod schemas in `packages/contracts/settings`, each with metadata:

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
| `budget.exceed` | Continue past a budget | ask | — |
| `plan.apply` | Apply a Planner proposal to the board | ask | — |
| `shell.exec` | Run a shell command outside the allow-list | ask | — |
| `shell.network` | Network access from a run (beyond package registries) | ask | — |
| `deps.add` | Add/upgrade a dependency | ask | — |
| `files.write.sensitive` | Write to sensitive paths (`infra/**`, `.github/**`, `**/migrations/**`, `*.env*`) | ask | — |
| `files.delete` | Delete files | notify | — |
| `git.push` | Push task branch | auto | — |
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

New actions default to **ask** until explicitly configured.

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
  onTimeout: deny          # deny | auto | escalate
```

Supported conditions: `branch`, `paths` (glob), `labels`, `diffLines`, `filesChanged`, `costUsd`, `provider`, `profile`, `timeWindow`, `risk`.

## 6. Policy engine

```ts
decide(action: ActionId, ctx: ActionContext): Decision
// Decision = { mode, reason, ruleId, lockedAt?, risk }
```

Enforced at two layers:

1. **Workflow layer** — Temporal workflows call `decide` before every step; `ask` creates an Approval and waits for a signal.
2. **Runner layer** — policies are compiled into each agent's native controls: Claude Code hooks and permission rules, Codex sandbox/approval mode, command allow/deny lists, path guards in the worktree wrapper. A blocked tool call returns the reason to the agent.

Starts as a small TypeScript rules engine; Cedar is the upgrade path if rules grow complex (ADR-0005).

## 7. Approvals

Approval card content (same on every surface):

1. **What** — action in plain words ("Merge PR #48 into main").
2. **Why it needs you** — the rule and its scope ("Policy git.merge · branch main → Ask · locked at Global").
3. **Evidence** — CI, review, criteria x/y, diff stats, cost so far.
4. **Risk** — low / medium / high (from action + conditions).
5. **Choices** — Approve · Always allow here · Deny (with note) · Edit & approve (commands only).

Rules:
- "Always allow here" shows the rule it will create (scope + conditions) before saving.
- High-risk approvals require Face ID / Touch ID on Apple devices and are **not** available on Telegram/WhatsApp/email by default (setting `approvals.remoteChannels.maxRisk`).
- Batch approve: select several low-risk approvals in the inbox.

## 8. Presets and global controls

| Preset | Summary |
|---|---|
| **Supervised** | Most actions Ask; good for new projects |
| **Balanced** (default) | Table in §4 |
| **Autopilot** | Everything Notify/Auto except the Global locks |

- **Away mode** — switches notification routing profile; optional "pause new runs while away".
- **Quiet hours** — only Critical breaks through.
- **Kill switches** — Pause all · pause workspace · pause project · disable provider · stop run. Available on Home, menu bar, iOS widget and `diwan pause`.

## 9. Audit, versioning, dry-run

- Every setting change and decision → event: who (user/device/agent/channel), before, after, reason.
- Settings are versioned per scope; **Revert** restores a previous version.
- `diwan policy test --since 7d` replays recorded actions against draft rules: "would have asked 4 times, auto-approved 31, blocked 1".

## 10. Agents and permissions (P4)

Agents may read settings and *propose* changes (e.g. "allow me to run `pnpm install` in this project"). A proposal becomes an Approval for `policy.change`, which is Ask and locked at Global. No agent — including Manager — can raise its own permissions.
