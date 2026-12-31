# Communication core and unified API

[Project target](project-git.md) · Reconcile durable receipts and field authority across repositories and providers.

[Session target](session-streams.md) · Commit contiguous authorized deltas and bound presentation independently of execution.

[Workspace target](ui-runtime.md) · Preserve scoped state and cursors through live activation and release obsolete resources.

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Distribution target](../diwan/distribution-updates.md) · Recheck trust and reconcile active work before version changes.

[ADR-0042](../adr/0042-communication.md) · Target · [Events](network-streams.md) · [Recovery](network-recovery.md) · [Operations and CLI](network-operations.md) · [Qualification](network-benchmarks.md)

![Owner, central server and four runners](visuals/net-fleet.svg)

In the example, Nasr manages three projects from desktop, web or mobile. Ahmed shares four agents on macOS, Sara three on Windows, Omar six on Linux and a cloud pool twelve in isolation. These 25 agents use four runner control channels. Connections belong to runners. Membership, grants and work remain scoped to each agent and project.

## Boundaries

```mermaid
flowchart TD
 U["Desktop, web, mobile"] --> C["Shared client core"]
 T["CLI and SDK"] --> C
 C --> L["Direct calls or local IPC"]
 C --> R["Connect RPC and streams"]
 I["REST integrations and MCP"] --> P["Rust policy and routing"]
 L --> P
 R --> P
 P --> D["Commands and durable receipts"]
 P --> E["Scoped events"]
 P --> F["Transfers"]
 W["Outbound runner channel"] --> P
 D --> A["Authority and outbox"]
 E --> A
 F --> S["Artifact storage"]
```

The shared client core owns bounded cache, subscription lifecycle, sync, cancellation and retry behavior. Generate bindings and conformance fixtures from Protobuf. Share behavior through libraries or generated contracts suitable to each host. No requirement to start a second backend inside a browser. Each adapter maps to one domain operation. Authenticate, validate schema and size, authorize, apply per-principal and per-workspace limits, reserve resources, route and audit before returning a typed result. Recheck permission and revision at commit. Never expose a database to a client.

| Path | Choice and constraint |
|---|---|
| Personal Lite | Direct typed calls when the UI and Rust Core share a process. Embedded work ends with that process unless handed to a service first |
| Personal Balanced | Local service for unattended work. Unix domain sockets on macOS and Linux, named pipes on Windows. Verify local peer and restrict endpoint access. Closing the UI releases views while the service retains authorized work |
| Remote team and Enterprise | Authenticated TLS, Connect RPC for commands and queries, Connect server streaming for live views. CLI resolves the selected local or remote authority and shows it before sensitive operations |
| Integrations | REST/JSON adapters for external contracts. SSE only where required. [MCP](tooling.md) exposes an authorized subset under the same policy |
| Worker alternatives | Qualify gRPC for service traffic and HTTP/3 over QUIC for variable links. Compare with the same domain payloads, authorization and durability. No automatic switch on protocol errors |

A request carries contract revision, operation ID, expected revision, scope, correlation ID and deadline. Derive identity and effective grants from verified context. Reject incompatible capabilities before mutation. Return a receipt or a typed conflict, permission requirement, stale generation, exhausted budget, rate limit with retry guidance, unsupported feature or uncertain effect. Respect cancellation without assuming rollback. Bind pagination to the same access scope as the query. Limit nested calls, decompressed bytes, batch size and outstanding work.

## Outbound-only runner enrollment

![Runner path through a network boundary](visuals/net-channel.svg)

1. An owner approves a device and its sharing ceiling. Exchange a short-lived, single-use enrollment proof for an independent device identity. Store private material locally. Pin the selected authority and support rotation, expiry and revocation.
2. The runner initiates an authenticated outbound connection, normally HTTPS/WSS on 443. No inbound runner port, router forwarding or per-device public address. A reachable approved endpoint is required. Support internal-only deployments and corporate proxies. Respect network policy and certificate validation. A VPN remains an operator choice.
3. Negotiate version, limits, heartbeat, resume generation and capabilities. If WebSocket is unavailable and policy permits, pair bounded HTTPS command submissions with streaming or bounded long polling. Preserve authentication, ordering and cancellation. Reject weaker security.
4. Multiplex logical streams for up to the runner's admitted capacity. Twenty agents normally share one control connection with separate stream IDs, grants, flow control, acknowledgements and quotas. Separate heavy transfers or congested traffic when needed. One agent cannot acknowledge another's work.
5. Renew identity and leases independently. On revocation stop assignments, close affected sessions, invalidate resume tokens and reconcile outstanding actions. Reconnect with jitter, authenticate again and refresh policy before replay.

## Client feature parity target

| Capability | Desktop | Web | Mobile | CLI | SDK |
|---|---|---|---|---|---|
| Projects, agents and Supervisor | Yes | Yes | Yes | Yes | Yes |
| Team, approvals and budget | Yes | Yes | Yes | Yes | Yes |
| Extension and memory management | Yes | Yes | Yes | Yes | Yes |
| Monitor devices and manage remote runners | Yes | Yes | Yes | Yes | Yes |
| Manage backup and restore | Yes | Yes | Yes | Yes | Yes |
| Execute locally | Runner | Via runner | OS limits | Runner | Host limits |

Test one allowed and one denied fixture per operation on each supported client. Compare receipt, audit ID, error and resulting revision. Disclose missing capabilities explicitly. UI style, SDK access or direct invocation cannot change rights. Mobile background limits must not suspend server work.

## Availability and event backbone

![Failover with fenced leadership](visuals/net-ha.svg)

| Deployment | Default operating model |
|---|---|
| Personal Lite | Rust channels and SQLite outbox |
| Personal Balanced | Same with Neo4j on demand |
| Personal Pro | PostgreSQL authority by default under the [preset](setup.md) |
| Team Server | Rust channels, PostgreSQL outbox, Neo4j and optional notification wakeups |
| Distributed | Fenced authority, PostgreSQL, Neo4j, object storage and replaceable event broker |

Rust channels carry transient in-process signals. The durable event log and outbox are authoritative. PostgreSQL notifications wake readers. On missed wakeup, resume from committed position. A broker outage leaves durable work queued within storage limits. Throttle admission before capacity exhaustion. Deduplicate outbox redelivery. Test NATS JetStream first for distributed fan-out. Consider Redis only for optional shared cache, Kafka for large institutional pipelines and RabbitMQ for existing integrations. No extra broker required on personal installations.

Single Node restarts locally and recovers durable state. Highly Available deployments use redundant ingress, multiple service nodes and database failover. Distributed deployments add scoped pools and placement. Require an authoritative leadership epoch for each effect scope. On partition, a node unable to prove leadership stops writes. Do not infer leadership from load balancer health. Runners persist unsent events and continue only safe work within unexpired local grants. After election, fence old leaders, refresh grants, reconcile effects and resume from durable cursors. Spread reconnects with randomized backoff, server retry hints and bounded admission. Test lost acknowledgements during leader change.
