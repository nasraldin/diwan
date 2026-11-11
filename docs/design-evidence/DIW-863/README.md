# DIW-863 · Terminal (theme fix and audit)

Done on 11 November 2026 through the official Figma MCP. This is the first part of DIW-863; the terminal panel, its tabs and its Arabic examples are not drawn yet.

## The fault

The owner reported a white header on the dark terminal. In the library's Terminal part (`86:1064`) the header and the *Take over* button were bound to the primitive `white` at full opacity, the screen to `ink/950`, and seven text colours were fixed values. The part ignored the theme. The built component has the matching fault: its screen is always dark and its header uses the theme's surface colour ([terminal › what exists today](../../platform/terminal.md#what-exists-today)).

## The fix (library; needs one publish)

Every colour of the part is now a theme token: surface `bg/surface`, border `border/default`, header `bg/subtle`, status `text/secondary`, dot `status/running` (Live) or `status/idle` (Read-only), *Take over* `bg/muted` with `text/primary`, commands `text/accent`, passes `text/success`, failures `text/danger`, other output `text/primary`. Checked by eye in Light and Dark ([image](terminal-light-dark.png)). The colour-vision and high-contrast themes were not looked at; they use the same tokens.

The Desktop App file uses this part from the library (12 instances on page 04), so it follows after the publish. The built component follows in DIW-860.

## Audit: does anything else ignore the theme?

Run by script on 11 November 2026 over fills and strokes that are fixed values or bound to a primitive.

| File | Result |
|---|---|
| Design System | After the fix, none in product parts. Left on purpose: brand marks (each has a Light and a Dark appearance), the QR block (black on white so it scans), the window controls in the Sidebar, the Diwan avatar gradient, and the iOS system surfaces (always dark) |
| Desktop App | None in the screens. Fixed colours exist only on the Cover and the Explorations page (early sketches, not product screens), and as black fade masks and scrims, which are the same in both themes. No brand mark has the wrong appearance for its frame |
| Notch | Every screen exists in Light and Dark. The fixed colours counted are the character artwork, glows and the notch's black shell, which the [specification](../../22-diwan-notch.md#brand-and-materials) fixes on purpose. Not looked at frame by frame |

The script counts bindings; it cannot tell whether a token was the right choice. That still needs eyes on each screen.

## Arabic text in a left-to-right frame

Desktop App › 04 · Agents & Runs, section `101:53202`, a new last row *S04 · Run · Terminal · Arabic text*: EN·Light `299:22662`, EN·Dark `299:22893`, AR·Light `299:23124`, AR·Dark `299:23355`. The terminal lists a folder with Arabic file names, shows a log with an Arabic commit message beside an English one, and echoes an Arabic sentence with a number. Every line starts at the left, in both app languages; the Arabic runs are joined and read right to left; the header's status line is the only part that follows the app language.

Looked at EN·Dark, AR·Light and AR·Dark ([image](terminal-arabic-ar-dark.png)). One fault was found and fixed: the lines had kept the colours of the lines they replaced, so a file listing was green and a commit was red ([before](terminal-arabic-ar-light-before-colour-fix.png)); commands are now in the accent colour and output in the text colour.

How it is drawn, and what that does not prove: each output line begins with an invisible left-to-right mark so the design tool orders it as a terminal would, and Arabic uses Readex Pro because Geist Mono has no Arabic. Readex Pro is not monospace, so the columns here are not a real grid. Choosing the monospace Arabic face is still owed, with the panel, tabs and the other states in the plan.

## Font and settings (owner decisions, 11 November 2026)

The owner chose **CaskaydiaCove Nerd Font** for the terminal, confirmed that it follows the theme, and asked for terminal settings.

- **Font.** The design tool does not have the patched face, so **Cascadia Code** stands in: the same letterforms without the added symbols. The library Terminal part and the four Arabic frames now use it. Its Arabic is joined and sits on the same grid as the Latin ([image](terminal-arabic-cascadia-ar-light.png)); this replaces the earlier note that the columns were not a real grid. The library change needs one publish.
- **Settings › Terminal**, a new section after Keyboard, two screens in the Settings section `113:188`:

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Terminal: appearance (theme, font, size, ligatures, cursor) and shell (shell, start in, shell integration) | `305:56331` | `305:56700` | `305:57059` | `305:57460` |
| Terminal · Text and safety: Arabic and right-to-left text, hidden direction characters, scrollback, copy and paste rules, reset | `305:57849` | `305:58181` | `305:58511` | `305:58867` |

Looked at the first in EN·Light and the second in AR·Dark ([1](settings-terminal-en-light.png), [2](settings-terminal-text-ar-dark.png)).

- **The section list.** A *Terminal* item with its icon was added after Keyboard in all 157 existing Settings frames. Eighteen items no longer fitted the list's padding, so the top padding was trimmed (to 12 px, and to 8 px top and bottom in the 83 frames whose title and search are 2 px taller). No list overflows now. The two heights of title and search across frames are an older inconsistency that was not unified.

Not drawn: the open menus (theme, font, shell), the font refused for not being monospace, the reset confirmation.

## The canvas was arranged (11 November 2026)

The owner reported boards lying on top of each other. Cause: sections had been grown as rows were added, without moving the section below, and one row was placed 120 px under another.

| File | Found | Done |
|---|---|---|
| Desktop App | Sections overlapping on four pages (New project, Agents & Runs, Settings, Lifecycle); on Home the *Account menu* row overlapped the *Collapsed hover* row; on Board the *List* row lay outside its section | Sections stacked 400 px apart; the Home rows separated; the Board section grown. A re-count finds no overlap and nothing outside its section on any page |
| Design System | On Foundations, twenty empty, invisible 100 × 100 frames named *Sample* stacked on the Foundations board | Moved into a labelled grid beside the board. They hold nothing; deleting them is the owner's call |
| Notch | Nothing | — |

The Buttons page's background rectangle and the aurora shapes inside screen mock-ups overlap their content on purpose and were left.

