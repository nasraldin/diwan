# Visual guide to Diwan

[Architecture index](../../architecture/README.md) · [ADR-0036](../../adr/0036-supervision.md) · DIW-1016 · FR-120–151

These are illustrations of planned behavior with synthetic examples. Each title opens the owning contract. The diagrams beside those contracts specify the exact transitions and exceptions.

## Try the Posta example

Download [lab.html](lab.html) with the download button on GitHub and open it in a modern browser. It works offline in English and Arabic. The language and theme buttons preserve edits. Reset restores the example. After a main-branch Pages deployment, open the site’s `supervision.html` path. This file sends no commands, stores no choices and needs no account.

1. Select Balanced, change the mission to 30 days and $600, then confirm a $20 daily average and a $90 recovery reserve. Requesting production still requires approval.
2. On Worker selection give affordability all the weight. Then set every weight to zero and verify that no candidate is selected.
3. On Budget put spending above verified progress. The forecast warns of an overrun. The amount and duration stay synchronized with Mission.
4. On Dashboard switch between Tasks, Decisions and Recovery. This separate day 12 fixture keeps its original $300 baseline.

## [Supervision layers](../supervision.md#who-makes-the-decision)

![The AI proposes, Rust checks and authorized runners execute.](layers.svg)

The AI proposes, Rust checks and authorized runners execute.

## [Portfolio hierarchy](../supervision.md#delegation-and-accountability)

![Marsa, Posta and Diwan share portfolio priorities. Only Posta is expanded to show six workers.](hierarchy.svg)

Marsa, Posta and Diwan share portfolio priorities. Only Posta is expanded to show six workers.

## [Mission editor](../supervision.md#mission-contract)

![Posta runs for 21 days with five workers and $300. Autopilot is explicit and production remains excluded.](mission.webp)

Posta runs for 21 days with five workers and $300. Autopilot is explicit and production remains excluded.

## [Four weekly plans](../supervision.md#rolling-plans)

![Read across one row for the current plan. Follow a column down to see goals become detailed work. Done assumes verified acceptance.](rolling.svg)

Read across one row for the current plan. Follow a column down to see goals become detailed work. Done assumes verified acceptance.

## [Agent ranking](../supervision.md#choosing-a-worker)

![Ahmed leads at 86.5 under the initial weights. Weight affordability alone to put the eligible local server first.](routing.webp)

Ahmed leads at 86.5 under the initial weights. Weight affordability alone to put the eligible local server first.

## [Budget simulator](../controls.md#reserve-before-dispatch)

![At 35% spent and 45% verified, the $300 example has $195 unspent and a linear estimate of $233.33.](budget.webp)

At 35% spent and 45% verified, the $300 example has $195 unspent and a linear estimate of $233.33.

## [Quality and rework](../controls.md#evidence-gates)

![A failed gate returns the candidate for repair and fresh evidence.](quality.svg)

A failed gate returns the candidate for repair and fresh evidence.

## [Health by layer](../continuity.md#when-a-live-agent-stops-making-progress)

![The Mac and its runner are healthy while a permission prompt blocks one task.](health.svg)

The Mac and its runner are healthy while a permission prompt blocks one task.

## [Marsad dashboard](../continuity.md#operator-view-and-away-mode)

![The day 12 snapshot separates verified progress, spending and plan. It is independent of the editable mission.](dashboard.webp)

The day 12 snapshot separates verified progress, spending and plan. It is independent of the editable mission.

## [Daily briefing](../continuity.md#daily-briefing)

![A digest highlights accepted work, recoveries, spend and the single outstanding release approval.](digest.svg)

A digest highlights accepted work, recoveries, spend and the single outstanding release approval.

## [Registry distribution](../registries.md#supervisor-views)

![36 memory, 48 runtime and 48 supervision views share authoritative records.](catalogue.svg)

36 memory, 48 runtime and 48 supervision views share authoritative records.

## [Personal presets](../setup.md#choose-a-preset)

![Lite can use Neo4j while retaining SQLite. Balanced wakes it only when needed.](presets.svg)

Lite can use Neo4j while retaining SQLite. Balanced wakes it only when needed.

## [Agent handoff](../transfer.md#portable-envelope)

![Agent A and task 42 survive the transfer from Mac to Linux. Epoch 13 supersedes epoch 12.](handoff.svg)

Agent A and task 42 survive the transfer from Mac to Linux. Epoch 13 supersedes epoch 12.

## [Project memory](../memory.md#seven-scopes)

![An authorized fix survives departure. Private history stays separate.](memory.svg)

An authorized fix survives departure. Private history stays separate.

## [Workspace layouts](../workspaces.md#built-in-workspace-styles)

![Majlis, Rukn, Studio and Marsad show the same project in different ways.](styles.svg)

Majlis, Rukn, Studio and Marsad show the same project in different ways.

## Maintaining the examples

Edit the SVG sources directly. Each includes its own light and dark palette, title and description. Preserve the labels when changing color. The four WebP previews come from the section elements in [lab.html](lab.html). For reproducible captures use English, dark appearance, a viewport of 820 × 1000 CSS pixels, scale 1 and Reset. Capture each section by its ID (mission, routing, budget, dashboard) and save as WebP with the matching filename. Check Arabic and English at 360 and 820 pixels in both themes. Run the [site tests](../../../website/README.md) and documentation checks.
