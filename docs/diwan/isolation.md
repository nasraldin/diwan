# Choosing an execution boundary

[Interaction Engine](interaction-surfaces.md) · Keep personal input separate and prove reset before reuse.

[Quality target](quality-platforms.md) · Keep required hardware evidence distinct from emulation.

[Environment target](environments.md) · Resolve the boundary for each operation. A worktree cannot provide OS isolation.

[Project target](project-worktrees.md) · Protect the personal checkout and isolate each writing attempt.

[Resource contract](resources.md) · Verify effective resource controls for the chosen isolation backend.

[ADR-0037](../adr/0037-security.md) · DIW-1016 · FR-155–156 · Target, pending platform qualification

![Select an appropriate boundary and stop if an eligible provider is missing.](visuals/isolation.webp)

[Try the isolation selector](visuals/README.md#try-the-security-examples). The examples assume valid identity, grants, data routing and budget. The selector illustrates minimum controls. A provider must prove each required capability. A larger level number alone cannot prove compatibility or safety.

## Seven security profiles

| Profile | Default placement or intent | Required behavior |
|---|---|---|
| Personal Trusted | Explicit choice for reviewed personal work | Allow narrowly scoped low-risk operations. Keep secrets, personal folders and protected effects outside the workload |
| Personal Protected | Personal Lite, Personal Balanced, Personal Pro and Local AI | Broker inert reads and isolate execution. Local AI adds Local Only routing even on provider failure |
| Team Secure | Team Server and Distributed | Require both authorities, separate identities and workspaces, unattended opt-in and renewable leases |
| Untrusted Code | Unknown PR, dependency or executable content | Disposable independent-kernel boundary for execution, no inherited credentials or unrestricted egress |
| Restricted Data | Sensitive workloads | Require approved identity, jurisdiction, model endpoint, logging and isolation. Deny unapproved transfers |
| Air-Gapped | Verified disconnected environment | No network routes to external systems, local models, approved offline artifacts and controlled import/export. Report gaps instead of claiming isolation from a toggle |
| Custom | Validated explicit constraints | Combine mandatory floors and owner restrictions. Reject impossible or unverifiable configurations |

Security, [installation](setup.md), automation and layout are independent. Custom installation resolves security by topology and risk. Intersect restrictions when profiles overlap. Re-evaluate at enrollment, task admission, content changes, environment changes, migration, resume and each sensitive effect. A user preference cannot opt out of a mandatory control.

## Six execution levels

![Match the boundary to the workload and verify all required controls.](visuals/levels.svg)

| Level | Example | Required boundary and tradeoff |
|---|---|---|
| L0 · Read-only broker | Documentation or plain text | Return authorized inert bytes only. No code, macros, active preview or plugins. Escalate parsing of unsafe formats to isolated processing |
| L1 · Restricted process | Scoped source editing | OS-enforced file, process and network restrictions. No ambient home or user credentials. No untrusted build scripts |
| L2 · Hardened container | Reviewed project tests and builds | Non-privileged workload, narrow mounts, restricted system calls, explicit egress and resource limits. A shared kernel limits containment |
| L3 · MicroVM | External PR or unknown dependency execution | Independent guest kernel, verified image, isolated storage, controlled virtual devices and brokered I/O |
| L4 · Full VM | Desktop GUI or installer testing | Independent OS and test user. Disable implicit host shares, clipboard, device and session forwarding. Verify guest and driver compatibility |
| L5 · Dedicated device | Explicit independent trust domain or hardware | Dedicated approved device, constrained networking, separate accounts and verified reset. Physical placement alone cannot confer trust |

L0 can be preferable to starting any guest. A worktree separates file changes only. Keep the user's main clone outside the execution boundary. Do not count a compatibility layer, a resource quota, a separate browser profile or a privileged container as sufficient isolation. Increase requirements when trust drops. A previously approved build that obtains an unknown dependency must pause before executing it.

## Provider selection

```mermaid
flowchart TD
    Req["Task, data class and grants"] -.-> Profile["Resolve mandatory controls"]
    Profile -.-> Probe["Probe guest, isolation, resources and region"]
    Probe -.-> Match{"Eligible provider?"}
    Match -.->|No| Other["Find authorized runner or park task"]
    Match -.->|Yes| Create["Built-in, optional Marsa or external provider"]
    Create -.-> Verify{"Verify actual environment"}
    Verify -.->|Failed| Revoke["Quarantine and revoke"]
    Verify -.->|Passed| Run["Run with bounded lease"]
    Run -.-> Collect["Collect scoped evidence"]
    Collect -.-> Clean["Scrub and release or quarantine"]
    classDef default stroke-dasharray: 4 3
```

An execution environment provider advertises versioned capabilities. Probe, reserve, create, verify, run, observe, stop, collect, destroy and confirm cleanup through typed operations. Pin the approved image, identity, limits and grant revision. Never expose a privileged engine socket or host administration API to the agent. Enforce read-only base images, per-attempt writable layers, separate tenant caches, hard resource ceilings, bounded child processes, expiring leases and cleanup after crashes. Scrub data and verify reset before any warm reuse. Quarantine failed cleanup. Reconcile active external operations first.

[Marsa](https://github.com/nasraldin/marsa) is an optional adapter candidate for container, image, resource and health management and future VM support when verified. A missing Marsa installation cannot force a weaker boundary. Use eligible built-in or external providers independently. Evaluate shared Rust libraries only with equivalent guarantees, independent packaging and demonstrated maintenance benefit.

| Host | Candidate controls to test alongside [existing preferences](../platform/execution-environments.md) |
|---|---|
| macOS | OS process restrictions, Virtualization.framework, Linux guests and supported Tart, Lima or QEMU configurations |
| Windows | AppContainer where applicable, Job Objects for limits, Hyper-V and QEMU/WHPX candidates |
| Linux | Namespaces, cgroups v2, seccomp, Landlock, KVM and libvirt |
| Linux fleet | Hardened OCI, gVisor, Kata Containers and Firecracker. Classify actual kernel separation and device access, never infer a level from a product name |

Publish evidence per OS release, architecture, host, guest, driver, nested virtualization and provider version. Separate cold provision time, warm startup, baseline RAM, peak resources, idle cost, cleanup and cross-tenant residue. See [Kubernetes guidance on sandboxing](https://kubernetes.io/docs/concepts/security/multi-tenancy/#sandboxing-containers) and the [qualification plan](security-benchmarks.md).
