# Transactional updates and release trust

[Project delivery](devops-pipelines.md) · Promote the verified digest. Passing QA does not authorize production.

[ADR-0044](../adr/0044-distribution.md) · Target · [Recovery lab](visuals/README.md#try-the-distribution-examples)

## One writer per installed component

Record authority at install. Direct packages use the Diwan updater. Homebrew, WinGet, stores, apt/dnf, Compose, Helm, GitOps, enterprise management and air-gapped operators retain control of their installations. Diwan reports drift and proposes a change through the owner. Require an explicit handoff before authority changes. Reject a stale plan if the expected version, owner, policy or data generation changed.

Use Stable by default once qualified. Beta and Nightly require opt-in. Offer LTS only with funded maintenance and a published support period. Check eligibility again when switching channels. Notify Only reports, Download Only stages, Automatic Safe Updates is the direct personal default after proof, and Managed delegates to organization policy. Security advisories show deadlines and mitigation. Quarantine revoked versions even during deferral. Never turn urgency into new privileges.

## Thirteen durable steps

![Slots and data](visuals/dist-slots.svg)

1. Discover the authorized channel and record the active digest.
2. Verify signed metadata, expiry, revocation and version monotonicity.
3. Resolve dependencies and tested protocol, schema, platform and policy ranges.
4. Reserve space for staging, recovery, temporary expansion and snapshots.
5. Download missing components or changed bytes with resumable boundaries.
6. Verify the complete reconstructed artifact against the signed target.
7. Stage inert bytes independently in the inactive slot.
8. Drain only affected work and reconcile uncertain effects.
9. Protect [state by impact](distribution-migration.md) and test the recovery path.
10. Recheck trust and ownership, then atomically switch the active pointer under a generation check.
11. Check readiness and a functional read, write and resume in an isolated fixture.
12. Observe a bounded stability window for crashes, resource pressure and job progress.
13. Confirm or repair, then reopen eligible work and record the outcome.

Journal intent and completion per installation, component, transaction and expected generation. Flush durable state before the next irreversible boundary. After power loss compare the actual pointer, digest, data generation and journal. Discard incomplete staging or resume at verified chunks. After activation rerun verification before confirmation. Fence ambiguous state for recovery. Never reissue an external effect based only on a missing completion record.

```mermaid
flowchart TD
  A[Candidate] --> B{Trusted and eligible?}
  B -->|No| C[Reject before activation]
  B -->|Yes| D[Protect and activate]
  D --> E{Stable?}
  E -->|Yes| F[Confirm]
  E -->|No| G[Pause and reconcile effects]
  G --> H{Previous build trusted?}
  H -->|No| I[Isolate and repair forward]
  H -->|Yes| J{Data compatible?}
  J -->|Yes| K[Verify previous slot and switch]
  J -->|No| L{Tested restore and no write gap?}
  L -->|Yes| M[Request controlled restore]
  L -->|No| I
```

Prefer component replacement, binary deltas or content-defined chunks by measured download, CPU, memory and disk cost. Bind patches to the exact base and target. Bound decompression, retries and cache. Fall back to a verified full artifact on missing base or reconstruction failure. An invalid release signature stops both paths.

## Day 17 of a mission

Twelve projects have 48 active agents, six builds and three deployments. Update Posta QA without disturbing unrelated builds. Leave an irreversible deployment alone until its receipt is known.

| Change | Smallest safe boundary |
|---|---|
| Style or widget | Swap validated style or reload the widget, retain Majlis fallback |
| Skill | Pin running attempts, apply on next task |
| Plugin or MCP | Drain affected calls, replace plugin or reconnect only that server |
| Desktop | Restart the UI and resume cursors against the running Core |
| AI engine | Wait for active inference or checkpoint a supported boundary |
| Runner | Drain and transfer verified work as below |
| Supervisor | Transfer fenced leadership before restart |
| Core | Coordinate clients and storage under one generation |
| Database | Schedule the separate migration and recovery gate |

```mermaid
sequenceDiagram
  participant C as Coordinator
  participant R as Runner
  participant S as Durable store
  C->>R: Stop admissions
  R->>S: Save checkpoint and effect receipts
  S-->>C: Confirm durable cursor
  alt Unknown external outcome
    C->>C: Defer and reconcile
  else Safe handoff
    C->>S: Fence old lease
    C->>C: Delegate eligible work or hold
    R->>R: Activate and verify
    R->>C: Reconnect with fresh capabilities
    C->>R: Assign only under a fresh grant and lease
  end
```

Do not retain obsolete pre-release aliases. After public release, publish tested, bounded desktop/server and runner/server protocol ranges, plugin/SDK ranges and external database support with sunset dates. Pin internal Core modules together. Block insecure or untested combinations and show a safe upgrade order.

## Build once and promote by digest

```mermaid
flowchart TD
  A[Reviewed commit] --> B[Quality and reproducible inputs]
  B --> C[Build per target]
  C --> D[Size and performance]
  C --> E[Install upgrade rollback offline]
  D --> F[Sign qualified candidate]
  E --> F
  F --> G[Canary]
  G --> H{Evidence sufficient?}
  H -->|Yes| I[Promote same artifact digest]
  H -->|No| J[Pause and investigate]
```

Apply platform signing and notarization before fixing final artifact bytes. Repeat install checks on those bytes before promotion. Keep build, signature and publication authority separate. Use [TUF](https://theupdateframework.io/docs/security/) metadata with offline root custody, threshold rotation, expiry and revocation. Verify [Sigstore/Cosign](https://docs.sigstore.dev/cosign/verifying/verify/) identity, issuer and digest for OCI. Bind SBOM, source and provenance to every artifact. Require [Apple notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution), [Windows signing](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview), signed Linux repositories and signed hashes for archives. Fail closed on missing trust evidence.

Illustrative signed payload, with symbolic references and no usable signature. Channel metadata may change on promotion. Artifact bytes stay fixed.

```yaml
version: "1.5.0"
channel: stable
source: reviewed-commit-id
target: macos-arm64
components:
  desktop: "1.5.0"
  core: "1.5.0"
protocol: { min: 4, max: 5 }
schema: { min: 18, max: 19 }
artifact: { ref: desktop.dmg, digest: sha256-placeholder }
signature: desktop.sig
sbom: desktop.spdx.json
provenance: desktop.intoto.jsonl
recovery: { previous: "1.4.0", backupRequired: true }
```

![Cumulative release rings](visuals/dist-rings.svg)

For 10,000 eligible installations, expand cumulative cohorts through 10, 100, 500, 2,500, 5,000 and 10,000. Keep assignment stable. Before each expansion review install failures, crash rate, RAM, task progress, permission changes and service objectives against matched controls. Pause on regression or inadequate coverage. Use opt-in telemetry only. Disconnected sites can qualify locally with signed evidence.
