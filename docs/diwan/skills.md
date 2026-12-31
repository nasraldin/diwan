# Portable skills and reviewed learning

[Workflow automation](workflow-authoring.md) · Compile reviewed workflows into one typed plan.

[Interaction Engine](interaction-operations.md) · Review learned workflows and preserve scoped session views.

[Session target](session-terminal.md) · Require independent terminal grants. A shared agent grants no shell access.

[Workspace target](ui-packages.md) · Install declarative data only. Review new behavior independently.

[ADR-0041](../adr/0041-extensions.md) · [Adapter examples](../09-skills-and-plugins.md) · [Extension operations](extension-operations.md)

![Progressive loading](visuals/ext-skill.svg)

Keep [Agent Skills](https://agentskills.io/specification) portable. Example `rust-code-review/SKILL.md` follows.

```markdown
---
name: rust-code-review
description: Review Rust changes for ownership, concurrency and cancellation defects.
---

Read references/review-checklist.md for changed modules.
Consult references/rust-guidelines.md for disputed rules.
Report reproducible findings using assets/report-template.md.
Request validation through the approved scripts/validate.sh action.
```

Index only name, description, targets, owner, digest and compatibility. Load selected instructions next, then referenced files as needed. Bound depth, bytes and tokens. Reject traversal, symlink escapes and cycles. Validate dependency versions and license. Scripts need separate executable grants and isolation. No implicit permission from allowed-tools metadata or source control.

## Nine scopes

| Scope | Example |
|---|---|
| Built-in | Handoff conventions |
| Organization | Mandatory review policy |
| Workspace | Product vocabulary |
| Team | QA checklist |
| Project | Posta build guide |
| Agent Profile | Reviewer rubric |
| Individual Agent | Assigned specialization |
| Task | One acceptance checklist |
| Personal | Private formatting preference |

Resolve applicable scopes against membership and target agent. Intersect restrictions first. Narrower preferences may refine unlocked defaults only. Deduplicate equal digests. Report incompatible pins and ambiguous same-name sources with provenance for explicit choice. Never share personal content on delegation. Pin an effective snapshot per run. Re-resolve on transfer and reject lost grants.

Compile to the capability-tested runtime overlay for Claude Code, Codex, Gemini CLI, opencode or native Diwan. Use an isolated disposable copy for file-only integrations. Preserve user files byte-for-byte. Ignore unreviewed repository directives during admission. Record unsupported features and block only dependent steps. Remove the overlay on cancellation and verify no residual files or secrets.

## Agent-built extensions

![Builder and promotion gates](visuals/ext-builder.svg)

Example request — “Add an Agent Productivity widget in Marsad with time, cost and team filters.” Search compatible widgets and existing read APIs first. Reconfigure an existing widget when possible. Otherwise specify aggregated measures, time range, team visibility, empty states and resource bounds. Avoid exposing private prompts or ranking people by raw token count.

```mermaid
flowchart TD
 R["User request"] --> S{"Reusable component"}
 S -->|Yes| C["Configure existing view"]
 S -->|No| B["Draft manifest and isolated build"]
 B --> T["Test with synthetic team data"]
 C --> T
 T -->|Fail| F["Return findings"]
 T -->|Pass| P["Package and show permission diff"]
 P --> A{"Owner approval"}
 A -->|Yes| M["Activate and monitor"]
 A -->|No| D["Keep private draft"]
 M -->|Regression| Q["Disable or roll back"]
```

Playground execution requires a separate test grant, no production credentials, no production effects and a disposable sandbox. Test scope isolation, API compatibility, RTL, keyboard access, cancellation, memory and cleanup. Installation does not grant publishing. An agent cannot approve its own package or publish it autonomously.

## Skill Learning and Promotion

Find a recurring verified pattern across accepted tasks. With permission, extract the minimum general method, remove secrets, personal references and customer content, and attach permitted evidence. Test against held-out success and failure cases. Require independent review and target owner approval. Publish a versioned project copy with provenance and rollback. Revoke losing access immediately when a member leaves. Retain approved project knowledge under project retention rules. Private drafts, sessions, credentials and unrelated references remain private. Revalidate promoted versions after regressions or source revocation.
