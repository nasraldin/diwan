# Visual intelligence and regression testing

[Interaction Engine](interaction.md) · [Privacy](interaction-authority.md) · [Visual lab](visuals/README.md#try-the-interaction-examples)

## Twelve visual responsibilities

| Stage | Output or constraint |
|---|---|
| Screen capture | Permitted region and revision only |
| Window detection | Application, process, session, window and display identity |
| UI segmentation | Candidate controls and bounding regions |
| Accessibility extraction | Role, label, value class, state and hierarchy |
| OCR | Localized text spans with language and uncertainty |
| Icon recognition | Candidate meaning within application context |
| Layout understanding | Groups, relationships, order, RTL direction and occlusion |
| Visual grounding | Bind requested function to one visible eligible control |
| Change detection | Invalidated regions and semantic nodes |
| Visual reasoning | Budgeted interpretation of remaining ambiguity |
| Privacy redaction | Continuous source and output filter before every disclosure |
| Visual verification | Independent expected and observed state comparison |

Privacy applies from acquisition, including accessible text, titles and OCR. These are responsibilities, not a mandatory sequence. Use [semantic locators](https://playwright.dev/docs/locators) before requesting pixels where permitted.

![Inspector](visuals/int-inspector.svg)

## Semantic screen contract

```json
{
  "application": "Posta",
  "window": "Compose",
  "revision": 1842,
  "elements": [
    {
      "id": "element-42",
      "role": "button",
      "name": "Send",
      "visible": true,
      "enabled": true,
      "risk": "external-effect",
      "bounds": [100, 220, 63, 25]
    }
  ]
}
```

The agent names a reference scoped to this revision. Immediately before input verify session, application identity, window, origin, frame, zoom, DPI, display transform, focus, overlay, visibility, uniqueness, enabled state, action semantics, recipient and grant. Invalidate on navigation, dialog, layout or identity change. A stale reference never becomes a blind coordinate click. Refuse an unsafe focus race. Expose only required metadata to the model.

## Incremental processing

![Changed region](visuals/int-delta.svg)

Subscribe to changes. Combine dirty regions, frame differences and accessibility invalidations. Reuse bounded semantic trees, OCR and element references by tenant, policy generation, locale and revision. Invalidate on revocation, context change, missed updates or occlusion. Resynchronize from a fresh permitted view after a gap. Never reuse cached authorization or stale visual evidence.

Adapt resolution and frame rate to activity. Detect no-ops, prefer local inference, use qualified GPU acceleration within budget and escalate only on ambiguity. Drop superseded presentation frames under pressure. Preserve mandatory evidence separately. Withhold a result when a required frame is missing.

At 1920 × 1080 and four bytes per pixel, raw volume in decimal TB equals agents × frames per second × hours × 3600 × 1920 × 1080 × 4 / 10¹². For 20 agents, 2 fps and 8 hours this is 9.56 TB or 0.96 TB of candidate regions at 10% change. Include capture and comparison overhead in measurements. This arithmetic does not predict resident memory, network transfers or model bills.

## Visual QA

![Defect comparison](visuals/int-regression.svg)

Pin application digest, test data, layout, OS, fonts, rendering backend, locale, theme, viewport, scaling and motion settings. Wait for meaningful readiness with a deadline. Review any masks for volatile fields independently. Check geometry, accessibility and visual differences together. Keep original sensitive content inside its approved boundary.

Detect overlaps, clipped text, invisible controls, RTL errors, theme and contrast regressions, font substitution, responsive layout and scrolling failures, missing elements, off-screen windows, DPI errors, endless loading, focus order, animation faults and unexpected design changes. Test English and Arabic separately, including mixed-direction strings.

Majlis, Marsad, Studio and Rukn × three desktop systems × two languages × two themes × five sizes × twenty journeys give 4,800 candidate cases. Track unsupported combinations with reasons. Run impact-selected cases per PR and the complete supported matrix periodically. Include installed custom layouts in their qualified scope.

Create a defect with environment, version, severity, reproducible steps, protected before and after evidence and affected assertion. Assign repair, require independent regression testing and block merge on failed quality gates. Never let the author approve a replacement baseline, remove the assertion or change thresholds to make a build pass.
