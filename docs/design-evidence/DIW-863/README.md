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

Sub-screens, in the same section:

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Theme menu: follow the app, light, dark, high contrast, red–green, blue–yellow | `312:59041` | `312:59412` | `312:59777` | `312:60071` |
| Font menu: the default, three other monospace faces, *Choose a font…* | `312:60359` | `312:60714` | `312:61069` | `312:61347` |
| Shell menu: the login shell, bash, fish, *Choose a program…* | `312:61625` | `312:61947` | `312:62269` | `312:62514` |
| Font refused: an error line under the Font row; the font is unchanged | `312:62759` | `312:63024` | `312:63287` | `312:63475` |
| Reset confirmation | `312:63661` | `312:63927` | `312:64192` | `312:64381` |

Looked at the theme menu (EN·Light), the font menu (AR·Light), the shell menu (EN·Light, [image](settings-shell-menu-en-light.png)) and the font refusal (AR·Dark, then AR·Light after its fix, [image](settings-font-refused-ar-light.png)). The reset confirmation was not looked at. Three faults were found and fixed:

- **Menu items were not aligned:** the selected item had a check gutter and the others did not. Every item now has the gutter, with the check hidden on the unselected ones.
- **The select did not look open:** each select that owns an open menu now uses its *Open* state.
- **The font refusal was a banner** that pushed the last row past the modal's edge. It is now an error line under the Font row, in the danger colour, which is also where the owner is looking.

The menus are local frames built from Menu Items. The font names in the menu other than the default are examples.

## The terminal panel

Desktop App › 04 · Agents & Runs, a new section **S25 · Terminal panel** `308:23636`. The panel is docked at the bottom of the content area, here over the Board, and keeps the sidebar and toolbar in place.

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Panel: three tabs named by where they run, new terminal, close; a shell in the project with Arabic file names and an Arabic commit message | `308:23637` | `308:23776` | `308:23911` | `308:24049` |
| New terminal menu: in this project, in a run's workspace, on a machine, choose a folder | `308:24184` | `308:24363` | `308:24539` | `308:24718` |
| Disconnected: the machine's tab selected, a notice that the screen is kept and the shell is rejoined if it still runs, *New terminal* | `308:24894` | `308:25041` | `308:25186` | `308:25333` |
| Ended: the shell exited with a status; the screen is kept; *Start again* | `309:28755` | `309:28884` | `309:29011` | `309:29140` |
| Refused by policy: not opened, with the rule named; *Ask for approval* | `309:29267` | `309:29398` | `309:29528` | `309:29659` |
| Paste several lines: a confirmation that lists the lines | `309:29789` | `309:29906` | `309:30022` | `309:30139` |
| Hidden direction characters: the character shown as a mark in the file name, with a warning | `309:30255` | `309:30369` | `309:30483` | `309:30597` |
| Starting: the shell and folder being started | `311:35587` | `311:35690` | `311:35793` | `311:35896` |
| Open a link: a confirmation that shows the address and says it came from a program | `311:35999` | `311:36116` | `311:36232` | `311:36349` |
| Full height: the panel over the whole content area | `311:36465` | `311:36568` | `311:36671` | `311:36774` |
| Resizing: the panel taller, its top edge and handle in the focus colour | `315:40674` | `315:40765` | `315:40856` | `315:40947` |
| Under the Run view: the run's own read-only Terminal tab above, the panel below with the run-workspace tab selected, read-only while the agent works, with *Take over* | `315:41038` | `315:41317` | `315:41596` | `315:41875` |

Looked at the menu in EN·Light and the disconnected state in AR·Dark ([1](panel-new-terminal-menu-en-light.png), [2](panel-disconnected-ar-dark.png)). In Arabic the tabs start from the right and close sits at the left, while the terminal itself stays left to right.

Confirmed by the owner on 11 November 2026: the panel is docked at the bottom of whatever page is open, not a page of its own; a tab is named by its place (project, run, machine), with the shell and folder in the terminal's header.

Of the four later states, *Ended* was looked at in EN·Light, *Hidden direction characters* in AR·Light and *Paste several lines* in AR·Dark ([1](panel-ended-en-light.png), [2](panel-hidden-characters-ar-light.png), [3](panel-paste-ar-dark.png)); *Refused by policy* was not looked at. One fault was found and fixed in all Arabic frames of the section: the header's Arabic phrase «جهاز Mac هذا» has a Latin word inside it, and in the left-to-right header its words came out in the wrong order; each Arabic part of the header is now isolated so it reads as one phrase. The built header must do the same (the specification already requires the status line to be isolated).

Checked later the same day, with what was found and fixed:

- *Refused by policy* (AR·Light) had a large empty panel under its notice ([before](panel-refused-ar-light-before.png)); the panel now hugs the notice in all four frames.
- The Arabic headers were looked at again after the isolation fix (AR·Dark): «جهاز Mac هذا» reads correctly.
- *Starting* (AR·Light): Diwan's own "starting" line was in English inside the Arabic app; it is Arabic now. Program output stays as the program wrote it; only Diwan's own lines are translated.
- *Open a link* (EN·Light) and *Full height* (EN·Dark, [image](panel-full-height-en-dark.png)) were looked at and left as drawn.

A second pass on 11 November 2026 looked at frames that had not been seen: the reset confirmation (AR·Light), *Text and safety* (EN·Light), *Refused by policy* (EN·Dark), *Ended* (AR·Dark) and the theme menu (AR·Dark). Nothing was wrong in them. *Resizing* was looked at in EN·Light ([image](panel-resizing-en-light.png)) and *Under the Run view* in AR·Light, where one fault was found and fixed in all four frames: the *Take over* button was still hidden in the run-workspace tab's header ([before](panel-under-run-ar-light-before-take-over.png)). The result of that fix was not looked at again.

In *Under the Run view* the run's composer is hidden, because a static frame cannot show the content being pushed up by the docked panel; the built panel must push the page content up, not cover the composer.

Still not looked at, one by one: the other variants of each screen. The tab bar and the menu are local frames built from library parts, not a library part of their own.

## The canvas was arranged (11 November 2026)

The owner reported boards lying on top of each other. Cause: sections had been grown as rows were added, without moving the section below, and one row was placed 120 px under another.

| File | Found | Done |
|---|---|---|
| Desktop App | Sections overlapping on four pages (New project, Agents & Runs, Settings, Lifecycle); on Home the *Account menu* row overlapped the *Collapsed hover* row; on Board the *List* row lay outside its section | Sections stacked 400 px apart; the Home rows separated; the Board section grown. A re-count finds no overlap and nothing outside its section on any page |
| Design System | On Foundations, twenty empty, invisible 100 × 100 frames named *Sample* stacked on the Foundations board | Moved into a labelled grid beside the board. They hold nothing; deleting them is the owner's call |
| Notch | Nothing | — |

The Buttons page's background rectangle and the aurora shapes inside screen mock-ups overlap their content on purpose and were left.

