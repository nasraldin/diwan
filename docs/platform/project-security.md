# Security of the projects Diwan builds

**[Security target](../diwan/security-operations.md).** Project views enforce current visibility on incident counts, posture, audit exports and approvals.

**[Current contract](../diwan/README.md).** Recheck authorization at admission, retrieval, effect and restore. Revocation covers derived records and stale sessions. Prior implementation choices below apply only where compatible.

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G4); not implemented. Community scope. Requirement FR-97. Tasks DIW-816–820, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

**Scope diagram:** [how a finding moves](#how-a-finding-moves) below; findings are evidence in the [quality engine](../architecture/platform-features.md#quality-engine).

## Purpose

Agents write code quickly. Without checks, Diwan would ship vulnerable dependencies, leaked secrets and insecure code at the same speed. This makes security a standing part of every project's flow: every change is scanned, findings are tracked like defects, and a release cannot pass its gate with an unresolved finding above the level the owner set.

This is about the **projects** Diwan builds. How Diwan's own repository is secured is in [secure development](../engineering/secure-development.md).

## What exists today

| | Today |
|---|---|
| Security tools as capability adapters | Named in one sentence in the [quality engine](quality-engine.md); no specification |
| Scanning a project's code | Not specified |
| Gates | Specified for tests (P18); nothing for security findings |
| Redacting secrets Diwan injected from run output | **Built** in the runner |

## What it adds

### What is scanned, and when

| Check | Finds | Runs |
|---|---|---|
| Dependencies | Known vulnerabilities in what the project depends on | On every change request, and on a schedule ([automations](automations.md)), because new advisories appear for unchanged code |
| Secrets | Credentials in the change | Before every push from a run. A secret found **blocks the push** |
| Code | Insecure patterns in the changed code | On every change request |
| Licences | Dependencies whose licence the project does not allow | On every change request that changes dependencies |
| Bill of materials | The list of everything in a release | Once per release, stored with it |

### Rules

- **Open-source, self-hosted scanners only.** They are tools installed like any other toolchain (P09) and run in the run's isolated environment. Diwan names no mandatory vendor; the first task evaluates candidates and records their licences.
- **Offline.** Vulnerability data is imported as a file where there is no network; a scan says how old its data is, and data older than the limit the owner sets makes the check *stale*, not passed.
- **A finding is a record, not a log line.** It has a kind, a severity, the exact revision, the file and line or the dependency and version, the scanner and its version, and a state: open, fixed, accepted (with a reason, a person and an expiry) or false positive.
- **Findings become work.** A finding at or above the project's threshold creates a work item linked to it, which an agent can fix through the normal flow. The fix is verified by re-scanning, never by the agent saying so.
- **Gates.** A change request or a release passes only when no open finding is at or above the gate's level. A waiver is scoped to one finding, needs a person, a reason and an expiry, and is recorded.
- **Not run is not passed.** A scanner that is missing, failed or stale leaves the gate closed and says why, as required tests do.
- **Agents cannot lower the bar.** Thresholds, waivers and "false positive" are human decisions under policy; an agent may propose one.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`SecurityFinding`**: kind, severity, revision, location, scanner and version, data age, state, and for an accepted finding who, why and until when.
- **`SecurityScan`**: an execution in the quality engine's terms (P16), with its outcome and its findings as evidence (P26).
- **Settings:** per project, the threshold that creates work, the gate level per stage, the allowed licences, the maximum data age.
- **Actions:** `security.finding.accept`, `security.finding.dismiss` (default Ask), `git.push` gains a refusal reason for a found secret.

## How a finding moves

```mermaid
flowchart LR
  change["A change from a run"]
  secrets["Secret scan<br/>before push"]
  push["Push and change request"]
  scans["Dependency, code and<br/>licence scans"]
  findings[("Findings<br/>by revision")]
  work["Work item<br/>for the fix"]
  gate{"Gate:<br/>any open finding<br/>at or above the level?"}
  release["Release<br/>with its bill of materials"]
  schedule["Scheduled re-scan"]

  change --> secrets
  secrets -->|"clean"| push
  secrets -->|"secret found"| blocked["Push refused"]
  push --> scans
  schedule --> scans
  scans --> findings
  findings --> work
  work --> change
  findings --> gate
  gate -->|"no"| release
  gate -->|"yes"| held["Held, with the findings named"]
```

## Security

- Scanners run inside the isolated environment with no credentials beyond what the run already has.
- A found secret is never stored or shown in full: the finding holds its kind, location and a short fingerprint.
- Scanner output is untrusted text: bounded, parsed by schema, rendered inertly.
- Accepting or dismissing a finding needs a person, is policy-checked and is in the activity log.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| A scanner is not installed | The check is *not run*; the gate stays closed; setup is offered |
| Vulnerability data is older than allowed | The check is *stale*; the gate stays closed |
| A scanner crashes or times out | *Failed*, with its output kept as evidence; never treated as clean |
| A finding's file was deleted | The finding closes as fixed on the next scan of the new revision |

## Acceptance evidence

- A change that adds a dependency with a known vulnerability produces a finding, a work item and a closed gate; fixing it and re-scanning reopens the gate.
- A run that writes a credential into a file cannot push, and the credential appears in no event, log or finding.
- With the scanner removed, the gate is closed and says the check did not run.
- A waiver expires, and the gate closes again.
- A release carries a bill of materials that lists a known fixture dependency.
- It all works with the network disabled, from imported data.

## Open decisions

1. **Which scanners** to support first. Proposed: one each for dependencies, secrets, code and bill of materials, chosen in DIW-817 from maintained open-source tools after a licence check.
2. **Default thresholds.** Proposed: high and critical create work and close the release gate; medium and below are listed.
3. **Container images and infrastructure files.** Proposed: after the first four checks, with delivery (P32).

## Out of scope

Penetration testing of a running system. Compliance programmes and attestations (Enterprise). Scanning Diwan itself.
