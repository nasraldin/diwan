# DIW-765 · Export a run (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **04 · Agents & Runs**, section `101:53202` (S04 · Run), two new rows at the end. Written from [sharing a run](../../platform/run-sharing.md). Only the export file is drawn; share links are deferred (DIW-768).

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Export dialog: what is included with counts, what may be added (all off), what is never included, the warning | `235:18387` | `235:18585` | `235:18779` | `235:18977` |
| Private project: the warning names the project, an acknowledgement, and Export disabled until it is given | `235:19171` | `235:19347` | `235:19522` | `235:19698` |

## Parts

The dialog is composed in place with the scrim and effect style of the existing *Dialog*, and library instances: *Section Header*, *Toggle*, *Banner* (Warning), *Capsule Button*. Text uses the library text styles and colour variables.

## Checked

Looked at EN·Light and at the private state in AR·Dark (`export-dialog-private-ar-dark.png`). In EN·Light the banner's second line was cut off; it was shortened in the four default frames and a check confirmed no banner text overflows in any of the eight. The frames were not looked at again after that fix.

## Not done: still owed by DIW-765

- Where the action lives (the run's "more" menu) and its disabled state while a run has not started.
- Preparing, done (with "Show in folder"), and failed.
- The acknowledgement given, with Export enabled.
- **The exported file itself**: the read-only HTML page a recipient opens.
- The list of exports in Settings › Privacy and data.

## Library gaps

- **A dialog with free content.** The library *Dialog* has a title, a body and two buttons only.
- **A checkbox.** The acknowledgement uses a *Toggle*; a checkbox would say "I understand" better.
- *Banner* (Warning) shows the pause glyph and has no icon property; its body does not wrap.
