# Independent review and closeout

A fresh reviewer inspected `fc77e5c..e83eb31`, the spec, build ledger, validation and saved renders. It found no Critical issues and two Important issues. The author applied one targeted fix pass and verified the changed output; no second reviewer pass was dispatched.

| Finding | Repair | Evidence |
|---|---|---|
| Donut Empty meant missing measurements, conflating empty and unknown; donut/heatmap retained usage-specific guidance. | Empty capacity now says “Nothing to summarize” and “No capacity entries in this view,” expressing a successfully empty collection. Unavailable still means unknown. Heatmap guidance refers to activity. | `finalReviewRed` / `reviewRepairs` in build-ledger; `reviewRegressions` in validation; final four chart-type-state PNGs. |
| No contiguous grouped accordion composition. | Added three linked Grouped Disclosure Row instances, with one expanded and two collapsed, in every language/theme. Last separator is hidden. | Four accordion regression checks pass; final four Information PNGs. |
| Minor: English month names in Arabic period fixtures. | Treated as a bilingual acceptance gap and fixed in the same pass: Arabic months, Western digits with bidi isolation; native Date Range instances retained. | Six AR date checks fail before repair and pass afterward; final AR Appearance PNGs. |
| Closeout metadata was stale. | Refreshed structural/font/size validation and screenshot manifest after the final composition changes. | `validation.json`, `screenshots.json`, PNG dimension check. |

The pre-fix acceptance readback records failed assertions. Final checks record 12/12 review regression assertions passing, no structural problems, preserved original master IDs, expected fonts, no image-filled nodes, and 25% capacity fills at 360px in every language/theme. The comparable library inventory is 153 public families /1,135 variants or standalone components. The four older Coverage review boards still have linked instances, no image fills and no clipped direct instances in clipping frames.

All twenty review renders were inspected; the ten affected final outputs were captured and inspected again after the review fixes. No app runtime, interaction, accessibility implementation, lint, type-check or CI result is implied.

## Rulings made

- Chart types expose an outer State matrix over shared Chart Frame/Plot instances so capacity and activity states cannot inherit money labels. This adds wrapper variants to maintain; the underlying plot geometry remains shared. The tradeoff was accepted to make state/data combinations explicit and reviewable.
- For this docs-only repository and Figma deliverable, runtime test commands do not apply. MCP readback assertions, numeric fixtures, contrast calculations and rendered specimens are the available acceptance evidence; application data binding and runtime accessibility remain implementation work.

No deferred review findings. Branch and worktree are retained for owner review; nothing was pushed or published.
