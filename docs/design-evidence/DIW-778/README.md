# DIW-778 · Settings sections under Workspace

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`, below the modal rows of DIW-776. Each frame is the Settings modal with one section selected and that section's settings, written from [settings](../../platform/settings.md).

| Section | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Autonomy and policy | `225:28261` | `225:28586` | `225:28904` | `225:29229` |
| Agents and runs | `225:29547` | `225:29870` | `225:30193` | `225:30516` |
| Accounts | `225:30839` | `225:31122` | `225:31404` | `225:31687` |
| Machines and keys | `225:31969` | `225:32235` | `225:32501` | `225:32767` |
| Skills and connections | `225:33033` | `225:33340` | `225:33647` | `225:33954` |
| Projects | `225:34261` | `225:34563` | `225:34865` | `225:35167` |
| Privacy and data | `225:35469` | `225:35780` | `225:36091` | `225:36402` |
| Activity log | `225:36713` | `225:37003` | `225:37293` | `225:37583` |

## Parts and method

Rows are auto-layout frames (label, description, control) inside a group with the library's group fill, hairline and radius; the label and description reuse the text styles of the existing settings rows. Controls are library instances: *Toggle*, *Select*, *Capsule Button* (Glass), *Mode Menu*, *Segmented Control/3*, *Section Header*. No raw colours and no detached instances. The builder is `[`../DIW-777/scripts/sections.js`](../DIW-777/scripts/sections.js)`; it takes the section data and adds one row of four frames per section.

## Checked

Looked at *Autonomy and policy* EN·Light (`autonomy-and-policy-en-light.png`) and *Privacy and data* AR·Light (`privacy-and-data-ar-light.png`). The other 30 frames were built by the same script and were not looked at one by one.

## Erase confirmation

Over *Privacy and data*: EN·Light `271:49956`, EN·Dark `271:50046`, AR·Light `271:50136`, AR·Dark `271:50226`. The library *Dialog* with the erase wording. Looked at EN·Light (`erase-confirmation-en-light.png`); the first attempt had kept the dialog's old text in every variant and was corrected, and the Arabic ones were checked by reading their text back, not by eye.

**Corrected:** the note here first called three faults library gaps. That was wrong: the library *Dialog* already has a Destructive type with the typed confirmation, and the frames had used the Confirm type. They now use Destructive: an alert icon, "Type erase to confirm", and a danger-toned button. Looked at AR·Light (`erase-confirmation-destructive-ar-light.png`); the other three were checked by reading their text back.

## Storage

Under *Privacy and data*: EN·Light `286:51552`, EN·Dark `286:51866`, AR·Light `286:52178`, AR·Dark `286:52518`. What Diwan occupies by kind, free space, clean-up with what it frees, and what is never removed. Sizes in Arabic follow the confirmed rule («2.1 غيغابايت»). Looked at AR·Dark (`storage-ar-dark.png`).

## Not done

- **Only the default state of each section.** No hover, focus, error, loading or empty state, and none of the screens a button opens (the passkey list, the theme editor, the shortcut recorder, the device list, the erase confirmation and so on).
- **Long sections are cut off at the foot of the modal**, as they would be before scrolling; no scrolled state is drawn.
- **Example values are made up** (names, dates, sizes, key fingerprints, version numbers). They show the shape, not real data.
- **The rows are not a library part.** The library's *Settings Row* only carries a mode menu; a row with any control should become one part.
- **Arabic** follows the glossary where it has the term; the new wording is a proposal for the owner to confirm and has not been reviewed by a second reader.
