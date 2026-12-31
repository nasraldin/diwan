# CI/CD, artifacts and immutable releases

[Workflow automation](workflow-authoring.md) · Compile reviewed workflows into one typed plan.

[Delivery Engine](devops.md) · FR-446–449

![Pipeline routes](visuals/cd-pipelines.svg)

## Three execution modes

Native runs use approved Diwan runners and isolated build environments without an external CI requirement. External mode discovers existing pipelines read-only, invokes only approved jobs and normalizes their receipts. Hybrid mode can build and test on private runners, publish with GitHub Actions and deploy via GitOps. Record a unique authority for each effect across systems. Match webhook identity, revision, event ID and run attempt. Deduplicate deliveries, reconcile out-of-order events against authoritative state and poll within limits when events are missing.

## Pipeline as code

Keep `development.yaml`, `testing.yaml`, `release.yaml` and `hotfix.yaml` in `.diwan/pipelines/`. Store `environments.yaml`, `targets.yaml`, `strategies.yaml` and `health.yaml` in `.diwan/delivery/`. Keep infrastructure proposals under `.diwan/infrastructure/plans/` and deployment, approvals and recovery YAML proposals under `.diwan/policies/`. Resolve immutable inputs in `.diwan/release.lock`. Repository files cannot override protected policy.

YAML, the visual builder, natural-language drafts, existing pipeline imports, templates, CLI and API share one versioned normalized plan. Show source, inferred steps, costs, permissions and semantic diff. Preserve provider-specific opaque steps for review. Reject unsupported execution, unknown fields, cycles, recursive expansion and unbounded fan-out. Never execute repository code during discovery.

```yaml
schema: 1
name: posta-release
trigger:
  branch: main
stages:
  - id: build
    action: build
    output: immutable-artifact
  - id: verify
    needs: [build]
    action: quality.verify
    profile: strict
  - id: development
    needs: [verify]
    action: deploy
    environment: development
    strategy: rolling
  - id: staging
    needs: [development]
    action: deploy
    environment: staging
    strategy: blue-green
  - id: staging-verification
    needs: [staging]
    action: quality.verify
    profile: release
  - id: production
    needs: [staging-verification]
    action: deploy
    environment: production
    approval: required
    strategy: canary
    traffic: [5, 10, 25, 50, 100]
    recovery:
      policy: approved-release-recovery
      on_unknown: pause
```

![Visual builder with parallel quality checks](visuals/cd-dag.svg)

A DAG supports parallel jobs, explicit dependencies, conditions, build matrices, manual gates, schedules, bounded retries, timeouts, cancellation, resume, reusable definitions and nested pipelines. Pin nested revisions and cap depth, tasks, elapsed time and cost. A skipped prerequisite cannot satisfy a mandatory gate. Cancel pending descendants, reconcile in-flight operations, preserve evidence and release confirmed unused holds. Resume only current authorized work. On restart inspect receipts before issuing effects.

## Build once and promote by digest

![Stage-specific settings and one digest](visuals/cd-digest.svg)

Seal source commit and tree, component and platform digests, build provenance, SBOM, dependency locks, toolchains, signatures, [quality](quality-review.md) and security evidence, expected schema ranges, stage configuration revisions, policy, approvals, recovery references and release notes. Append deployment and promotion history as linked receipts without mutating the sealed manifest. Use immutable identifiers for execution. A tag is a locator only. Retain known-good outputs and verify signatures, provenance and actual deployed digest.

Supply configuration and secret references separately per stage. Re-evaluate material changes. A new binary, repackaging or platform-specific signing that changes bytes creates a distinct artifact requiring matching evidence. Pin one verified variant per platform. Never expose secrets in manifests, logs or previews.

## Release lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Planned
  Planned --> Building
  Building --> Verifying
  Verifying --> Candidate
  Candidate --> Approved
  Approved --> Deploying
  Deploying --> Observing
  Deploying --> Partial
  Partial --> Recovering
  Observing --> Released
  Observing --> Degraded
  Degraded --> Recovering
  Recovering --> Recovered
  Recovering --> Incident
  Released --> Superseded
  Superseded --> Archived
```

Preserve failure, cancellation, blocked and unknown outcomes per attempted transition. Reconcile partial deployments target by target. Report implementation verified, QA passed, deployed, rollout verified and business accepted independently. A provider accepting a request is insufficient to advance to Released.

Support semantic, calendar and custom versioning, multi-component manifests, release candidates, hotfixes, reviewed release notes and changelogs, signing, approvals, scheduled releases, maintenance windows and end-of-life decisions. Channels are Nightly, Development, Alpha, Beta, Release Candidate, Stable, LTS and Custom. Track audience, pinned manifest, rollout policy and retirement per channel. For mobile and desktop, halt distribution or publish a qualified corrective update where supported. Never promise removal of already installed software.
