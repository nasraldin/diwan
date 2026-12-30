# Environment operations

[Interaction Engine](interaction-surfaces.md) · Keep personal input separate and prove reset before reuse.

[Quality target](quality-platforms.md) · Keep required hardware evidence distinct from emulation.

[Execution environments](environments.md) · FR-419–420 · Target behavior

## Six environment profiles

![Profile selection](visuals/env-profiles.svg)

| Profile | Idle pool | Idle timeout | Cache | Placement | Preservation |
|---|---|---|---|---|---|
| Lightweight | 0 | 5 min | Verified | Prefer local | Milestones |
| Adaptive | 0–2 on demand | Dynamic | Policy | Best eligible | Risk based |
| Persistent | 0 | 60 min | Same authorized task | Stable runner | Frequent checkpoints |
| Disposable | 0 | Completion | Immutable bases only | Eligible isolated host | Verified export |
| Prewarmed | 1–4 during demand | 15 min | Verified clean | Low latency | Milestones |
| Remote First | On demand | 20 min | Trusted remote | Prefer approved remote | Before transfer |

Default `environment.profile=adaptive`. Keep `performance.profile=adaptive`, `project.profile=balanced`, `session.profile=balanced` and `installation.preset=personal-balanced` independent. Under Adaptive shorten idle retention as pressure rises, bound it by policy and spend, and drain idle capacity when demand ends. Persistent retains leased state within its limit. An idle pool holds unassigned clean slots only. Revalidate on changes, drain incompatible slots and preserve active work. No profile grants network access, remote consent or authority to delete.

## Twelve features

| ID | Feature | Acceptance check |
|---|---|---|
| ENV-X1 | AI Environment Architect | Explain inferred toolchains and show a plan diff. Reject automatic privilege increases |
| ENV-X2 | Environment Marketplace | Validate publisher, version, digest, terms, permissions and rollback before installation |
| ENV-X3 | Smart Environment Prewarming | Coalesce predicted Rust jobs and cancel speculative work on pressure or demand loss |
| ENV-X4 | Environment Time Machine | Restore a selected checkpoint into a separate root. Compare changes before promotion |
| ENV-X5 | Instant Environment Clone | Fork a clean immutable base with private writes, fresh identity and no credentials. Show full copy cost if needed |
| ENV-X6 | Self-Healing Environments | Reconcile a failed guest before bounded repair, rebuild or delegation. Escalate repeated faults |
| ENV-X7 | Environment Drift Detection | Compare observed toolchain, policy, mounts and image against lock. Stop incompatible execution |
| ENV-X8 | Cross-Platform Test Matrix | Report required cells by OS, ISA, execution mode and exact revision. Block incomplete coverage |
| ENV-X9 | Automatic Preview Environments | Allocate an authenticated route per attempt and prove expiry after closure |
| ENV-X10 | Environment Cost Optimizer | Compare start, transfer, compute, storage and teardown cost after mandatory filtering |
| ENV-X11 | Offline Environment Library | Verify incremental packs on LAN, NAS and disconnected import. Enumerate missing dependencies |
| ENV-X12 | Marsa Bridge | Run independent installation and opt-in tests. Preserve the user's context, VM, volumes and unrelated workloads |

Seed reviewed templates for Rust, React, Python AI, Java Spring Boot, Kubernetes Lab, PostgreSQL testing, Browser Automation, Android, iOS, Security testing and Data Engineering. Export a pack manifest with platform, license permissions, parent digest, lock and content digests. Verify publisher trust and the entire parent chain before atomic import. Exclude secrets and restricted artifacts. Keep the last valid set on interrupted import. Never repair an air-gapped gap with an online fetch.

![Cross-platform gate example](visuals/env-matrix.svg)

Illustrative required matrix for one revision. Linux ARM64 UI fails, macOS x64 UI and Windows ARM64 tests and UI await evidence. Keep the release blocked. Label native and emulated results separately and never substitute emulation for mandatory hardware evidence.

## Proposed CLI

Illustrative command grammar for `diwan`. Resolve explicit scope and immutable IDs for automation. Bind mutations to the same grants, plan, operation ID and epoch as the UI. Return structured reasons, receipts and pending states. Examples assume a selected authorized project.

```text
diwan env list
diwan env inspect posta-backend
diwan env create --project posta
diwan env start ENV_ID
diwan env stop ENV_ID
diwan env suspend ENV_ID
diwan env resume ENV_ID
diwan env detect --project posta
diwan env plan --project posta
diwan env validate --project posta
diwan env lock --project posta
diwan env provider list
diwan env provider inspect marsa
diwan env provider test marsa
diwan env provider capabilities marsa
diwan env template list
diwan env template validate TEMPLATE_ID
diwan env template export TEMPLATE_ID
diwan env snapshot create ENV_ID
diwan env snapshot list ENV_ID
diwan env snapshot restore SNAPSHOT_ID
diwan env placement explain ENV_ID
diwan env migrate ENV_ID --runner runner-03
diwan env attach ENV_ID
diwan env logs ENV_ID
diwan env resources ENV_ID
diwan env preview ENV_ID
diwan env cache stats
diwan env storage inspect
diwan env cleanup --dry-run
diwan env doctor
diwan env benchmark SUITE_ID
diwan env health ENV_ID
diwan env pack export PACK_ID
diwan env pack import PACK_PATH
diwan env pack verify PACK_PATH
```
