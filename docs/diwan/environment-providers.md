# Provider contracts and placement

[Interaction Engine](interaction-surfaces.md) · Keep personal input separate and prove reset before reuse.

[Infrastructure operations](infrastructure-platforms.md) · Respect field ownership and reconnect boundaries.

[Project delivery](devops-infrastructure.md) · Respect GitOps and reconcile drift before writes.

[Execution environments](environments.md) · FR-405–408 · Qualification targets

## Support matrix

Match provider version, host release and ISA, guest release and ISA, acceleration, nested virtualization, network controls, driver, resource enforcement and operation. Record native or emulated mode. Missing, expired or contradictory evidence means unavailable for that requirement.

| Target | Candidates | Constraint |
|---|---|---|
| Apple Silicon | Tart for qualified macOS/Linux guests, Lima, QEMU, UTM, optional Marsa containers | No Windows via Tart. Verify guest terms and architecture |
| Intel Mac | Evaluate Lima or QEMU, otherwise authorized remote | Requalify each combination |
| Windows | QEMU with WHPX, Hyper-V | WSL2 is a separate Linux toolchain path. Verify nesting explicitly |
| Linux | KVM, QEMU, libvirt, Incus, Lima, rootless Docker or Podman | Test mounts and actual quota delegation |
| Additional isolation | Evaluate Firecracker, Kata and gVisor separately | Demonstrate independent kernel where required. A sandbox label cannot prove L3 |
| Distributed | Enrolled Diwan runner, Kubernetes jobs, restricted SSH adapter | Pin peer identity, broker commands, verify tenant separation and cancellation |
| Mobile and GPU | Authorized Mac with simulator for iOS, Android emulator or physical devices, GPU runner | Verify SDK, device lease, driver, VRAM and reset |

## Adapter contract

Expose probe, reserve, create, verify, run, observe, stop, collect, destroy and confirm cleanup. Optional suspend, snapshot, restore and attach require explicit capability flags. Every mutation carries scope, attempt, operation ID, lease epoch, plan digest, deadline and expected revision. Return provider resource ID, status, effective controls, evidence timestamp, operation receipt and typed reason. Persist unknown outcomes for lookup. Distinguish denied, unsupported, transient, exhausted and unknown. Reconcile before retrying mutations.

Probe four layers independently. A VM monitor answering proves transport only. Challenge the guest command/file channel, run a harmless toolchain check against the lock, then verify a required automation driver against the intended application. Report readiness per operation. Invalidate on upgrades, drift, resume or changed grants.

## Optional Marsa Bridge

![Independent control and runtime ownership](visuals/env-marsa.svg)

[Marsa](https://github.com/nasraldin/marsa) and Diwan install, build, package, update and run independently. Neither Marsa nor Docker Desktop is required. The integration baseline considered here is the Apple Silicon beta with `marsad` managing a shared Linux VM and Docker Engine, containerd, runc and BuildKit. Treat Windows, Linux and arbitrary VM management through Marsa as unqualified. Reprobe each installed release.

1. **Docker context.** With explicit opt-in and a verified endpoint, the trusted broker issues allowlisted argument arrays such as `docker --context marsa inspect <owned-id>`. Follow [context setup](https://github.com/nasraldin/marsa/blob/HEAD/docs/09-cli-and-docker-compat.md) on request. Leave the global context and optional `/var/run/docker.sock` link untouched. Never give workloads the privileged socket, context credentials or a raw command channel.
2. **Proposed typed control API.** Negotiate protocol and features. Diwan owns dispatch, budgets, grants, policy, task labels and leases. Marsa owns the VM, engine, images, networks and local veto. Bind opaque project, task and attempt labels to durable ownership receipts. Labels alone confer no authority. Reuse verified images by digest and trust. Offer scoped statistics, consented redacted diagnostics and an open-in-Marsa link for the owned container. Keep [stdio MCP](https://github.com/nasraldin/marsa/blob/HEAD/docs/10-mcp-server.md) a separately permissioned tool.
3. **Future VM operations.** Enable only after independent proof of guest isolation, readiness, resource enforcement, export and safe deletion. A shared Linux VM does not give each container an independent kernel.

On a planned shutdown notice, drain admissions, request checkpoint, migrate eligible work and acknowledge the outcome. Emergency local stop wins. Distinguish viewer closure from engine loss. Never restart a shared runtime, stop another workload or prune global resources. On incompatibility disable the adapter, reconcile existing leases and replan eligible work independently. Share Rust libraries only for demonstrated common needs such as OCI models, capability probes, metrics, image metadata, descriptors or guest communication.

## Placement

![Device eligibility before scoring](visuals/env-placement.svg)

Advertise only consented capabilities and availability windows. Filter in order. (1) Validate project grant. (2) Check owner consent and schedule. (3) Match OS and architecture. (4) Verify runtime, toolchain, simulator, GPU, virtualization and isolation. (5) Check trust, network and data residency. (6) Check remaining budget. (7) Subtract existing CPU, RAM, disk and device reservations. (8) Estimate setup and transfer cost. (9) Rank by predicted duration and total cost with stable tie breaks. (10) Atomically reserve capacity and spend against current revisions. (11) Reverify on device before any effect. Release partial holds on rejection and replan.

Illustrative scores assume all other controls pass. MacBook M1 Max ARM64 scores 70 for Rust/web and 100 for iOS. MINISFORUM Linux x64 scores 95 for Rust/web and qualified untrusted microVM work. Windows PC x64 scores 63 for Rust/web and 100 for Windows. Remote Linux scores 80 for Rust/web and untrusted work, 100 for GPU. If the Mac goes offline, iOS waits. Disabling remote placement can remove the only GPU candidate. Never redirect data implicitly.
