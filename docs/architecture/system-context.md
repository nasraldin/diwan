# System context

> C4 level 1. Who uses Diwan and which outside systems it depends on. Sources: [01](../01-vision-and-principles.md), [02](../02-product-requirements.md), [03 §1](../03-architecture.md#1-three-planes), [ADR-0016](../adr/0016-community-and-enterprise.md).

```mermaid
flowchart TB
  owner(["Owner<br/>one person today; teams planned (FR-64)"])
  member(["Team member<br/>planned"])
  diwan["Diwan<br/>control plane, runners and clients<br/>Community Edition"]
  agents["Agent CLIs on the owner's machines<br/>Claude Code, Codex: built<br/>others: planned"]
  llm["Model providers<br/>reached by agent CLIs in the beta"]
  hosts["Code hosts<br/>GitHub, GitLab: planned"]
  notify["Push and messaging<br/>APNs, Telegram, email: planned"]
  work["Work and document systems<br/>Jira, Confluence: planned"]
  ent["Enterprise extensions<br/>separate repository: planned"]

  owner -- "desktop app: sets up, starts and watches runs" --> diwan
  member -.-> diwan
  diwan -- "starts, pauses and stops agents in sandboxes" --> agents
  agents -- "the owner's own accounts" --> llm
  diwan -.-> hosts
  diwan -.-> notify
  diwan -.-> work
  ent -.->|"public extension API only"| diwan

  classDef planned stroke-dasharray: 5 5
  class member,hosts,notify,work,ent planned
```

| Element | Today | Notes |
|---|---|---|
| Owner | Built | Owner access with passkeys, TOTP and recovery codes ([14 §3](../14-security-and-privacy.md)) |
| Agent CLIs | Built for Claude Code and Codex | A signed-in CLI is a candidate only on a runner with local authorization capability. Each attempt requires fresh consent ([06](../06-agents-and-providers.md)) |
| Model providers | Outside Diwan | The agent CLI talks to its provider with the owner's own account; Diwan does not hold model API traffic |
| Code hosts, notifications, work systems | Planned | `packages/codehosts` is a scaffold; no notification delivery exists ([README](../../README.md#what-works-today)) |
| Enterprise | Planned | Community builds and runs without it ([23](../23-editions-and-commercial-boundary.md), [24](../24-extensions-and-distributions.md)) |
