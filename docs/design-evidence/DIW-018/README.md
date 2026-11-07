# DIW-018 · S17 Languages & text (desktop)

Figma: *Diwan — Desktop App* `hSP2B27tqrvRslqODuVMeU`, page **06b · Languages & text (S17)** `162:2`, section `162:3`.
Frame map: [S17 › Design](../../screens/S17-languages.md).

| File | What |
|---|---|
| `overview.png` | The whole section: 12 rows × EN·Light, EN·Dark, AR·Light, AR·Dark |
| `languages-en-light.png` | A · Languages |
| `editor-en-light.png`, `editor-ar-dark.png` | C · Text editor |
| `review-ar-light.png` | E · Review & publish |
| `scripts/s17-lib.js` | Builder helpers pasted at the top of each `use_figma` call: ids, RTL rules (reverse rows, right-align, Readex Pro), `prepare()` clones an S09 frame and adds the menu item |
| `scripts/row-a.js` | Row A, as an example of a row script |

Validation (read back from Figma): 48 frames, 2,272 instances, 0 image fills, fonts Geist / Geist Mono / Readex Pro, no content past the 900 px window. Every frame was screenshotted and checked; fixes made along the way are listed in `docs/design/HANDOFF.md`.
