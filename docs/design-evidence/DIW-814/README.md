# DIW-814 · Custom theme editor (first state)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`, last row. Written from [settings › Appearance](../../platform/settings.md#appearance).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Theme editor over the Appearance section | `259:45370` | `259:45664` | `259:45949` | `259:46244` |

**Shows:** the theme to start from and its name; the six editable colours, each with its value and, where it applies, its contrast; one pair below the recommended contrast, named in words and in the warning tone; the statement that status colours and the focus ring are not part of a theme; Import, Export, Cancel, Save. Beside it a live preview: a conversation, secondary text, a diff, status badges, a focused field and a button.

**How the preview is drawn:** it is the Diwan theme with the Violet accent, standing in for a custom theme. A design file cannot hold an arbitrary custom theme, so the hex values in the list are examples and do not drive the preview.

**Checked:** looked at EN·Light and AR·Dark (`theme-editor-en-light.png`, `theme-editor-ar-dark.png`). The dark frames then got dark example values beside their swatches; not looked at again.

## Not done: still owed by DIW-814

- **Light and dark.** A theme holds colours for both; the editor needs a switch between them. Not drawn.
- The colour picker itself (opening a colour), a custom accent, and choosing which built-in theme to start from.
- Import: an invalid file, a file with code in it (refused); export done.
- A saved custom theme in the theme picker, marked "below recommended contrast"; rename and delete.
- The editor is built in place; when the library is published it should use *Sheet*.
