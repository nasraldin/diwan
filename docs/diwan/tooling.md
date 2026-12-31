# Universal Tool Broker and MCP

[Workflow automation](workflow-authoring.md) · Compile reviewed workflows into one typed plan.

[Interaction Engine](interaction.md) · Choose an eligible method and preserve denial across fallback.

[Communication target](../diwan/network-recovery.md) · Reconcile effects before retry, check authority on delegation and reject late generations.

[ADR-0041](../adr/0041-extensions.md) · Target · [Benchmark](extension-benchmarks.md) · [Permission inspector](extension-operations.md)

## The existing boundary

The Go beta [stdio loop](../../node/internal/mcp/stdio.go) handles initialize, tools/list and tools/call for 2025-03-26 and 2024-11-05. [Tool generation](../../node/internal/mcp/tools.go) derives unary definitions from command schemas, preserving CLI/API names and omitting streams. [Server](../../node/internal/mcp/server.go) lists sorted visible tools in one response using MayUse and applicable Gate checks. Calls check MayUse and forward to authoritative API policy. This does not establish outbound client, HTTP or newer protocol support.

![Two directions through one boundary](visuals/ext-mcp.svg)

## Two independent roles

```mermaid
flowchart TD
 E["External client"] --> S["Diwan MCP server"]
 S --> B["Tool broker"]
 A["Supervisor or agent"] --> B
 B --> P{"Policy and budget"}
 P -->|Local| N["Typed Diwan operation"]
 P -->|Remote| C["Diwan MCP client"]
 C --> R["Approved MCP server"]
 P -->|Blocked| W["Ask or deny"]
```

Inbound exposes authorized Diwan operations. Outbound connects to approved services. Both support local stdio and Streamable HTTP as targets. Pin role, server identity, transport, spec revision and tested capabilities per connection. DIW-806 qualifies real peer combinations. Drop obsolete internal paths and refuse unsupported peers without silent downgrade.

| Surface | Required behavior |
|---|---|
| Discovery | Read capabilities, page tools, resources, templates and prompts with bounded cursors, stable ordering and loop detection. Handle subscriptions and list changes when supported |
| Trust | Bind reviewed server and tool ID to schema and description digests, requested permissions, network destinations and assessed risk. Invalidate caches and stop changed definitions for review. Treat server annotations, instructions, resources and returned prompts as untrusted data |
| Local | Pin executable and arguments, sandbox the process tree, bound frames, separate diagnostics from stdout and obtain scoped credentials through the broker |
| HTTP | Validate endpoint, redirects, origin, OAuth issuer, audience, scope and per-client consent. Never forward caller tokens to downstream APIs. Check destination and headers for each request |
| Interaction | Sampling defaults off. Route elicitation through trusted host UI with redaction. Never let a remote prompt approve an action. Use long tasks only with negotiated extension support, bounded polling and a durable local operation ID |

For the [2026-07-28 revision](https://modelcontextprotocol.io/specification/2026-07-28/changelog) test stateless per-request version and client capabilities in `_meta`, server/discover, required HTTP headers and result types. No initialize dependency or Mcp-Session-Id. Handle input_required with correlated input responses and fresh checks. Honor ttlMs and cacheScope only inside applicable access boundaries. Invalidate on permission and list changes. For [transports](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports), test stdio notifications/cancelled and HTTP response stream closure as cancellation. No SSE replay. A new request uses a new protocol ID. Retain the logical effect ID. Verify [authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) and [tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) against versioned fixtures.

## Discover progressively

![Authorized metadata to three actions](visuals/ext-discovery.svg)

Index compact metadata. Partition by tenant, project, principal and policy generation. In an illustrative inventory of 3,000 definitions, 680 survive access filtering, 42 fit the task, 12 schemas fit context and 3 tools are called. Rank by required capability, reliability, cost and latency within policy. Return a scoped search refinement when uncertain. Never expose excluded counts or names to an unauthorized caller. Recheck the selected version at use.

## Invocation contract

```mermaid
flowchart TD
 V["Validate identity, schema and arguments"] --> D{"Effective decision"}
 D -->|Deny| X["Record reason and replan"]
 D -->|Ask| H["Scoped human decision"]
 H -->|Granted| V
 H -->|Rejected| X
 D -->|Allow| B["Reserve cost and resources"]
 B --> I["Persist intent and dispatch"]
 I -->|Confirmed| O["Classify and audit result"]
 I -->|Unknown| R{"Reconcile effect"}
 R -->|Applied| O
 R -->|Absent and retry allowed| V
 R -->|Unresolved| W["Hold affected branch"]
```

Intersect organization, workspace, team, project, user, Supervisor delegation, agent, task, extension, device, isolation and data policy. A denial wins. Revalidate after approval, version change, handoff and immediately before dispatch. Require typed parameters, canonical targets, allowed roots and network bounds. Apply the same checks to CLI, SDK and generated code. Refuse uncontrolled execution if mediation or enforceable isolation is unavailable.

| Effect example | Decision within [security policy](security.md) |
|---|---|
| Read status or analyze local evidence | Auto only within existing scope |
| Modify project files | Explicit bounded write grant |
| External write such as retry | Ask unless covered by a valid scoped prior grant |
| Sensitive data | Strict destination, data class and credential controls |
| Destructive operation | Explicit action-specific confirmation |
| Critical production change | Mandatory environment and release gates |

These are examples mapped to existing controls. Classify actual effects, including nested tools. Bound concurrency, output, duration and retries. Record invocation ID, logical idempotency key, actor, policy revision, reviewed digest, target, deadline and reservation before sending. Propagate cancellation and fence stale writers. Timeout or disconnect cannot undo a committed effect. Query the target by correlation key before retry. If proof is unavailable, escalate that action and continue independent work.

Validate structured output, label provenance and sensitivity, redact secrets, truncate or reference large artifacts and treat text as data. Audit timing, cost, decision and outcome once. Release reservations on settlement and retain uncertain exposure for reconciliation. An alternate agent or isolated runner must independently qualify.
