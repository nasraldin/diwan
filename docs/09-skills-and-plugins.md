# 09 · Skills & plugins

Apply [extension review](diwan/data-trust.md#extensions-and-protected-views) to MCP tools, skills, adapters and generated packages. A changed manifest cannot silently expand privileges.

Use the [Component Marketplace](diwan/setup.md#six-configuration-features) to review providers, engines, plugins and styles. Apply the same publisher, integrity, compatibility and permission checks to online and offline packages. A style cannot install executable extensions.

[Runtime skills](diwan/runtime.md) stay independent of models. Validate [module registrations](diwan/registries.md) before activation. Keep executable extensions separate from declarative [workspace styles](diwan/workspaces.md).

## 1. Goal

Write a skill, rule or MCP configuration **once** and have every agent that should use it receive it in its own native format.

Marketplaces, installing with review, permissions, building and publishing are specified in [extensions](platform/extensions.md) (FR-96, approved in direction on 11 November 2026). This document stays the specification of the registry and of compilation.

## 2. Registry

| Field | Notes |
|---|---|
| `name`, `description` | Description decides when agents use it |
| `content` | `SKILL.md` + optional files (scripts, templates) |
| `kind` | `skill` (instructions + files) · `rule` (always-on instructions) · `mcp` (MCP server config) · `command` (slash/command template) |
| `scope` | global · workspace · project · agent profile |
| `targets` | adapters it applies to (default: all) |
| `version` | semver; runs record the version used |

Sources: authored in Diwan, imported from a Git repo/folder, or synced from a project's own `.claude/skills`, `AGENTS.md`, etc.

## 3. Compilation per adapter

At run start the runner resolves the effective set (scope inheritance, like settings) and writes it into the worktree:

| Adapter | Rules → | Skills → | MCP → |
|---|---|---|---|
| Claude Code | `CLAUDE.md` (Diwan section) | `.claude/skills/<name>/SKILL.md` | `.mcp.json` |
| Codex | `AGENTS.md` (Diwan section) | `.codex/skills/` or inlined into `AGENTS.md` | Codex config |
| opencode | `AGENTS.md` | opencode agents/commands | opencode config |
| Gemini CLI | `GEMINI.md` | inlined | settings file |

Compiled files are written inside a marked block (`<!-- diwan:begin -->…<!-- diwan:end -->`) so the project's own content is preserved, and they are git-ignored unless the project opts in.

## 4. Built-in Diwan skills

| Skill | Used by | Purpose |
|---|---|---|
| `diwan-handoff` | all | How to write `HANDOFF.md` and checkpoint |
| `diwan-ask` | all | When and how to ask the human instead of guessing |
| `diwan-criteria-evidence` | QA, Builder | Linking each acceptance criterion to evidence |
| `diwan-planner-output` | Planner | JSON schema for proposals |
| `diwan-review-rubric` | Reviewer | Severity levels and comment format |

## 5. Built-in MCP tools exposed to agents

| Tool | Purpose | Policy |
|---|---|---|
| `diwan.task.get` | Read task, criteria, links | auto |
| `diwan.task.comment` | Add an activity note | auto |
| `diwan.ask` | Ask the human a question | auto |
| `diwan.criteria.attach_evidence` | Attach evidence to a criterion | auto |
| `diwan.task.propose` | Propose new work items | `task.create` |
| `diwan.settings.get` | Read effective settings | auto |
| `diwan.policy.propose` | Propose a policy change | `policy.change` (Ask 🔒) |
