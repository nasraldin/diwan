# Interaction Center, learning and operations

[Workflow automation](workflow-authoring.md) · Compile reviewed workflows into one typed plan.

[Interaction Engine](interaction.md) · [Offline examples](visuals/README.md#try-the-interaction-examples) · [Skills](skills.md)

## Teach by Demonstration

An authorized operator shows monthly reporting in a legacy ERP. Capture only consented steps and exclude private entry. Extract application and version, semantic elements, ordering, variables, conditions, exceptions, outcome, proof, permissions and human checkpoints. Replace fixed coordinates with functional locators and sleeps with bounded readiness assertions.

```yaml
skill: export-monthly-report
application: legacy-erp
version: 1
inputs: [month, department]
steps:
  - open_reports
  - select_month
  - select_department
  - generate_report
  - export_pdf
verification:
  - file_exists
  - expected_month
  - expected_department
  - valid_pdf
permissions:
  - desktop.observe
  - desktop.interact
  - interaction.file_transfer
```

This proposed draft requests access. Independently verify output identity, month and department inside the approved root. Use a visual builder for typed steps, bounded branches, errors and approvals. Round-trip the same plan digest. Test with synthetic data in isolation and require review before promotion. An approved project procedure can survive Ahmed leaving. Revoke his bindings and remove personal material. Keep private demonstrations separate.

## Bounded self-healing

![Recovery policy](visuals/int-heal.svg)

Refresh window state, resolve the original semantic identity, inspect accessibility and neighboring controls, then consider OCR, visual grounding and permitted vision inference. Simulate an alternative in isolation, recheck the intended outcome and propose a reviewed Skill revision. Stop at attempt, time or cost limits. Never promote the new route automatically. A change from Save to Submit for Payment requires review regardless of model confidence.

## Six profiles

| Profile | Scheduling preference |
|---|---|
| Lightweight | Small local summaries and semantic actions |
| Adaptive | Default. Select eligible methods by task, urgency and resources |
| Browser Intensive | Allocate more approved browser slots within limits |
| Desktop Automation | Reserve qualified guests and virtual input |
| Visual QA | Prioritize consistent captures and baseline comparisons |
| High Assurance | Require stronger isolation and independent checks |

`interaction.profile=adaptive` is independent of installation preset, performance, autonomy, security, environment and verification profiles. No profile expands access.

## Twelve features

| ID | Feature | Acceptance check |
|---|---|---|
| INT-X1 | Teach by Demonstration | Replace sensitive sample values with parameters |
| INT-X2 | Self-Healing Automation | Stop on changed business meaning |
| INT-X3 | Semantic Screen Model | Invalidate old references after a dialog |
| INT-X4 | Visual Workflow Builder | Preserve branches and assertions on round trip |
| INT-X5 | Interaction Time Machine | Review sanitized steps under current access without live replay |
| INT-X6 | Privacy Shield | Withhold uncertain redaction before disclosure |
| INT-X7 | Human Takeover | Prove exclusive input during private entry |
| INT-X8 | Cross-Device Continuation | Rebind identity and reconcile effects |
| INT-X9 | Visual Regression Intelligence | Detect a missing row and an overlap |
| INT-X10 | Adaptive Vision Routing | Avoid model calls for a resolvable semantic target |
| INT-X11 | Parallel Interaction Farm | Limit concurrency and prove reset between jobs |
| INT-X12 | Independent Outcome Verification | Reject a success toast without required evidence |

## Center and scheduling

![Resource slots](visuals/int-pool.svg)

Example demand among 100 logical agents is 65 without UI, 20 requesting browser work, 10 desktop and five waiting. With six browser slots, two VM slots and two vision workers, queue excess demand fairly by tenant, priority and deadline. Keep viewer, worker, session and agent counts separate. Bound pages, windows, GPU, memory and child processes. Suspend eligible sessions at checkpoints and recycle workers under measured limits. Never evict an unresolved effect as if completed.

![Center](visuals/int-center.svg)

Use one authorized projection across Majlis, Marsad, Studio, Rukn and installed layouts. Filter by type and inspect agent, device, scope, current step, progress and IV level. Page history and subscribe to visible rows. Open live view only on explicit selection with viewing rights. Detach immediately on exit. Show action timeline, redacted screenshot evidence, privacy, verification, resource use, grants, recovery, handoffs and cost. Playback cannot execute real actions. Avoid storing continuous video.

## Proposed CLI

All surfaces including MCP use the same authorization and audit contracts. Simulation has no live effects. A resume or release request cannot silently reacquire input.

```text
diwan interaction list
diwan interaction inspect session-4821
diwan interaction status session-4821
diwan interaction pause session-4821
diwan interaction resume session-4821
diwan interaction stop session-4821
diwan browser list
diwan browser engines
diwan browser sessions
diwan browser inspect session-4821
diwan desktop list
diwan desktop capabilities
diwan desktop sessions
diwan visual inspect session-4821
diwan visual compare baseline-01
diwan visual evidence session-4821
diwan workflow list
diwan workflow inspect monthly-report
diwan workflow validate monthly-report
diwan workflow simulate monthly-report
diwan interaction permissions session-4821
diwan interaction takeover session-4821
diwan interaction release session-4821
diwan interaction audit session-4821
```
