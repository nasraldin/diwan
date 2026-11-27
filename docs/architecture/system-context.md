# System context

> C4 level 1. Who uses Moca Studio and which outside systems it depends on. Sources: [01](../01-vision-and-principles.md), [02](../02-product-requirements.md), [03 §1](../03-architecture.md#1-three-planes), [ADR-0016](../adr/0016-community-and-enterprise.md).

```mermaid
flowchart TB
  owner(["Owner<br/>one person today; teams planned (FR-64)"])
  member(["Team member<br/>planned"])
  studio["Moca Studio<br/>control plane, runners and clients<br/>Community Edition"]
  agents["Agent CLIs on the owner's machines<br/>Claude Code, Codex: built<br/>others: planned"]
  llm["Model providers<br/>reached by the agent CLIs, never by Moca Studio's server"]
  hosts["Code hosts<br/>GitHub, GitLab: planned"]
  notify["Push and messaging<br/>APNs, Telegram, email: planned"]
  work["Work and document systems<br/>Jira, Confluence: planned"]
  ent["Enterprise extensions<br/>separate repository: planned"]

  owner -- "desktop app: sets up, starts and watches runs" --> studio
  member -.-> studio
  studio -- "starts, pauses and stops agents in sandboxes" --> agents
  agents -- "the owner's own accounts" --> llm
  studio -.-> hosts
  studio -.-> notify
  studio -.-> work
  ent -.->|"public extension API only"| studio

  classDef planned stroke-dasharray: 5 5
  class member,hosts,notify,work,ent planned
```

| Element | Today | Notes |
|---|---|---|
| Owner | Built | Single owner per server, with passkeys, TOTP and recovery codes ([14 §3](../14-security-and-privacy.md)) |
| Agent CLIs | Built for Claude Code and Codex | Each signed-in CLI on a machine is a `localCli` provider account ([06](../06-agents-and-providers.md)) |
| Model providers | Outside Moca Studio | The agent CLI talks to its provider with the owner's own account; Moca Studio does not hold model API traffic |
| Code hosts, notifications, work systems | Planned | `packages/codehosts` is a scaffold; no notification delivery exists ([README](../../README.md#what-works-today)) |
| Enterprise | Planned | Community builds and runs without it ([23](../23-editions-and-commercial-boundary.md), [24](../24-extensions-and-distributions.md)) |
