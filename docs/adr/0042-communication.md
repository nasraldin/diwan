# ADR-0042 · Communication, networking, API and real-time events

Accepted target · 29 December 2026 · Community · DIW-1016 · FR-244–263

A project can outlive an application window, a device connection and a supervisor process. Delivery must survive those changes without transferring private credentials, replaying an uncertain write or making each client process the entire project history.

## Decision

Use a modular Rust communication core with versioned Protobuf contracts, Connect RPC and server streams for clients, direct or local IPC paths and outbound secure WebSocket channels for runners. Separate control, events, bulk transfers and telemetry. Route agent messages through a scoped broker. Use Adaptive networking by default, independently of the performance profile. Preserve one authoritative writer per effect scope. Commit state, scoped events and outbox together. Recover clients through authorized snapshots, deltas and durable cursors.

## Trade-offs

Shared contracts reduce duplicated validation. Isolation, receipts, fencing and bounded buffering add work on each path. Direct calls must preserve the same checks. A full agent mesh complicates access control and failure recovery. A mandatory cluster broker raises personal installation cost. Avoid both. Keep REST/JSON at integration boundaries and SSE for identified consumers. Do not introduce a general GraphQL layer. Evaluate gRPC, HTTP/3 over QUIC and NATS JetStream before enabling any as a default. Replace obsolete development paths after parity evidence without maintaining internal aliases.

## Evidence

[Core and clients](../diwan/communication.md) · [Recovery](../diwan/network-recovery.md) · [Events and transfers](../diwan/network-streams.md) · [Operations](../diwan/network-operations.md) · [48 views](../diwan/network-registry.md) · [Qualification](../diwan/network-benchmarks.md) · [DIW-1021 gates](../diwan/delivery.md#communication-evidence-across-gates)

This decision records design and acceptance conditions. The [beta observations](../diwan/network-benchmarks.md#beta-evidence) describe the starting point.
