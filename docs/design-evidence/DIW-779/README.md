# DIW-779 · Built-in themes and accents (design tokens in Figma)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`). Written from [settings › Appearance](../../platform/settings.md#appearance). **Not published:** the owner publishes the library for other files to receive it.

## What was added

- **Six theme modes on the Color collection**, beside Light and Dark: *High contrast*, *Red–green* and *Blue–yellow*, each in light and dark. Every token a theme does not change keeps the Light or Dark value. The values are in [`theme-tokens.json`](theme-tokens.json).
- **An Accent collection** (`VariableCollectionId:326:14`) with six presets as modes: Indigo (the default, unchanged), Blue, Green, Amber, Rose, Violet. Nine tokens that pointed at the indigo primitives (`bg/accent`, `bg/accent-hover`, `bg/accent-subtle`, `text/accent`, `icon/accent`, `icon/accent-hover`, `border/focus`, `border/accent`, `chat/bubble-you`) now point at `accent/*`. With Indigo selected nothing changes.
- **A Themes page** (`326:40438`) with one specimen per theme mode and per accent, light and dark, built from library parts: `themes-and-accents.png`.

## Checks

Computed by the scripts in `scripts/` (sRGB contrast by the WCAG formula; colour-vision simulation with the Machado, Oliveira and Fernandes matrices at full severity; difference as CIE76 ΔE). `cvd.py` holds the functions, `cvd3.py` tunes each status colour inside its own hue range, `tokens.py` derives the remaining tokens and prints the checks.

**Status colours: the smallest difference between any two of the six statuses.** A larger number is easier to tell apart; under 10 two colours are hard to tell apart.

| Palette | Typical vision | Protanopia | Deuteranopia | Tritanopia | Lowest contrast on its backgrounds |
|---|---|---|---|---|---|
| Today's Light | 24.1 | 11.5 | 8.9 | 18.1 | 3.2 |
| Today's Dark | 20.6 | 10.9 | 5.4 | 10.9 | 4.07 |
| Red–green · Light | 34.7 | 29.8 | 27.7 | 18.7 | 3.0 |
| Red–green · Dark | 39.7 | 22.9 | 23.1 | 23.4 | 3.25 |
| Blue–yellow · Light | 23.9 | 5.5 | 14.9 | 23.3 | 3.92 |
| Blue–yellow · Dark | 25.7 | 15.3 | 6.4 | 23.8 | 3.23 |

So today's palette leaves two statuses almost alike for red–green colour-blindness (5.4 in Dark), and the Red–green theme raises the worst pair to 22.9 or more. Each colour-vision theme is tuned for its own condition; the Blue–yellow theme is **not** suitable for red–green colour-blindness, and the table shows it.

**Text:** status text is at least 4.5:1 on its surfaces in every theme (4.54 to 11.29). **High contrast:** secondary text 14.4:1 and tertiary 9.9:1 on white, 11.8:1 and 9.8:1 on the dark surface; status colours at least 4.5:1 in light and 7:1 in dark. **Accents:** every preset has white on the fill at 5.0:1 or more, accent text on white at 8.2:1, and the focus ring at 6:1 or more, because each ramp was generated to match the luminance of the indigo ramp step by step.

## Looked at

The whole Themes page once (`themes-and-accents.png`). It showed one defect: in High contrast · Dark the "off" toggle was nearly white and read as on. `border/strong` was softened in both High contrast modes; the page was **not** looked at again after that fix.

## Limits: what these checks do not show

- **No person with a colour-vision deficiency has looked at these.** A simulation is a model. The themes are proposals until they are tried by the people they are for.
- Some colours are plain: "needs you" in Red–green · Light is an olive brown, chosen for separation, not beauty.
- The check covers the six status colours against each other and against the surfaces. It does not cover every pair in the product (charts with many series, tile colours, diffs).
- Status must never rest on colour alone; the badges also carry an icon and a word. That rule is unchanged.
- The new modes hold plain colour values, not aliases to primitives. They should move to named primitives when the values are settled.
- The specification says a **custom** theme cannot change status colours. The built-in colour-vision themes do change them: that is their purpose.

## After the library was published

The owner published the library. In the Desktop App file a new section **Theme trials (DIW-779)** `247:35124` on page 06 holds 16 whole screens: the Board in each of the six new theme modes (`247:35125`, `247:35197`, `247:35269`, `247:35341`, `247:35413`, `247:35485`) and Home in the five other accents, light (`247:35557` … `247:35873`) and dark (`247:35952` … `247:36268`).

**They show the themes now, by a workaround.** After the owner accepted the update, the file's layers were still bound to the earlier copy of the Color collection (two modes). In the 16 trial frames every colour-bound fill and stroke was rebound to the published variable of the same key (315 layers per Board frame, 227 per Home frame, none failed), and each frame's mode was set on the published collection. Looked at: the whole section (`theme-trials-overview.png`), Red–green · Light and High contrast · Dark (`board-high-contrast-dark.png`) close up.

**The whole Desktop App file now uses the published colour variables.** After the owner accepted the update a second time, about nine in ten colour bindings had moved by themselves; the rest (fills set directly on instances) still pointed at the earlier copy. Those were rebound page by page to the published variable of the same key: about 21,000 bindings on 14 pages, none failed (the first-run page needed none). A recount of every fill and stroke in one frame on each of six pages found none left on the earlier copy. No Arabic text was lost this time.

Two screens that were never touched by the workaround prove it: setting only the mode on a copy of the Run screen (Red–green · Dark, `253:207617`, `run-red-green-dark.png`) and of an Arabic Settings frame (Blue–yellow · Light, `253:207713`, `settings-ar-blue-yellow-light.png`) themes them fully. Both were looked at.

### Tile colours follow the colour-vision themes (owner asked for a recommendation; applied)

Seen in the Run trial: the tile behind the "ran tests" step stayed green. Tiles say what kind of step something is, and today's seven tile colours are harder to tell apart than the status colours were: their closest pair differs by 4.9 (Light) and 3.3 (Dark) under deuteranopia. The two colour-vision themes now set their own tile values ([`tile-tokens.json`](tile-tokens.json), `scripts/tiles.py`): the closest pair is 27.5 or more under protanopia and deuteranopia in Red–green, and 29.6 or more under tritanopia in Blue–yellow. In the library, **not published yet**.

**The first dark values were wrong and were replaced.** After publishing, the Run trial in Red–green · Dark showed the blue and red tiles almost invisible on the dark surface (`run-red-green-dark-tiles-too-dark.png`): the search had checked them against the white icon only. The dark values were recomputed with at least 3 : 1 against the dark surfaces as well ([`tile-tokens-dark.json`](tile-tokens-dark.json), `scripts/tiles2.py`; these replace the dark entries in `tile-tokens.json`). The closest pair is now 23.2 under protanopia and 23.8 under deuteranopia in Red–green · Dark, and 22.1 under tritanopia in Blue–yellow · Dark. In the library, **not published since**, and not yet seen on a screen. The light values were not looked at on a screen either.

**Then seen on screens.** After the next publish the dark values were looked at on the Run screen in Red–green · Dark: every tile is clearly visible (`run-red-green-dark-tiles-fixed.png`). Three more Run trials were added (`265:47082`, `265:47178`, `265:47274`). The light ones showed a second problem: several light tiles were near-black and looked alike at a glance (`run-blue-yellow-light-tiles-too-dark.png`). The light values were recomputed with a brightness floor ([`tile-tokens-light.json`](tile-tokens-light.json), `scripts/tiles3.py`): closest pair 27.6 and 26.5 under protanopia and deuteranopia in Red–green · Light, 20.7 under tritanopia in Blue–yellow · Light. After the next publish they were looked at on the Run screen in Blue–yellow · Light (`run-blue-yellow-light-tiles-fixed.png`) and Red–green · Light: the tiles are distinct and none is near-black. The final tile values are the two files `tile-tokens-light.json` and `tile-tokens-dark.json`; `tile-tokens.json` is the superseded first attempt.

Two things this found and did not fix: several of these values are very dark (blue and red in Red–green), chosen for separation; and **today's default tiles have a white icon at 2.25–2.47 : 1**, below the 3 : 1 expected of an icon that carries meaning. That is in the default theme and is a separate decision.

### What the first whole-screen trial changed

On the Board in Red–green · Light the *needs you* colour (an olive brown chosen by the search) made the most urgent card look muted (`board-red-green-light-before-amber.png`). It is now a darker amber-brown, `#804d00`, with a warm subtle background. The cost: its smallest difference from another status under protanopia falls from 29.8 to 14.2 (`scripts/cvd4.py`), still above today's 11.5. The library was published again and the published value is now `#804d00`; the Red–green · Light Board trial was not looked at again after that.

## Theme and accent pickers

Page 06, section `113:188`, two rows at the end, in the Settings modal under Appearance:

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Themes and accent: four theme cards (each drawn in its own theme, with its status colours), six accent swatches, mode, "Your own theme" | `255:40578` | `255:40774` | `255:40965` | `255:41161` |
| Red–green and Green chosen, and applied to the whole frame | `255:41352` | `255:41543` | `255:41734` | `255:41925` |

Each card and swatch carries its theme or accent as a variable mode, so it shows the real values and follows any later change to them. Looked at EN·Light (`pickers-en-light.png`) and the applied state in AR·Dark (`pickers-applied-ar-dark.png`).

Owed here: the cards and swatches are built in place (a **Theme Card** and an **Accent Swatch** part would replace them); focus, hover and keyboard states; the mode control is shown as a value, not the three-way switch; the custom theme editor (DIW-814) is not drawn.

## Not done: still owed by DIW-779

- The same tokens in code (`packages/tokens`, its Swift output and the theme tests): this task changed Figma only.
- The custom theme editor (DIW-814).
- The syntax themes for code and diffs.
- Trying each theme on whole screens, not only on the specimen.
