# Design handoff

Follow the [workspace composition contract](../diwan/workspaces.md). Preserve user intent and accessible actions across layouts. Treat the old frame, component coordinates and technology choices as historical evidence.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G2); not implemented. Community scope. Requirement FR-104. Tasks DIW-848–850, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

**Scope diagram:** [from a frame to evidence](#from-a-frame-to-evidence) below; the visual check is evidence in the [quality engine](../architecture/platform-features.md#quality-engine).

## Purpose

Interfaces are designed before they are built, and what gets built drifts from the design. Diwan connects the two: a design frame is attached to the work that builds it, and the built screen is compared with its frame as evidence.

## What exists today

| | Today |
|---|---|
| Connecting a design tool | Possible as an [extension](extensions.md) (a tool server) |
| Screens as test targets | Specified: browser and device tests (P17, P19, P20) |
| Attaching designs to work; checking the result against them | Not specified |

## What it adds

- **A design reference** on a work item: a link to a frame in the design tool, with the version it pointed at and a stored image of it, so the reference still means something when the design changes.
- **Given to the agent** as context for the run: the image, and through the design connector the frame's structure, tokens and component names, where the tool provides them.
- **A visual check.** A test captures the built screen in the same size, language and theme as the frame and compares them. The result is a difference image and a figure, stored as evidence.
- **Evidence, not a verdict.** A difference above the project's threshold fails the check and shows the difference; a person can accept an intended difference, which is recorded against that frame version. A pixel match alone never proves a screen is right, and the check says what it did not cover (states, interactions).
- **When the design changes**, work that references the old version is flagged, as a changed [requirement](specifications.md) flags its work.
- Both directions and both themes are checked where the design has them.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`DesignReference`**: tool, file, frame, version, stored image (an artifact), size, language, theme.
- **Test kind:** visual comparison, an execution in the quality engine with the difference as evidence.
- **Setting:** the difference threshold per project.

## From a frame to evidence

```mermaid
flowchart LR
  frame["Design frame<br/>at a version"]
  ref["Reference on a work item<br/>with a stored image"]
  agent["Agent builds<br/>with the frame as context"]
  shot["Capture the built screen<br/>same size, language, theme"]
  diff["Compare:<br/>difference image and figure"]
  ok["Within threshold:<br/>evidence attached"]
  judge["Above threshold:<br/>a person fixes or accepts"]

  frame --> ref --> agent --> shot --> diff
  diff --> ok
  diff --> judge
```

## Security

- The design connector is read-only for this feature.
- Design images are project data and follow project access.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The design tool is unreachable | The stored image is used and the reference is marked unrefreshed |
| The screen cannot be captured | The check is *not run*, never passed |
| Sizes differ | The check fails with the two sizes named |

## Acceptance evidence

- A work item carries a frame; the run receives it.
- A built screen that differs produces a difference image and a failed check.
- An accepted difference is recorded against that frame version and stops failing.
- A changed frame flags the work that referenced the old one.

## Open decisions

1. **Which design tools** first. Proposed: the one the owner uses, through its tool server.
2. **Default threshold.** Proposed: set per project after a first run; no universal number.

## Out of scope

Generating designs. Converting a design to code automatically without a task.

</details>
