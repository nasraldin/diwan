# Interaction registry

[Interaction Engine](interaction.md) · [Registration contract](registries.md#registration-contract)

Project scoped views of existing provider, session, identity, policy, skill, verification, storage and resource records. Inherit source versions, tenant filters, revocation and retention. A view cannot issue grants or duplicate secrets. Every row needs an owner and a reproducible check before release.

## Interaction core

| ID | Registry | Acceptance check |
|---|---|---|
| INT-01 | Interaction Provider | Reject an unqualified provider version |
| INT-02 | Interaction Capability | Mark missing controls unavailable |
| INT-03 | Interaction Method | Preserve a denial across fallback |
| INT-04 | Interaction Profile | Switch without gaining access |
| INT-05 | Interaction Policy | Recheck the current policy generation |
| INT-06 | Interaction Action | Bind typed input to an approved effect |

## Browser automation

| ID | Registry | Acceptance check |
|---|---|---|
| INT-07 | Browser Engine | Record tested engine version |
| INT-08 | Browser Adapter | Reject unsupported protocol methods |
| INT-09 | Browser Context | Separate state across test accounts |
| INT-10 | Browser Session | Purge expired persistent state |
| INT-11 | Browser Origin | Recheck redirects and embedded frames |
| INT-12 | Browser Extension | Disable an unreviewed extension |

## Desktop automation

| ID | Registry | Acceptance check |
|---|---|---|
| INT-13 | Desktop Provider | Prove guest isolation |
| INT-14 | Operating System Adapter | Respect OS consent denial |
| INT-15 | Application Binding | Reject an unexpected process |
| INT-16 | Window Identity | Invalidate a recycled window handle |
| INT-17 | Virtual Input | Release held keys on stop |
| INT-18 | Desktop Session | Prevent physical cursor interference |

## Visual intelligence

| ID | Registry | Acceptance check |
|---|---|---|
| INT-19 | Capture Provider | Capture only the allowed crop |
| INT-20 | OCR Engine | Measure Arabic and English separately |
| INT-21 | Vision Model Binding | Enforce local-only inference |
| INT-22 | UI Element | Invalidate a hidden control |
| INT-23 | Semantic Screen | Rebuild after revision loss |
| INT-24 | Visual Change | Detect a missing row after resizing |

## Interaction security

| ID | Registry | Acceptance check |
|---|---|---|
| INT-25 | Interaction Grant | Reject expired action authority |
| INT-26 | Credential Binding | Prevent cross-origin credential use |
| INT-27 | Sensitive Region | Mask private entry before capture |
| INT-28 | Redaction Policy | Withhold ambiguous crops |
| INT-29 | Data Transfer Policy | Check destination and purpose |
| INT-30 | Control Lease | Reject a former writer after handoff |

## Workflow automation

| ID | Registry | Acceptance check |
|---|---|---|
| INT-31 | Interaction Workflow | Preserve signed plan identity |
| INT-32 | Interaction Step | Require explicit preconditions |
| INT-33 | Element Locator | Reject ambiguous semantic matches |
| INT-34 | Demonstration | Exclude personal data from promotion |
| INT-35 | Interaction Checkpoint | Resume only committed progress |
| INT-36 | Recovery Strategy | Bound retries across delegation |

## Verification and evidence

| ID | Registry | Acceptance check |
|---|---|---|
| INT-37 | Interaction Assertion | Reject weakened success criteria |
| INT-38 | Visual Baseline | Require independent approval for changes |
| INT-39 | Visual Difference | Correlate regression with environment |
| INT-40 | Interaction Evidence | Reject unrelated proof |
| INT-41 | Verification Result | Keep missing assertions unresolved |
| INT-42 | Interaction Receipt | Deduplicate by logical operation |

## Operations and performance

| ID | Registry | Acceptance check |
|---|---|---|
| INT-43 | Browser Pool | Enforce per-tenant limits |
| INT-44 | Desktop Pool | Quarantine failed resets |
| INT-45 | Interaction Resource Budget | Reserve verification capacity |
| INT-46 | Interaction Recording | Keep recording off without consent |
| INT-47 | Interaction Telemetry | Bound labels and redact payloads |
| INT-48 | Interaction Benchmark | Reproduce the run from pinned inputs |
