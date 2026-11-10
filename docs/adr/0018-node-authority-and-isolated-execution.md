# ADR-0018 · Autonomous nodes and isolated execution

**Status:** Accepted target decision — owner approved the implementation plan on 10 November 2026. Runtime implementation remains planned.

## Context

Broadens the single-owner target recorded in ADR-0014 while preserving its auth implementation and ADR-0015 runner trust. Distributed collaboration does not imply multi-master replication or unrestricted remote host access.

## Decision

Each installation can operate alone and coordinate/join projects. One authority accepts shared changes per project. Dispatch and side effects require both project and local-node permission. Agent development/build/test execution is isolated by default, using capability-selected providers.

## Consequences

Use leases/fencing/version checks, durable reconciliation and separate workspaces. No implicit authority election on disconnect. Preserve outputs before disposable cleanup. Preferred providers are supported Tart on Apple Silicon, QEMU/WHPX on Windows and KVM/libvirt on Linux; device/SDK exceptions are labelled and policy checked. Detailed trust/protocol schemas and provider compatibility require task evidence.

## Alternatives considered

Keep the earlier narrow control-room scope, place core engineering features behind Enterprise, or treat model output/tool success as authoritative completion. These conflict with the approved Community scope and evidence requirements. See [platform requirements](../02-product-requirements.md) and the [implementation plan](../superpowers/plans/2026-11-10-platform-expansion/README.md).
