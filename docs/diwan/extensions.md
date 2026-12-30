# Extension platform and lifecycle

[Workflow automation](workflow-authoring.md) · Compile reviewed workflows into one typed plan.

[Interaction Engine](interaction.md) · Choose an eligible method and preserve denial across fallback.

[Distribution target](../diwan/distribution-updates.md) · Recheck trust and reconcile active work before version changes.

[Reliability target](../diwan/observability.md) · Keep lifecycle, liveness, readiness and trust separate. Assign one restart owner per component.

[ADR-0041](../adr/0041-extensions.md) · Community target · [Tool broker](tooling.md) · [Skills](skills.md) · [Operations](extension-operations.md) · [Qualification](extension-benchmarks.md)

Capabilities can be installed, replaced, observed and removed independently wherever their public contract permits. A required engine needs a compatible replacement or a stopped dependent. Community remains usable offline without Enterprise, a Diwan account or a marketplace.

![Hybrid extension boundary](visuals/ext-runtime.svg)

| Contract | Responsibility |
|---|---|
| Tool | One typed action with declared effects |
| Skill | Reusable method with optional references and assets |
| Rule | Scoped instruction subject to policy |
| Command | Named user entry point with validated parameters |
| Prompt Template | Parameterized model input without authority |
| MCP Server | Protocol endpoint exposing tools, resources or prompts |
| Connector | Integration with a service and its account boundary |
| Adapter | Maps a runtime or provider to a Diwan contract |
| Workflow | Durable sequence with checkpoints and gates |
| Widget | Bounded projection or action surface |
| Workspace Style | Declarative arrangement of approved views |
| Plugin | Versioned package of related contributions |
| Module | Independently managed service or application capability |
| Engine | Replaceable implementation behind a platform interface |

For Posta, a GitLab package could contribute 24 tools, 5 skills, 2 connectors, 4 workflows, 3 widgets and 3 commands. Select pipeline status and one widget. Resolve only their dependencies. Leave issue writes, retry and deploy unavailable. On a failed pipeline the Supervisor requests scoped status, attaches redacted evidence, lets an approved parser diagnose it and shows the summary in Majlis. Repair runs in isolation. Retrying the pipeline requires its own write decision.

## Runtime selection

| Host | Admission and limits |
|---|---|
| Declarative | Validate data, reject embedded code and arbitrary shell interpolation |
| Native Rust in Core | Reviewed, compiled-in trusted components only |
| WebAssembly component | Capability imports only, metered execution, bounded memory and cancellation inside a managed host |
| External CLI, Python or Node | Managed OS sandbox, minimal environment, process-tree termination and scoped mounts |
| Container or VM | Select stronger boundary for untrusted builds, native dependencies or multi-tenant risk. Refuse if unavailable |

Never load third-party native libraries into Core. Wasmtime with WASI Component Model is a candidate subject to [cross-platform evidence](extension-benchmarks.md). Keep the host optional in Lite. Missing runtime means unavailable with an install explanation. No weaker fallback.

## Normalized manifest example

Preserve the upstream standard and digest. Bind this internal sidecar to that digest, the source and the adapter revision. The manifest requests limits and permissions. The host computes actual grants.

```yaml
id: org.example.pipeline-monitor
version: 1.2.0
publisher: org.example
api: "^1.0"
runtime: wasm
activation: on-demand
tools: [pipeline.status, pipeline.summary]
widgets: [pipeline.overview]
permissions:
  project: read
  network: [gitlab.example.org]
  filesystem: []
  credential_ref: gitlab.readonly
limits:
  memory_mib: 64
  concurrency: 2
  timeout_seconds: 30
  idle_seconds: 60
hot_reload: true
persistent_state: false
```

```mermaid
flowchart TD
 G["GitLab connector"] --> M["MCP client"]
 G --> C["Credential broker"]
 P["Report parser"] --> R["Isolated Python"]
 P --> A["Artifact API"]
 W["Pipeline widget"] --> A
 W --> U["UI API"]
```

Resolve a directed acyclic graph before admission. Check API ranges, OS, architecture, license and runtime availability. Lock exact versions, transitive digests and provenance. Reject cycles with their path. Isolate conflicting Python environments or refuse unsatisfiable versions. Share compatible immutable runtimes with reference counts and separate execution state. Preview reverse dependencies before removal. Block breaking removals, reclaim only after the last dependent and active lease release.

## Discovery and trust

![Source review and activation](visuals/ext-install.svg)

Support built-ins, local folders, offline packages, public or private Git, external marketplaces and a potential Diwan store. Hosting, moderation and publishing eligibility for that store require a later decision. No outbound lookup before source opt-in. Organizations can allowlist sources and publishers, publish private signed packs and bring complete locked dependencies and trust evidence into an air gap.

Search by category, capability, publisher and compatibility. Show source revision, publisher identity, signature status, license, dependency tree, platform matrix, permission diff, estimated cost, version, changelog, advisories and rollback readiness. Show stale listings with age. Refuse ambiguous identity, changed bytes and invalid signatures. Apply local trust policy to unsigned packages. Never fetch changing instructions at runtime.

Stage inert bytes. Validate paths, sizes, schemas, hashes and trust before approval. No install hooks. Bind owner decision to publisher, digest, scope, targets and permission ceiling. `extension.install` defaults to Ask. Only explicit prior scoped policy may admit a trusted declarative style, text skill or read-only declarative widget. Ask for new executable code, local MCP or network access. Require separate credential consent and production gates. Re-review every update, including transitive changes. Security revocation quarantines even a pinned copy.

```mermaid
stateDiagram-v2
 [*] --> Staged
 Staged --> Reviewed: validate
 Reviewed --> Dormant: approve and pin
 Dormant --> Active: authorized demand
 Active --> Dormant: idle release
 Active --> Failed: fault
 Failed --> Dormant: bounded recovery
 Failed --> Quarantined: repeated failure
 Active --> Quarantined: revoke
 Dormant --> Quarantined: revoke
 Quarantined --> Reviewed: remediate and validate
 Active --> Draining: disable or replace
 Draining --> Disabled: release
 Dormant --> Disabled: disable
 Disabled --> Removed: uninstall
 Disabled --> Reviewed: recheck
```

## Updates, data and release

![Five tasks drain during cutover](visuals/ext-cutover.svg)

After approval atomically direct new calls to v1.3. Five GitLab tasks keep v1.2 until drained. Bound the drain, checkpoint overdue work and reconcile effects. Revocation fences both admission and affected in-flight actions immediately. Roll back by switching to a trusted compatible digest. For incompatible state, freeze writes, restore a verified snapshot and reconcile later changes before resuming. If unsafe, keep disabled. Never replay external writes as part of restore.

Hot-add validated skills, commands, MCP registrations, styles, approved widgets and compatible WASM components at a safe boundary. Restart only the affected external process when needed. Core changes may require restart. Never modify a running task's pinned instructions.

Use scoped host storage APIs for settings and persistent state, disposable caches, temporary files, redacted logs and artifact references. No direct database access. Review and dry-run migrations against a copy, back up and verify before cutover. Disable retains settings. Uninstall offers keep, export or separately confirmed policy-bound purge. Reinstall checks ownership and schema before restore and requests grants again. Preserve readable historical evidence under retention rules without installed code.

Dormant entries keep minimal indexed metadata, configuration references, grants, versions, dependencies and health. No per-extension process, thread, connection, timer, socket, watcher or model context. Approved event feeds use bounded shared infrastructure with explicit cost and expiry. [Resource Manager](resources.md) owns reservations, quotas, idle eviction, cancellation and cleanup. Report failures separately per capability. Continue independent work, checkpoint required dependencies and let the Supervisor replan through equally authorized alternatives.

## SDK and portability

Publish versioned schemas for registration, discovery, execution, error codes, lifecycle, cancellation, storage, events and UI actions. Generate bindings and conformance fixtures from the same contracts. P0 Rust and TypeScript, P1 Python and WASM Component SDK, P2 Go as needed. Test on macOS, Windows and Linux, including paths, permissions, cancellation and cleanup. Keep public interfaces independent of private Core internals. Reject unsupported API versions with a diagnostic. Do not retain obsolete internal aliases.
