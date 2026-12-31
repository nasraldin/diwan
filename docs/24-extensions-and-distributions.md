# 24 · Extensions and distributions

[Distribution architecture](diwan/distribution-deployment.md) · Resolve licensed offline dependencies for each target.

[Extension budgets and disposal hooks](diwan/resource-registry.md) · ADR-0038

[Extension trust](diwan/data-trust.md#extensions-and-protected-views) follows the artifact through online distribution, offline import, updates and rollback. Reject silent changes to permissions or provenance.

[Component distribution](diwan/setup.md#six-configuration-features) includes reviewed marketplace packages and verified offline bundles. Distinguish a portable installer from a settings export and a project backup. Apply [lifecycle controls](diwan/lifecycle.md) to activation, independent updates and removal.

Follow the [registry contracts](diwan/registries.md) for optional modules. A [style](diwan/workspaces.md) is declarative. Executable plugins use the separately reviewed extension boundary.

**Status:** accepted architecture requirements, not an implemented extension host or licence system. See [ADR-0016](adr/0016-community-and-enterprise.md) and the [edition boundary](23-editions-and-commercial-boundary.md).

## 1. One platform, two distributions

Community must build, install, upgrade and run on its own. Its build graph must not import private Enterprise packages, contact a commercial licence endpoint or need a placeholder Enterprise module. Community remains useful when no extension is installed.

Enterprise uses the same Community core and application shell. Optional commercial modules add their own services and views through public, versioned extension APIs. Do not maintain a second implementation of agent execution, work management or QA in the commercial repository.

## 2. Repository ownership

The Community repository owns the [Rust core](../crates/domain), [service schema](../proto), generated clients, shared presentation packages and the running beta node and desktop. Follow [ADR-0062](adr/0062-clean-cutover.md) when replacing a consumer. Retire superseded packages and their build jobs with the last caller. Introduce a package only when an implementation needs it.

The expanded platform needs boundaries for supervision, environments, QA, code intelligence, database tooling, work management, sync, migration and file handling. These are logical responsibilities in the [platform requirements](02-product-requirements.md#217-community-platform-expansion), not instructions to create or rename packages now. Choose concrete package names through implementation ADRs when the contracts are ready.

Enterprise code belongs in a separate commercial repository. Do not add an `enterprise/` implementation directory here. Public contracts and the extension SDK may live here under Apache-2.0, provided Community neither imports nor requires private code.

## 3. Extension contracts

Before the first commercial module, define:

- A public manifest with module identity, version, compatible API versions and declared capabilities.
- Versioned interfaces for services, events, policy contributions and UI registration.
- Authentication and authorisation for each module operation; a module cannot bypass project access checks or raise an agent's permissions.
- Backend entitlement checks for commercial operations. Hiding a button is presentation, not enforcement.
- Upgrade and migration rules, including how Community reads and exports shared data when a module is absent.
- Contract checks that build and exercise Community without any Enterprise source, credentials or network access to Diwan services.

[ADR-0041](adr/0041-extensions.md) selects [hybrid execution](diwan/extensions.md). Only reviewed built-ins run natively in Core. Third-party code requires bounded component or isolated process hosts. Wasmtime remains a candidate. DIW-806 qualifies formats and signing profiles.

## 4. Licence lifecycle

Community has no licence check. Enterprise supports activation and renewal through an offline exchange suitable for a disconnected installation. A running air-gapped deployment must not require periodic calls to a vendor service.

An expired or missing Enterprise licence may stop new Enterprise-governed operations according to the published commercial terms. It must not delete data, alter repository contents, revoke basic Community project access or stop Community execution merely because a paid module is unavailable. Existing projects, tasks, graphs, artifacts and audit records remain accessible and exportable in documented open formats.

A safe downgrade needs an explicit policy for running Enterprise workflows, retained evidence and module-owned data. Define and verify that policy before shipping licensing. The grace period, signing format, recovery procedure and commercial terms are not set by this document.

## 5. Local and air-gapped deployment

Both distributions support a single machine, an organisation's own servers and disconnected networks. Installation must support prepared offline bundles of the required packages, runtimes and model artifacts. No mandatory activation, update, telemetry or model-discovery call may leave an air-gapped installation.

Cloud agents and external connectors need their own network access. Show them as unavailable when disconnected; do not imply that a cached sign-in gives offline inference. Local inference requires a compatible model and runtime already available on the installation. Core setup and non-AI controls must still work without a model.

Tailscale remains one supported private-network option. It is not the only permitted transport in the target product, and it cannot be required for offline operation. The current transport rules remain in force until a separate network/security implementation is reviewed; see [security](14-security-and-privacy.md#community-and-enterprise-security-direction).

## 6. Portability and failure rules

| Situation | Required behaviour |
|---|---|
| Enterprise module absent | Community builds and core workflows remain available |
| Incompatible module version | Refuse that module with a clear reason; do not weaken authorisation |
| Licence expires | Preserve data, basic project access, export and independent Community capabilities |
| Vendor services unavailable | Self-hosted operation continues; offline licensing remains usable |
| Optional connector unavailable | Preserve queued work and show its state; do not block unrelated local work |
| Customer leaves Enterprise | Export shared data and module records through documented formats; no forced cloud migration |

## 7. Release readiness

Evidence must cover an independent Community build, denied unauthorised module operations, a disconnected installation, licence expiry, module removal and an export/downgrade round trip. Commercial support may certify a supported configuration, but safe operation cannot depend on buying support.
