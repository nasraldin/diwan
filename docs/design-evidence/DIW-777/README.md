# DIW-777 · Settings sections under You

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`, below the modal rows of DIW-776. Each frame is the Settings modal with one section selected and that section's settings, written from [settings](../../platform/settings.md).

| Section | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Account | `223:21528` | `223:21843` | `223:22151` | `223:22466` |
| Sign-in and security | `223:22774` | `223:23097` | `223:23420` | `223:23743` |
| Appearance | `223:24066` | `223:24420` | `223:24774` | `223:25128` |
| Language | `223:25482` | `223:25756` | `223:26030` | `223:26304` |
| Keyboard | `224:24385` | `224:24683` | `224:24975` | `224:25273` |
| Assistant | `224:25565` | `224:25865` | `224:26165` | `224:26465` |
| Notifications | `224:26765` | `224:27068` | `224:27371` | `224:27674` |
| Notch | `224:27977` | `224:28248` | `224:28519` | `224:28790` |
| Preview features | `224:29061` | `224:29317` | `224:29573` | `224:29829` |

*Appearance* here is the new content (mode, theme, accent, your own theme, text, code, accessibility); the first modal row of DIW-776 still shows the old one.

## Parts and method

Rows are auto-layout frames (label, description, control) inside a group with the library's group fill, hairline and radius; the label and description reuse the text styles of the existing settings rows. Controls are library instances: *Toggle*, *Select*, *Capsule Button* (Glass), *Mode Menu*, *Segmented Control/3*, *Section Header*. No raw colours and no detached instances. The builder is ``scripts/sections.js``; it takes the section data and adds one row of four frames per section.

## Checked

Looked at *Sign-in and security* EN·Light (`sign-in-and-security-en-light.png`) and *Appearance* AR·Dark (`appearance-ar-dark.png`): the right section is selected, controls sit on the trailing side, Arabic is mirrored. The other 34 frames were built by the same script and were not looked at one by one.

## Sub-screens

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Passkeys: each with when it was added and last used, rename, remove, add; why the last one cannot be removed | `271:47844` | `271:48144` | `271:48442` | `271:48669` |
| Devices and sessions: this device, others with platform, first sign-in, last active and address, a stale one, sign out everywhere else | `271:48894` | `271:49196` | `271:49498` | `271:49727` |

Built from *Settings Control Row*. Looked at Devices (EN·Light) and Passkeys (AR·Light). Each has a back button at the leading edge of the close row (`passkeys-back-en-light.png`); in Arabic it sits on the right and points right.

## More sub-screens

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Security history: a filter, export, events by day (sign-ins and a failure, lock and unlock, a new device, a machine added) | `286:50438` | `286:50755` | `286:51068` | `286:51312` |
| Change a shortcut: the current and the new keys, a conflict named before saving, turn off, reset, system-reserved keys refused | `286:52854` | `286:53170` | `286:53486` | `286:53826` |

Looked at Change a shortcut (EN·Light, `change-shortcut-en-light.png`). Security history was not looked at. Each has the back button; a check confirmed its arrow points left in English and right in Arabic on all twenty sub-screen frames.

## Not done

- **Only the default state of each section.** No hover, focus, error, loading or empty state, and none of the screens a button opens (the passkey list, the theme editor, the shortcut recorder, the device list, the erase confirmation and so on).
- **Long sections are cut off at the foot of the modal**, as they would be before scrolling; no scrolled state is drawn.
- **Example values are made up** (names, dates, sizes, key fingerprints, version numbers). They show the shape, not real data.
- **The rows are not a library part.** The library's *Settings Row* only carries a mode menu; a row with any control should become one part.
- **Arabic** follows the glossary where it has the term; the new wording is a proposal for the owner to confirm and has not been reviewed by a second reader.
