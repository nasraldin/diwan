# Managed execution environments

[ADR-0050](../adr/0050-environments.md) extends FR-65 with [FR-404–423](../diwan/environments.md). Use [provider qualification and optional Marsa](../diwan/environment-providers.md), [six profiles](../diwan/environment-operations.md) and [lifecycle rules](../diwan/environment-continuity.md). Adaptive keeps zero idle slots without demand.

**[Security target](../diwan/isolation.md).** Classify by verified controls L0–L5. A container qualifies only for compatible requirements. Refuse downgrade.

**[Supervision target](../diwan/continuity.md).** Provision recovery environments only after checking privacy, credentials, cleanup capacity and cost.

**[Current contract](../diwan/README.md).** Reauthorize destination environments before restoring any project state. Separate placement from agent identity. Prior implementation choices below apply only where compatible.

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#execution-environments). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

Diwan runs AI-driven coding, dependency installation, builds, tests and application processes in managed isolated environments by default. The host runs the control plane, stores persistent data/credentials and schedules resources. A git worktree is useful file separation, not an operating-system sandbox.

## Provider selection

| Host or workload | Preferred path | Alternatives and constraints |
|---|---|---|
| Apple Silicon macOS | Tart for supported macOS/Linux guests | Lima, QEMU and UTM adapters where verified; do not route Windows guests to Tart |
| Windows | QEMU with WHPX | Hyper-V as an alternative; WSL2 is a separate Linux toolchain path, not the default nested hypervisor |
| Linux | QEMU with KVM/libvirt | Rootless containers, Lima or Incus according to required isolation/capabilities |
| Intel macOS | Evaluated Lima/QEMU paths | No automatic parity with Apple Silicon guests |
| Mobile | Official emulator/device providers | See [devices and toolchains](devices-and-toolchains.md) |

A preferred provider does not override a task's required guest, architecture, UI driver, isolation or resource policy. If the local host cannot satisfy the request, use an authorised remote node or report the capability unavailable. Never silently fall back to a weaker isolation class. Exact release, host/guest and hardware combinations need evidence before being advertised as supported.

## Lifecycle and ownership

Discover → plan → provision → validate → execute → observe → verify → persist → clean up. Providers declare which lifecycle operations they support. Track environment, workspace, run/attempt and ownership IDs, tool/image versions, grant, deadlines and recovery state. Separate the VM provider, guest command/file channel, build tool and application automation driver. Starting a VM or receiving a QMP response is not proof of application readiness.

Use one isolated checkout per attempt. Grant explicit network/mount/secret access; never mount the whole home directory. Persist important code changes, checkpoints and evidence outside a disposable guest and verify export before destruction. Journal lifecycle transitions so a restart can reconcile owned processes and orphaned resources. Cleanup must never delete a user's existing VM or the only copy of uncommitted work.

Installation plans disclose disk/download/resource/privilege needs and applicable terms. Reuse user-owned installations without silent updates; manage Diwan-owned resources separately. Offline setup imports verified tools/images from a cache or toolpack. Pin versions/checksums/provenance and validate guest command, transfer and evidence paths before registering readiness.

## Background operation and viewing

Bound CPU, memory, disk, GPU and concurrency. Reserve host headroom and respond to supported battery/thermal/pressure signals. Background does not mean zero resource cost. Viewing attaches to the existing environment; closing a viewer must not stop execution. Observation is read-only. Takeover coordinates or pauses automation and uses an exclusive input lease; revalidate state before resuming. Keep display/control endpoints scoped and authenticated.

## Acceptance evidence

An isolated build/test exports verified changes, survives a crash between export and deletion, refuses forbidden host access, cleans only owned resources and reports unsupported guest requests honestly. Prove that stale input leases cannot drive a guest, observation cannot send input, and resource pressure does not discard unpreserved work. Tasks: DIW-707–713.
