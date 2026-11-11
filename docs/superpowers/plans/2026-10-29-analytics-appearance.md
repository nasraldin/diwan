# Analytics and appearance library implementation plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md), task by task in order. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Do the Figma (MCP) work in sequence; never run canvas changes in parallel.

**Goal:** Build the screenshot-derived reusable components approved by the owner, preserving Diwan's existing identity and unpublished assets.

**Architecture:** Shared chart frame/state machinery contains replaceable editable plot, legend and tooltip components. Chart families select their plot grammar and expose nested properties. Existing Help Card, Disclosure Row, KPI Tile and Bar Chart are extended in place. Review frames are linked instances, separate from masters.

**Tech stack:** Official Figma MCP / Plugin API; existing Color, Dimension and Language collections; Geist, Readex Pro and Geist Mono. No Figma Agent, AI generation, dependencies, app behavior changes or publishing.

**Spec:** `docs/20-component-coverage.md`, Owner screenshot references, approved by “go ahead and build them correctly”.

## Global constraints

- Use the existing worktree/task key DESIGN-REFINE and Figma session `ede74df4-73d7-4968-8816-68d520cbe498`.
- Maintain EN/AR × Light/Dark; code, money, units and time plots remain LTR; Western digits.
- Categories use dedicated chart tokens aliased to existing primitives, without changing status tokens.
- Preserve existing component IDs and valid APIs. Expose state/data variations through nested components rather than uncontrolled variant multiplication.
- Reference examples are illustrative data. CPU monitoring, public profiles and streak calculations are not product features added by this work.

## Review focus

- Zero is measured data; empty is no activity; unavailable is unknown. None can substitute for the other.
- Arabic long labels and compact widths must remain legible; chronological axes do not reverse.
- Selected theme cards retain a unique radio-style selection plus visible keyboard focus.
- Editing numeric labels does not execute a chart data engine; plot and values must be changed together in Figma. Runtime binding remains implementation work.
- Reusable startup loading does not replace content skeletons; indeterminate progress never claims a percentage.

## Task 1 · Foundations and chart composition

- [x] Inspect local masters, icons, brand, fonts, primitive values and library searches.
- [x] Add scoped/code-syntax chart tokens and Mono/XL only if absent.
- [x] Build hidden plot components, Legend Item, Chart Tooltip and Chart Frame. Shared states: Ready, Focus, Zero, Empty, Loading, Error, Unavailable; wide/compact layouts.
- [x] Extend Bar Chart in place; add Line Chart, Donut Chart and Activity Heatmap with exposed nested state/content controls.
- [x] Verify counts, property bindings, zero/unknown distinction and consistent illustrative totals.

## Task 2 · Appearance and information controls

- [x] Build Theme Option Card, Period Filter, Key Value Row, Resource Meter, Metric Group and Branded Loading Surface.
- [x] Reuse native logo/icon/button/date components. Include focus/disabled/selected controls and configurable labels/units.
- [x] Verify all created axes, exposed properties, contrast and both directions.

## Task 3 · Extend current families

- [x] Add optional icon/badge/metric to Help Card.
- [x] Extend Disclosure Row with chevron, icon, focus/disabled and grouped presentation, retaining existing four IDs.
- [x] Extend KPI Tile with optional delta/unit and compact sizing, retaining existing four IDs.
- [x] Check dependent review instances for regressions.

## Task 4 · Review and documentation

- [x] Create linked four-mode review sheets with all new states and compact/long-label checks.
- [x] Inspect final affected renders and independent review; repair actual defects.
- [x] Save screenshots, structural/font/property validation and component ledger in `docs/design-evidence/DESIGN-ANALYTICS/`.
- [x] Finish evidence/link/diff checks and independent review, update HANDOFF, then commit. Runtime tests are inapplicable to this docs-only checkout.

## Execution ruling

Chart types gained explicit outer State variants over shared nested Chart Frame/Plot instances. Inspection caught currency legend defaults on a capacity chart; the shallow wrapper matrix makes each domain/state combination reviewable without duplicating editable plot geometry. Runtime test tooling is inapplicable in this docs-only repository; MCP structural checks, fixture checks, contrast calculations and rendered review sheets provide the acceptance evidence.

## Completion evidence

Tasks 1–3: live set counts/properties and preserved IDs in DESIGN-ANALYTICS/validation.json; public inventory 153 families /1,135 variants. Task 4: 20 final linked four-mode renders, all inspected; independent review found two Important issues, repaired in one pass; 12 review-regression assertions pass with no structural problems. See DESIGN-ANALYTICS/review-closeout.md. Runtime commands are inapplicable; no app code exists. Commits are local; branch/worktree and unpublished library remain available for owner review.
