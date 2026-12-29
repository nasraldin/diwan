# Installing Diwan

[ADR-0044](../adr/0044-distribution.md) · Accepted target · [Interactive examples](visuals/README.md#try-the-distribution-examples)

## What ships today

The [single-owner beta](../15-roadmap-and-tasks.md#current-implementation-snapshot) uses Electron, Node and Go. [Updates are manual](../user-guide/update-and-uninstall.md) with separate data. The [release workflow](../../.github/workflows/release.yml) covers automatic beta releases after main CI and manual stable releases, checksums and SBOMs. Inspect the release for actual artifacts. The baseline includes Developer ID signing and notarization for Apple Silicon, a Windows EXE (treat as unsigned per the guide), separate MSIX packaging, Linux AppImage and DEB for x64 and ARM64 and CLI archives across the three OS families and two architectures. The [server Dockerfile](../../deploy/server/Dockerfile) already uses pinned stages, non-root execution and a health check. Keep Compose coverage. All capabilities below require qualification.

## Choose what runs here

![Installer choices](visuals/dist-install.svg)

A Rust bootstrap detects OS, architecture, access, disk, existing ownership and compatible dependencies. Show origin, license, download, installed and recovery space, startup behavior, permissions and removal impact before consent. A personal install requires no manual setup of Rust, Go, Node, Python, Java, PostgreSQL, Docker Desktop, Neo4j, Redis, Kubernetes or Homebrew. Resolve approved runtimes privately or validate an existing service without taking ownership. Check redistribution rights. Fetch models only after selection.

| Role | Local responsibility |
|---|---|
| Desktop Only | GPUI client of an existing authority |
| Desktop + Local Core | Personal work with durable local execution |
| Desktop + Runner | Connect and volunteer explicitly shared capacity |
| Runner Only | Enroll a headless worker with scoped grants |
| Server Only | Host coordination without local agent execution |
| Server + Runner | Isolate worker privileges and quotas from the server |
| CLI Only | Install the public `diwan` client |
| Administration Client | Manage permitted targets without hosting workloads |

Use [seven presets](setup.md) for topology. Personal Balanced defaults to SQLite and managed Neo4j on demand. Personal Lite uses SQLite and Relational Graph with an explicit Neo4j option. Personal Pro uses managed PostgreSQL. Local AI uses SQLite and local inference only. Team Server uses central PostgreSQL. Distributed uses shared PostgreSQL and fenced leadership. Custom validates each choice. Adaptive performance remains independent, as does Majlis. A connecting client inherits the server’s topology without installing its database.

```mermaid
flowchart TD
  A[Role and preset] --> P[Resolve dependencies]
  B[Device and organization policy] --> P
  P --> C{Compatible and affordable?}
  C -->|No| D[Show constraints and options]
  D --> A
  C -->|Yes| E[Review plan and authorize]
  E --> F[Verify and stage packages]
  F --> G{Functional checks pass?}
  G -->|Yes| H[Record ownership]
  G -->|No| I[Recover prior state]
```

## Eleven package boundaries

| Unit | Lifecycle |
|---|---|
| Diwan Desktop | Replace the shell while an independent Core continues |
| Core | Own local state, coordinate protocol and schema changes |
| Server | Publish central services with fenced coordination |
| Runner | Drain and enroll per device |
| CLI | Reserve `diwan` on PATH |
| Web | Publish immutable React assets and atomically switch the entry point |
| Updater | Stage verified changes under the selected authority |
| Recovery | Start independently of the failing application and validate rescue media |
| SDK | Pin documented integration contracts |
| Component Packs | Activate optional engines, tools and styles independently |
| Offline Bundle | Transport a complete signed dependency closure |

These are logical units. Co-package tightly coupled internals at one build revision. Avoid one daemon per unit. A signed ownership manifest identifies shared files, exclusive paths, data roots, active slots, package manager and safe disable order.

## Distribution targets

Qualify ARM64 and x64 per artifact, including Intel Mac desktop. Publish only passing combinations.

| Surface | Intended formats |
|---|---|
| macOS | Signed and notarized DMG, Homebrew Cask, managed PKG |
| Windows | Signed EXE, MSIX, WinGet, enterprise MSI |
| Linux | AppImage, DEB, RPM, Flatpak with tested sandbox permissions |
| CLI | Native archives and package managers |
| Server | Native service, OCI, Compose and Helm |
| Runner | Native OS service or isolated OCI worker |
| Web | Static hosting with optional CDN |
| Disconnected | Signed offline media with recovery assets |

Candidate commands after namespace and publisher qualification include `brew install --cask diwan`, `winget install Diwan.Diwan`, `sudo apt install diwan` and `brew install diwan`. Avoid elevated remote install scripts. For current downloads use the [user guide](../user-guide/README.md).

Continue to [deployment](distribution-deployment.md), [updates](distribution-updates.md), [migration](distribution-migration.md) and [operations](distribution-operations.md).
