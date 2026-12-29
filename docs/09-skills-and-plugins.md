# 09 · Skills & plugins

[Session architecture](diwan/session-chat.md) · Review executable behavior separately from typed content.

[Workspace architecture](diwan/ui-packages.md) · Keep executable extensions out of layout packages.

Apply [extension review](diwan/data-trust.md#extensions-and-protected-views) to MCP tools, skills, adapters and generated packages. A changed manifest cannot silently expand privileges.

Use the [Component Marketplace](diwan/setup.md#six-configuration-features) to review providers, engines, plugins and styles. Apply the same publisher, integrity, compatibility and permission checks to online and offline packages. A style cannot install executable extensions.

[Runtime skills](diwan/runtime.md) stay independent of models. Validate [module registrations](diwan/registries.md) before activation. Keep executable extensions separate from declarative [workspace styles](diwan/workspaces.md).

## 1. Goal

Write a skill, rule or MCP configuration **once** and have every agent that should use it receive it in its own native format.

Follow [ADR-0041](adr/0041-extensions.md), [distribution review](platform/extensions.md) and [skill resolution](diwan/skills.md) for FR-96 and FR-224–243.

## 2. Registry

| Field | Notes |
|---|---|
| `name`, `description` | Description suggests relevance within authorized scope |
| `content` | `SKILL.md` + optional files (scripts, templates) |
| `kind` | `skill` (instructions + files) · `rule` (always-on instructions) · `mcp` (MCP server config) · `command` (slash/command template) |
| `scope` | Built-in · Organization · Workspace · Team · Project · Agent Profile · Individual Agent · Task · Personal |
| `targets` | adapters it applies to (default: all) |
| `version` | semver; runs record the version used |

Sources: authored in Diwan, imported from a Git repo/folder, or synced from a project's own `.claude/skills`, `AGENTS.md`, etc.

## 3. Compilation per adapter

Resolve approved pins into a runtime overlay. These are illustrative adapter targets subject to version-specific capability checks.

| Adapter | Rules → | Skills → | MCP → |
|---|---|---|---|
| Claude Code | `CLAUDE.md` (Diwan section) | `.claude/skills/<name>/SKILL.md` | `.mcp.json` |
| Codex | `AGENTS.md` (Diwan section) | `.codex/skills/` or inlined into `AGENTS.md` | Codex config |
| opencode | `AGENTS.md` | opencode agents/commands | opencode config |
| Gemini CLI | `GEMINI.md` | inlined | settings file |

For file-only adapters use a disposable isolated copy. Never write managed blocks into user files. Repository discovery requires review. Test cleanup on cancel and verify unchanged sources.

## 4. Built-in Diwan skills

| Skill | Used by | Purpose |
|---|---|---|
| `diwan-handoff` | all | How to write `HANDOFF.md` and checkpoint |
| `diwan-ask` | all | When and how to ask the human instead of guessing |
| `diwan-criteria-evidence` | QA, Builder | Linking each acceptance criterion to evidence |
| `diwan-planner-output` | Planner | JSON schema for proposals |
| `diwan-review-rubric` | Reviewer | Severity levels and comment format |

Additional target skills cover Architecture Review, Performance Review, Database Review, Test Planning, Incident Diagnosis, Documentation, Knowledge Capture, Cost Optimization, Release Readiness and Code Quality. Each uses scoped evidence and produces reviewable findings. None may approve its own changes.

## 5. Built-in MCP tools exposed to agents

Conceptual action examples only. The [beta MCP server](diwan/tooling.md) uses generated command names. Do not register these examples as aliases. Auto always requires effective authorization.

| Tool | Purpose | Policy |
|---|---|---|
| `diwan.task.get` | Read task, criteria, links | auto |
| `diwan.task.comment` | Add an activity note | auto |
| `diwan.ask` | Ask the human a question | auto |
| `diwan.criteria.attach_evidence` | Attach evidence to a criterion | auto |
| `diwan.task.propose` | Propose new work items | `task.create` |
| `diwan.settings.get` | Read effective settings | auto |
| `diwan.policy.propose` | Propose a policy change | `policy.change` (Ask 🔒) |
