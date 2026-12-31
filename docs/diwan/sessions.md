# Conversations, terminals and live sessions

[Workflow automation](workflow-runtime.md) · Release workers on durable waits and pin running versions.

[Interaction Engine](interaction-continuity.md) · Fence old input and reconcile pending effects before resuming.

[ADR-0048](../adr/0048-sessions.md) · [Interactive lab](visuals/README.md#try-the-session-examples) · [Registry](session-registry.md) · [Qualification](session-benchmarks.md)

Nasr starts 20 agents and opens 15 terminals for Posta. Before closing the laptop, he checks which jobs run on the server and which depend on the Mac. On his tablet he sees the same permitted work, requests control of terminal 42 and redirects the supervisor. Two days later the Mac catches up from its own cursor. A five-year-old conversation can reopen if retained and authorized. Check its dependencies and grants again before creating a new attempt.

![Three devices sharing a session](visuals/ses-devices.svg)

## Boundaries

`Session Engine` is a set of Rust modules in [Diwan Core](system.md). Share typed contracts with the client core and reuse storage and policy services. Keep the process host alive independently of a renderer. Introduce a separate service only for a demonstrated deployment or isolation requirement.

```mermaid
flowchart TB
    Clients["Desktop, web, mobile and CLI"] --> Client["Shared client core"]
    Client --> Gateway["Session gateway"]
    Policy["Policy and resource budgets"] --> Gateway
    Gateway --> Manager["Session manager"]
    Manager --> Chat["Conversation engine"]
    Manager --> Terminal["Terminal engine"]
    Manager --> Runtime["Interactive runtime"]
    Terminal --> Host["Runner and PTY host"]
    Runtime --> Host
    Policy --> Host
    Host --> Store["Event and state store"]
    Chat --> Store
    Store --> Snapshot["Checkpoints and snapshots"]
    Store --> Search["Search and archive"]
```

| Entity | Identity and responsibility |
|---|---|
| Conversation | Durable history within one authorized scope |
| Thread | A reply path rooted at a message |
| Branch | Independent continuation pinned to an immutable parent revision |
| Session | Stable interaction identity, profile, context references and recovery policy |
| Run | A bounded execution request under the session |
| Attempt | Replaceable execution with a current runner and fencing token |
| Stream | Ordered delivery within an authorized generation |
| Attachment | One member and device connection with expiring rights |
| Checkpoint | Verified resumable state at a committed boundary |

Changing a style, attaching a viewer or replacing a provider does not create another conversation. An agent handoff records both identities. Never impersonate the previous agent. Record the selected branch, message revision and context sources on each run. Multiple runs may coexist. Serialize conflicting operations through the owning command authority.

## Twelve session types

| Type | Composition and acceptance |
|---|---|
| Direct Chat | One agent, private by default. Change provider without losing the thread. |
| Group Chat | Route by participant, cap rounds and cost. |
| Team Conversation | Human and agent membership. Verify history visibility on joining. |
| Supervisor Session | Coordinate authorized projects without combining tenant data. |
| Task Session | Link task, attempts, evidence and pending approvals. |
| Terminal Session | Attach observers and one authorized PTY controller. |
| Interactive CLI | Negotiate adapter capabilities and relay typed input requests. |
| Debug Session | Bind breakpoints and controls to the target lifetime. |
| Review Session | Pin artifacts, comments and exact reviewed revisions. |
| Research Session | Preserve provenance and distinguish untrusted sources. |
| Playground Session | Isolate disposable changes and enforce cleanup. |
| Automation Session | Persist wake conditions and reconcile across restarts. |

Compose these types from capabilities. Each declares scope, retention, allowed adapters, supported recovery level, input contract and cost ceiling. Creation validates policy and reserves only needed resources. Detach releases presentation resources. Termination stops the authorized attempt and records the outcome. Archival applies retention after active work drains. Deletion propagates withdrawals under hold policy. Session existence never implies a live process.

## Read by task

- [Compose, branch and rebuild model context](session-chat.md)
- [Bound streaming, history and device synchronization](session-streams.md)
- [Run interactive tools and share a terminal safely](session-terminal.md)
- [Reattach, migrate or recover](session-recovery.md)
- [Manage profiles, the Session Center and target CLI](session-operations.md)
- [Trace SES-01–48](session-registry.md) and [test the limits](session-benchmarks.md)
