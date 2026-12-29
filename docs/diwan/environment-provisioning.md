# Environment as code and provisioning

[Execution environments](environments.md) · FR-409–411

## Reviewed inputs

Treat repository files as inert suggestions. Bound size, recursion and aliases. Ignore executable configuration, hooks, shell substitution and paths escaping the root. Detect Dockerfile, compose.yaml, devcontainer.json, flake.nix, mise.toml, .tool-versions, rust-toolchain.toml, package.json, pyproject.toml, go.mod, Maven and Gradle metadata, Terraform metadata, Kubernetes manifests and Helm charts. Show the source of each inference and flag conflicts.

Propose Posta backend on Linux with 2 CPUs and 2 GiB, web on Linux with 1 CPU and 1 GiB, iOS on Mac on demand. Compare with reviewed project policy. Show privilege, mount, network, version, terms, disk, download, cost and restart changes before adoption. Reject policy expansion from an untrusted branch.

Keep development, testing, integration, security and desktop YAML files in `.diwan/environments/`, rust.yaml and node.yaml in `.diwan/toolchains/` and reviewed restrictions in `.diwan/policies/execution.yaml`. Example `.diwan/environments/testing.yaml` for reviewed code follows.

```yaml
schema: 1
name: posta-backend
platform:
  os: linux
  architectures: [arm64, amd64]
isolation: L2
provider: automatic
lifetime: disposable
resolution: locked
image: rust
toolchains: [rust, node]
services: [postgres@17, redis@7]
limits:
  cpu: 2
  memory: 2GiB
  disk: 8GiB
  processes: 256
network:
  default: deny
  allow: [approved-package-registry]
workspace: isolated-writable
secrets:
  - ref: project/test-database
cache:
  dependencies: true
  build: true
idle_timeout: 15m
checkpoint: on-milestone
cleanup: after-verified-export
```

Logical names require `.diwan/environment.lock`. Resolve each platform to exact image and layer digests, service versions, toolchains, package checksums, source, provenance and schema. Bind the lock digest and policy revision to the plan. Reject floating runtime pulls, missing pins, inline secrets and unsupported keys. A secret reference requests a broker binding only. Apply service routes separately. Review lock diffs and verify offline toolpacks before staging. Roll back to a verified compatible lock or report the missing input.

## Readiness and reuse

![Readiness stages](visuals/env-pool.svg)

Cold requires downloads or import. Cached has verified local inputs. Prepared has materialized a clean root. Warm adds a live verified idle guest. Running binds the attempt after rechecking controls. Predict three queued Rust builds from approved task metadata. Coalesce their downloads, prepare a common base and warm at most two eligible slots under Adaptive. Cancel on queue, trust, power or budget changes. Return to zero idle guests without demand. A used guest needs a verified reset before another assignment.

## Ten caches

| Cache | Reuse boundary |
|---|---|
| Image Cache | OCI layers by verified digest and access domain |
| Package | npm, pnpm, cargo and pip archives by source and integrity |
| Compiler | sccache and ccache outputs by compiler, flags and exact input |
| Build | Outputs by source tree, build configuration and target |
| Toolchain | Verified SDK binaries by release, license and platform |
| VM Base | Immutable guest image by provider format and patch level |
| Dependency | Resolved graph by lock, resolver and platform |
| Test Fixture | Sanitized dataset by schema and revision |
| Source | Authorized Git objects by repository and visibility |
| Model | Approved weights by version, digest and license |

Namespace keys by trust domain, OS, architecture, toolchain, compiler flags, lockfile, base digest, configuration, source and cache schema as applicable. Stage writes privately. Verify origin, contents and reproducibility policy before immutable promotion. Never promote untrusted writes into trusted caches. Pin live references during eviction. Quarantine tainted entries and rebuild dependents.

![Storage comparison](visuals/env-disk.svg)

For N attempts, image I, dependencies D, writable scratch W and shared dependency fraction f, independent copies cost `N × (I + D + W)`. Reuse costs `I + D × (f + N × (1 − f)) + N × W` in one eligible domain. At 20, 3 GB, 4 GB, 1 GB and 85%, compare 160 GB with 38.4 GB. Measure actual retained layers, snapshots, quotas and metadata separately.
