# Hosting Diwan and distributing packages

[Project delivery](devops.md) · Separate project stages from build sandboxes and installation of Diwan.

[Recovery target](../diwan/recovery-profiles.md) · Keep protection objectives independent of installation and performance settings.

[ADR-0044](../adr/0044-distribution.md) · Target · For projects managed by Diwan see [project releases](../platform/deployment-and-releases.md).

## Placement and scaling

A personal Core can continue approved jobs after the UI closes. Show background status and an explicit stop action. On a VPS, NAS or VM check CPU architecture, durable volume semantics, isolation and backups before accepting a single-server plan. Qualify native services, Docker or Podman separately. Preview Compose with `diwan deploy init --preset team-server` and `diwan deploy plan`. Review volumes, secrets, images, ports, recovery and ownership before `diwan deploy apply` or operator-managed `docker compose up -d`. Choose one authority.

```mermaid
flowchart TD
  A[Desktop web and CLI] --> B[Authenticated ingress]
  B --> C[Stateless replicas]
  C --> D[Shared PostgreSQL]
  C --> E[Neo4j projection]
  C --> F[Object storage]
  D --> G[Fenced scheduler leader]
  G --> H[Isolated runner pools]
  H -->|Receipts| C
```

Distributed deployments spread replicas across zones. Integrate external PostgreSQL, Neo4j, S3-compatible storage, identity provider, observability and private registry. Scale request handling horizontally. Lease leadership with monotonic fencing validated on writes. Never allow two active schedulers to dispatch during rolling, canary or blue/green transitions. Test loss of a zone and stale leadership.

## Packaging and orchestration

Use the same `diwan` binary for server and runner roles. Qualify each role with its own privileges. Package web assets, migrations, backup tools and sandbox images separately only where deployment or isolation requires it. Compare Distroless, Debian slim, Alpine and Scratch for qualified static builds. Test TLS roots, DNS, locale, native libraries and diagnostics. Reserve full Debian for build or explicit debug use. Use minimal non-root runtime stages, pinned digests, read-only roots and explicit writable mounts.

Proposed official Helm values, illustrative only. Resolve the digest and secret references in the target environment.

```yaml
profile: distributed
server:
  replicas: 3
  autoscaling: { enabled: true, minReplicas: 3, maxReplicas: 10 }
  image: { repository: registry.example/diwan-server, digest: "sha256:placeholder" }
runner: { replicas: 5 }
postgresql: { external: true, existingSecret: diwan-pg }
neo4j: { external: true, existingSecret: diwan-graph }
storage: { type: s3, existingSecret: diwan-objects }
observability: { exporter: otlp }
updates: { authority: gitops, strategy: canary }
```

Let Argo CD or Flux reconcile reviewed Helm or Kustomize revisions. Use External Secrets or existing references, managed certificates, NetworkPolicies, disruption budgets, requests and limits. Separate startup, readiness and liveness probes. Drain before graceful termination. Place worker pools with node affinity, tolerations and isolation requirements. Pin private registry access per workload. Test [rollout behavior](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) with the selected controller. Reverting manifests still requires [data compatibility](distribution-migration.md).

![Fleet status](visuals/dist-fleet.svg)

A fleet of 100 has 72 updated, 12 updating, 10 draining and six offline. Report the last observed version and freshness. Keep offline machines outstanding. Recheck policy, revocations and eligibility on reconnect before admitting jobs.

## Offline bundle and local distribution mirror

Resolve the complete platform-specific dependency closure on a connected builder. Include signed binaries, packs, approved database packages, licenses, OCI images, configuration templates, recovery tools, migrations, docs, SBOMs and trust evidence. Exclude secrets. Verify on export and again against independently provisioned roots on import. Rehearse installation and recovery with networking disabled. Reject missing dependencies, stale or expired metadata, wrong architecture and unverifiable time. Refresh trust through signed media.

![Mirror bandwidth](visuals/dist-mirror.svg)

A private registry or local mirror caches approved packs, selected models, runners, sandbox images and documentation by digest. One 80 MB artifact for 1,000 machines costs 80 GB WAN directly or 80 MB WAN plus local delivery on a cold mirror with identical targets. Every machine verifies independently. Enforce tenant access, licensing, eviction limits and revocation even on cache hits.
