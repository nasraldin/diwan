# Distribution operations

[ADR-0044](../adr/0044-distribution.md) · Target · [Catalogue](distribution-registry.md) · [Qualification](distribution-benchmarks.md)

## Ten operator features

| ID | Feature | Acceptance exercise |
|---|---|---|
| DIST-X1 | Smart Installation Advisor | Explain role, preset, disk and authority conflicts offline before any download. |
| DIST-X2 | Component Manager | Preview dependencies, disable impact and shared ownership before removal. |
| DIST-X3 | Smart Delta Updates | Reject a wrong base, compare transfer cost and verify the complete replacement. |
| DIST-X4 | Version Time Machine | Show history, schema range and why a revoked version cannot return. |
| DIST-X5 | Fleet Deployment Center | Pause a cohort, distinguish stale runners and resume without duplicate dispatch. |
| DIST-X6 | Release Trust Center | Show publisher, signature, provenance, SBOM, expiry and revocation per digest. |
| DIST-X7 | Installation Footprint Inspector | Separate package, engine, cache, user data and peak staging space. |
| DIST-X8 | Migration Assistant | Compare source and target, fence writers and verify private data stays private. |
| DIST-X9 | Offline Pack Builder | Resolve the closure, report license exclusions and reject an incomplete offline rehearsal. |
| DIST-X10 | Installation Health Doctor | Diagnose a damaged slot without the UI and propose the smallest trusted repair. |

The [local mirror](distribution-deployment.md) is shared infrastructure. Each surface reads the same plan and shows scope, cost, authority, blockers, recovery and redacted receipts. Keep planning side-effect free.

## Proposed CLI grammar

These are design examples. Check the [current CLI](../user-guide/README.md#command-line) for available commands. Each alternative below is a separate operation.

```text
diwan install
diwan install --preset personal-balanced
diwan install --preset team-server
diwan install --runner-only
diwan install --offline diwan-team.bundle
diwan components list
diwan components inspect <component>
diwan components install <component>
diwan components remove <component>
diwan components repair <component>
diwan version
diwan update check
diwan update plan
diwan update download
diwan update apply
diwan update status
diwan update rollback
diwan update history
diwan deploy init --preset team-server
diwan deploy plan
diwan deploy apply
diwan deploy status
diwan deploy rollback
diwan fleet status
diwan fleet update plan
diwan fleet update apply
diwan fleet update pause
diwan fleet update resume
diwan bundle create --preset team-server --platform linux-amd64 --output diwan-team.bundle
diwan bundle verify diwan-team.bundle
diwan bundle inspect diwan-team.bundle
diwan bundle import diwan-team.bundle
diwan migrate plan
diwan migrate export
diwan migrate import
diwan migrate verify
diwan repair
diwan uninstall
```

Where applicable, `--dry-run` emits the plan without mutation, `--json` returns stable redacted fields, `--config` selects validated configuration and `--target` pins the installation. `--offline` forbids network access and installation can take the bundle path. `--non-interactive` fails on missing approval. It never grants consent. Bind apply to the reviewed plan digest, expiry, principal and target generation. Return a transaction ID for status and retry. Stop on drift.
