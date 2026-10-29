# ADR-0008 · Diwan owns the project lifecycle (GitHub, GitLab, local)

**Status:** Accepted · 2026-10-29

## Context
Agents need a consistent, well-configured repository: protected default branch, CI, labels, webhooks, conventions files, and a predictable folder layout on every machine. Pointing Diwan at arbitrary folders leads to drift and unsafe edits in the user's working copy.

## Decision
- Diwan **creates or imports** each project's repository and provisions it through an idempotent, visible `ProjectProvisionWorkflow`.
- Supported hosts: **GitHub** (Diwan GitHub App), **GitLab** (gitlab.com or self-hosted, token), **Local only**. A `CodeHost` interface abstracts repo creation, protection, labels, webhooks, change requests (PR/MR), checks and merge.
- Every machine uses `~/Diwan/<Workspace>/<project>` for the **main clone** (user-owned, never written by agents) and `~/Diwan/.diwan/worktrees/...` for per-task sandboxes.
- Daily drift check of host settings.

## Consequences
- Uniform behaviour across hosts; UI says "change request" generically.
- Requires broader host permissions (repo admin) — documented and requested explicitly.
- Local-only projects get review/merge inside Diwan.

## Alternatives
Link-only (no provisioning): less permission, but no guarantees about protection/CI/webhooks. Rejected.
