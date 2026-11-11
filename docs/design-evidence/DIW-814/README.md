# DIW-814 · Custom theme editor (first state)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`, last row. Written from [settings › Appearance](../../platform/settings.md#appearance).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Theme editor over the Appearance section | `259:45370` | `259:45664` | `259:45949` | `259:46244` |

**Shows:** the theme to start from and its name; the six editable colours, each with its value and, where it applies, its contrast; one pair below the recommended contrast, named in words and in the warning tone; the statement that status colours and the focus ring are not part of a theme; Import, Export, Cancel, Save. Beside it a live preview: a conversation, secondary text, a diff, status badges, a focused field and a button.

**How the preview is drawn:** it is the Diwan theme with the Violet accent, standing in for a custom theme. A design file cannot hold an arbitrary custom theme, so the hex values in the list are examples and do not drive the preview.

**Checked:** looked at EN·Light and AR·Dark (`theme-editor-en-light.png`, `theme-editor-ar-dark.png`). The dark frames then got dark example values beside their swatches; not looked at again.

## Three more states (11 November 2026)

In the Settings section `113:188`:

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Editor, dark side: a Light/Dark switch above the colours; the colours, their contrast figures and the preview are the theme's dark side | `317:63520` | `317:63717` | `317:63914` | `317:64114` |
| Editor, colour picker: open on the Accent row, with the saturation square, hue, the hex value and the contrast with white text | `319:65777` | `319:66205` | `319:66632` | `319:67083` |
| Appearance with the owner's saved theme as a fifth card, selected; the picker wraps to a second line | `317:64314` | `317:64629` | `317:64944` | `317:65182` |

Looked at the dark side in EN·Light and, after its fix, AR·Dark ([image](editor-dark-side-ar-dark.png)); the picker in AR·Light ([image](editor-colour-picker-ar-light.png)); the saved theme in AR·Light ([image](own-theme-in-picker-ar-light.png)).

Found and fixed:

- **A contrast figure I had invented.** The dark side first showed a lighter accent with "6.9 : 1 with white text"; computed, that pair is 3.3 : 1. The accent now stays `#6B2CF8` (6.3 : 1 with white), and the text and secondary text figures are computed from the values shown (16.0 and 6.8 on the surface).
- **The fifth card overflowed** the picker; the picker now wraps, starting from the right in Arabic.

Limits: the preview's dark side comes from the built-in Dark mode, not from the six values listed, so it shows how the switch behaves, not this exact theme. The saved theme's card shows the default theme's colours, because the Theme Card part cannot take custom colours. The colour picker is a local frame with fixed gradients (a colour picker's own colours cannot follow the theme).

## Not done: still owed by DIW-814

- A custom accent, and the open *Start from* menu.
- A Theme Card that shows a custom theme's own colours (needs a library change).
- Import: an invalid file, a file with code in it (refused); export done.
- The saved theme marked "below recommended contrast"; rename and delete.
- The editor is built in place; when the library is published it should use *Sheet*.
