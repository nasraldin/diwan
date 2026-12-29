# ADR-0050 · Execution environments and optional Marsa integration

Accepted target · 2026-12-30 · DIW-1016 · FR-404–423 · Community

## Context

Twelve agents can share a toolchain while needing different kernels, identities and lifetimes. Assigning a VM to every agent wastes capacity. Reusing a writable guest across trust domains risks carrying private state into another attempt. An unavailable desktop integration must leave independent installation and execution possible.

## Decision

Bind [execution](../diwan/environments.md) to an authorized operation and an attempt. Verify mandatory controls before cost ranking and again at dispatch. Default to Adaptive with zero idle guests without demand. Keep a durable controller and a device veto. Use [Marsa Bridge](../diwan/environment-providers.md#optional-marsa-bridge) only with explicit consent. Retain standalone providers, versioned contracts and independent release cycles.

Resolve [reviewed declarations](../diwan/environment-provisioning.md) into immutable inputs. Enforce [resource and network limits](../diwan/environment-resources.md). Fence writers, preserve acknowledged work outside disposable guests and [reconcile before retry or deletion](../diwan/environment-continuity.md).

## Consequences

Provisioning can wait for a qualified device. Rebuilding from a verified checkpoint can cost more time than copying a guest but permits a different host architecture. Private mutable caches consume space. Uncertain ownership costs quarantine capacity. Show each tradeoff to operators.

[Six profiles and twelve features](../diwan/environment-operations.md) use [48 logical views](../diwan/environment-registry.md). Extend FR-65 and DIW-707–713. DIW-1029 collects cross-provider [qualification](../diwan/environment-benchmarks.md) across [delivery gates](../diwan/delivery.md#environment-evidence-across-gates). This decision changes no installed runtime or Marsa API.
