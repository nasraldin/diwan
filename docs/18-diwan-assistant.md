# 18 · Diwan Assistant · مساعد ديوان

The Assistant can explain [journaled decisions](diwan/controls.md) and propose a plan amendment. It submits the same authenticated commands as other clients and cannot approve its own proposals.

The [AI Configuration Assistant](diwan/setup.md#six-configuration-features) may explain resource usage and propose a reversible configuration diff. Validate it with the normal planner. Never let a suggestion install a component, change a grant or disclose a secret on its own.

The Assistant may propose [workspace redesigns](diwan/workspaces.md), explain blockers and request [supervisor intervention](diwan/teams.md). Commands always pass through the same authorization boundary. Assistant access does not expose personal memory.

> **Product scope:** the Assistant, local-model support, routing and basic mode belong to Community. This feature remains planned. [ADR-0016](adr/0016-community-and-enterprise.md) broadens its audience to teams; future queries and actions must use the caller’s project membership and authority, not assume that every caller is the installation owner.

The Assistant is Diwan's own agent — the one you talk to. It is the user-facing side of the **Manager** role ([06](06-agents-and-providers.md)).

Screen: [S16 Assistant](screens/S16-assistant.md). Entry points: ⌘K "Ask Diwan" ([S10](screens/S10-command-palette.md)), Assistant panel (desktop/web), Ask button + voice (iOS), Telegram bot.

## 1. What it does

| Kind | Examples | How |
|---|---|---|
| **Answer** | "What did Codex do today on Ajrly?" · "Why is AJR-142 blocked?" · "How much did Claude cost me this week?" · "Explain PR #48 simply" | Read tools over live data, docs, repos |
| **Act** | "Pause everything on Work" · "Give AJR-151 to Builder on Codex" · "Create a private GitHub project called Ajrly" · "Plan the payments epic" | Action tools → policy check → confirmation card |
| **Advise** | "Which tasks are risky to auto-merge?" · "Is my Claude plan worth it?" · "Suggest policy changes from last week" | Analysis over usage, audit, retro data; output as proposals |
| **Guide** | During setup: explain options, recommend, fill forms | Form-filling tools; never submits |

Language: replies in the language of the user's message (Arabic or English); UI labels follow the device language.

## 2. Knowledge sources

| Source | Access | Notes |
|---|---|---|
| Live Diwan state (workspaces, projects, board, runs, approvals, usage, audit) | Read tools via API | Always current; never from model memory |
| Project docs, `AGENTS.md`, README, ADRs | Read (repo files on a runner) | Per project |
| Repository code | Read-only search on main clone | For "explain"/"where is" questions |
| Conversation history | Stored in Diwan | Survives provider switches |
| Diwan's own docs | Bundled | For "how does Diwan…" questions |

## 3. Tools (MCP, exposed to the Assistant)

| Tool | Purpose | Policy action |
|---|---|---|
| `diwan.query` | Structured read queries (tasks, runs, usage, audit) | — (read) |
| `diwan.repo.search` / `diwan.repo.read` | Read code/docs on main clone | — (read) |
| `diwan.form.fill` | Fill a form/wizard draft (setup, project, settings) | — (draft only) |
| `diwan.action.propose` | Propose any catalogued action | the action's own policy |
| `diwan.run.control` | Pause/resume/stop runs | `assistant.act` |
| `diwan.task.create` / `assign` | Create/assign work items | `task.create`, `assistant.act` |
| `diwan.project.create` | Start project wizard draft → Review | `project.create` |
| `diwan.policy.propose` | Propose policy change | `policy.change` (Ask 🔒) |
| `diwan.command.run` | Run a whitelisted Diwan CLI command | `assistant.run_command` |

**Every action is shown as a confirmation card** unless its policy is Auto. The Assistant can never change policies or its own permissions without approval (P4).

## 4. Providers, routing and fallback

### 4.1 Profile
`Assistant` is a built-in agent profile with its own provider chain, budget and instructions (Agents → Profiles → Assistant). Default chain: **Claude → Codex → Gemini → (optional local model)**.

### 4.2 Implicit local CLI sessions
Before any account is added (first run), a signed-in agent CLI detected on a runner (Claude Code, Codex) is registered as an implicit account `local:<tool>@<machine>`. The Assistant can use it immediately; usage is tracked like any account. It can be converted to a named account in C3.

### 4.3 Per-message routing
For every user message:

1. **Classify** the request (cheap heuristic + tiny model when available): `quick` (status, lookup, simple command) or `deep` (planning, review, analysis, long explanation). User can force with "think deeply" or the ⚡/🧠 toggle.
2. **Pick tier**: `quick` → fast/cheap model of the chosen provider; `deep` → strongest available model.
3. **Pick account**: first account in the chain that is **Active**, under the Assistant budget, and has capacity. Skip Cooling/Exhausted/Error accounts.
4. **Call**; on `rate_limited`/error mid-answer → mark account, retry the same turn on the next account (transparent to the user; partial output discarded).
5. **Record** usage and show "answered by {provider}" under the message.

### 4.4 Conversation continuity
Conversations are stored in Diwan (`AssistantConversation`, `AssistantMessage`). Each turn sends the needed history and tool results to whichever provider answers. Switching providers between or within turns keeps the conversation intact; the UI shows a subtle note: *"answered by Codex · Claude back at 14:00"*.

### 4.5 Basic mode (no AI available)
If no account can answer (all cooling/exhausted/offline), the Assistant switches to **basic mode** and says so in a banner. Basic mode is deterministic:

| Intent (EN/AR patterns) | Result |
|---|---|
| what needs me · ماذا ينتظرني | Needs-you list |
| status of AJR-142 · حالة AJR-142 | Task summary card |
| pause all / pause Work · أوقف الكل | Pause confirmation card |
| approve PR #48 · وافق على PR #48 | Approval card |
| usage today · الاستهلاك اليوم | Usage card |
| help · مساعدة | List of basic commands |

Implemented with a small intent grammar + entity extraction (task keys, PR numbers, workspace/project names) — no model needed. Community supports a **local model** (for example through a self-hosted runtime) for offline answers. The user chooses whether to install it; full offline answers require that model and runtime to be available. No cloud fallback is mandatory.

## 5. Setup mode (first run)
- Becomes available right after **C1** if an agent is usable; otherwise the panel shows "Connect an agent account (step C3) and I'll help" plus basic mode.
- Can explain options, recommend choices and **fill the same forms** (`diwan.form.fill`); the user sees fields being filled and the Review step opens for confirmation.
- Never touches owner/auth/secret fields (L2).

## 6. Memory & privacy
- Conversations kept 90 days by default; pin to keep.
- The Assistant may store **user preferences you confirm** ("prefer Codex for reviews") as settings proposals, never silently.
- Each answer lists sources used (tasks, runs, files) as chips.

## 7. Quality bar
| Requirement | Target |
|---|---|
| Quick answers | < 3 s to first token (quick tier) |
| Factual answers | Must cite live data via tools; no answers about state from model memory |
| Actions | 100% go through policy + confirmation (unless Auto) |
| Availability | Basic mode always available when the control plane is up |

## Engineering supervisor tools

Use typed read tools and action intents for readiness/planning, agent capabilities, project evidence, QA, approvals and integration. Reuse the same authorised service handlers through UI/API/MCP; do not create a privileged MCP backdoor. Model-supplied actor/approval provenance is never trusted.

Answers distinguish confirmed, potential and unknown findings and link source revisions. The supervisor can propose tasks/tests/remediation but cannot turn missing requirements into approved behaviour or skip a required gate. Exact/vector/graph retrieval and verified past outcomes provide project memory; storing graph relationships does not retrain a model. See [intelligence](platform/architecture-intelligence.md) and [Quality Engine](platform/quality-engine.md).
