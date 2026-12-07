# Terminal

**Status:** approved in direction by the owner on 11 November 2026; not implemented beyond the read-only run transcript. Community scope. Requirement FR-107. Tasks DIW-860–872, in the [implementation plan](../superpowers/plans/2026-11-11-terminal.md). The open decisions at the end are settled in each task before code.

> **Accepted target, 22 November 2026:** [ADR-0023](../adr/0023-headless-node.md) decides that terminals belong to the runner and keep running when a client closes. That settles the open decision here: closing the app does not end its terminals.

**Scope diagram:** [where a terminal runs](#where-a-terminal-runs) below; the shell runs on the [runner](../architecture/components.md#runner-appsrunner) and travels on the [runner connection](../architecture/lifecycles.md#runner-connection-built).

## Purpose

Diwan has a terminal tab that shows what a run did. The owner asked for more: a terminal they can depend on for any command, in any workspace, project or run, or on the machine that hosts the app, with their own shell and its plugins, and with Arabic text written and shown correctly. It is also one of Diwan's [companion tools](companion-tools.md): it must work by itself, not only inside the platform.

## What the owner decided (11 November 2026)

1. **The terminal is a real, general terminal.** It can be opened anywhere: a workspace, a project, a run's workspace, or the host machine.
2. **It uses the owner's shell as they set it up.** zsh, bash, fish or PowerShell, with their configuration and plugins.
3. **Its frame stays left to right in every language.** When the app is in Arabic the terminal is not mirrored: the prompt starts at the left and columns run left to right, as in every terminal.
4. **Arabic text inside it is fully supported.** The owner can type Arabic, and Arabic output is joined and ordered correctly.
5. **It works standalone.** The same terminal is usable outside the main app.
6. **It follows the theme.** Light in a light theme, dark in a dark one, in every colour-vision and contrast theme. The owner confirmed this on 11 November 2026.
7. **Its font is CaskaydiaCove Nerd Font** (Cascadia Code with the Nerd Fonts symbols), for Latin, Arabic and prompt symbols alike.
8. **The terminal has its own settings**, so the owner controls its theme, font and behaviour.

## What exists today

| | Today |
|---|---|
| Terminal part | Library `86:1064` and `Terminal` in `packages/ui`: a header with a state dot and a status line, and a screen |
| Run transcript | `TerminalView` in `apps/desktop`: xterm.js 6.0.0, input disabled, written from run events with fixed styles, in the app theme (DIW-860); raw agent output stays on the machine ([14](../14-security-and-privacy.md)) |
| A shell the owner types into | Not built. No pseudo-terminal exists in the runner or the desktop app |
| Taking over a run's terminal | Planned in P13 (DIW-713) |
| Arabic in the terminal | The frame is left to right. Arabic letters in the transcript are not joined or reordered by the terminal |
| Theme | The Terminal part and the run transcript take every colour from theme tokens and recolour in place when the theme changes (DIW-860; [what is built](#theme)). The fault the owner reported, a white header on a screen that was always dark, is fixed in the code; the S04 snapshots still show it until they are taken again on a Mac |

## What it adds

### A terminal you can open anywhere

- **Open in:** the current project (its folder), a run's workspace (its worktree, read-only while the agent works; typing needs *Take over*, P13), a machine (the owner's home folder there), and a folder the owner picks.
- **Opened from:** the command palette, a project's menu, the Run view's Terminal tab, a machine's row, and a keyboard shortcut.
- **The panel** pushes the page's content up; it never covers the page's own controls, such as a run's composer. Its top edge is dragged to resize it, and it can take the full height.
- **The panel** is docked at the bottom of whatever page is open; it is not a page of its own (confirmed by the owner on 11 November 2026).
- **Tabs** inside the terminal panel, each named by where it runs (the project, the run or the machine); the shell and folder are in the terminal's header (confirmed by the owner on 11 November 2026). A tab survives closing the panel; it ends when the owner closes it, the shell exits or the machine disconnects.
- **The shell** is the owner's login shell on that machine, started as a login, interactive shell, so their own configuration, prompt and plugins load. Diwan does not edit their configuration files.
- **Shell integration** is optional and added without touching the owner's files: the current folder and command boundaries are reported by the shell, so the tab title, *open here* and "jump to the previous command" work.
- **Ordinary terminal behaviour:** 256 and true colour, resize, scrollback, search, copy and paste, links, and full-screen programs (an editor, a pager).

### Where a terminal runs

```mermaid
flowchart LR
  owner(["Owner"])
  ui["Terminal component<br/>packages/terminal"]
  desktop["Desktop app<br/>or standalone terminal"]
  policy["Policy engine<br/>terminal.open"]
  channel["Runner channel<br/>ADR-0015"]
  pty["Pseudo-terminal<br/>on the runner"]
  shell["Owner's login shell<br/>with their plugins"]
  log[("Activity log<br/>opened, where, closed")]

  owner --> desktop --> ui
  desktop --> policy --> channel --> pty --> shell
  pty -->|"output"| channel -->|"output"| ui
  policy --> log
```

The shell always runs on a runner, including on the Mac that hosts the app, where the embedded runner serves it. The desktop app draws; it never starts a shell itself. This keeps one path, one place to enforce policy, and lets the same terminal reach a remote machine.

### Arabic

The rule has two halves, and both hold at once.

**The frame is left to right, always.** Prompt, columns, line numbers, scrollbar and cursor home do not mirror when the app language is Arabic. The header's status line is the only translated text, and each translated part of it is isolated so it reads right to left inside the left-to-right frame, including a phrase with a Latin word inside it («جهاز Mac هذا»).

**Arabic text is correct.**

| Need | Behaviour |
|---|---|
| Joined letters | Arabic letters take their joined forms. A terminal that draws one cell at a time shows them isolated; that is the main fault today |
| Order | A run of Arabic inside a line reads right to left; Latin, numbers and paths in the same line keep their order. Each line is ordered by the Unicode bidirectional algorithm in a left-to-right paragraph |
| Typing | The Arabic keyboard layout types Arabic; shortcuts work by key position, so Copy is the same key on either layout |
| Cursor and editing | The cursor moves through the text in the order it was typed; the shell's line editor stays in charge of editing |
| Selection, copy, search | Work on the text as typed, never on its visual order. Copied Arabic pastes correctly elsewhere |
| Marks and digits | Vowel marks sit on their letter and take no cell; Arabic-Indic digits and Western digits both display; lam-alef occupies the cells the shell expects |
| Font | One face for everything: CaskaydiaCove Nerd Font. Cascadia Code, which it is built from, has Arabic, so Latin and Arabic share one grid |
| Full-screen programs | An editor or pager shows Arabic file content joined and ordered. A program that does its own ordering can switch the terminal's ordering off |
| Hidden direction characters | Characters that reorder text invisibly are shown as visible marks, so a command cannot be disguised |

How this is built is in the [plan](../superpowers/plans/2026-11-11-terminal.md#the-arabic-approach). Short version: the engine in use, xterm.js, has no bidirectional support (its issue 701 has been open since 2017, and its maintainers point to the freedesktop terminal working group's recommendation for the right design). The plan starts with a measured comparison (DIW-862) before any layer is written.

### Theme

The terminal follows the app theme. Its surface, header, text and the sixteen terminal colours come from theme tokens, with a palette per theme that meets contrast on its own surface. The library part was changed on 11 November 2026.

**Built in DIW-860** (the read-only run transcript; the sixteen-colour palette comes with the real terminal, DIW-866):

| Part | Token |
|---|---|
| Surface, and the xterm.js screen | `bg/surface` |
| Border | `border/default` |
| Header | `bg/subtle` |
| Status line | `text/secondary` |
| Dot | `status/running` when live, `status/idle` when read-only |
| Command lines | `text/accent` |
| Passes | `text/success` |
| Failures | `text/danger` |
| Tool calls | `text/secondary` |
| Other output | `text/primary` |
| Selection | `bg/muted` |

- xterm.js cannot read CSS variables, so `terminalTheme` (`apps/desktop/src/renderer/terminal-theme.ts`) reads each token's value from the page and gives xterm.js a theme. It is built again when the OS appearance or contrast setting changes, or when an attribute of the root element changes (`data-theme`, an accent, an inline token). The buffer is not touched, so the content stays.
- A token with no value falls back to the text colour, never to a fixed one. The terminal colours the transcript does not write also take the text colour.
- Tool-call lines were faint text (SGR 2), which xterm.js draws at half opacity: 3.4:1 on the light surface. They are now bright black (SGR 90), mapped to `text/secondary`.
- A test computes the contrast of every style the transcript writes against the surface, in every theme the tokens define, and requires 4.5:1. The colour-vision and high-contrast themes are not in `packages/tokens` yet; the test reads the list of themes from the tokens, so it covers them once they are.

### Font

The default is **CaskaydiaCove Nerd Font**: Cascadia Code patched with the Nerd Fonts symbol set that shell prompts and plugins use. One face covers Latin, Arabic and the prompt symbols, so the grid is the same for all three. The code font (IBM Plex Mono unless changed, [12 §3](../12-design-system-and-brand.md#3-typography)) stays the font everywhere else in the app.

Settings offers the eleven Nerd Font Mono families of the Figma *Font options* collection (BlexMono, AnnotationM, AdwaitaMono, CaskaydiaCove, CaskaydiaMono, CodeNewRoman, ComicShannsMono, DaddyTimeMono, FiraCode, MesloLGS, SauceCodePro). None is bundled: the terminal uses the one installed on the Mac, and when it is missing falls back to a bundled face with the same letterforms (Cascadia Mono for the two Caskaydia families, Fira Code, Source Code Pro) or to IBM Plex Mono. xterm.js measures its cell once per font, so `TerminalView` waits for the chosen font to load before it gives it to xterm.js.

In the design tool the stand-in is Cascadia Code, which is the same letterforms without the added symbols; its Arabic was seen joined and aligned there on 11 November 2026. Still to confirm before it ships (DIW-862): that the patched face keeps the Arabic glyphs, its licence terms for bundling, and its file size. Bundling it is an asset the task that adds it must justify.

### Settings

A **Terminal** section in Settings, under *You*, after Keyboard. It is a preference of this device.

| Group | Setting | Default |
|---|---|---|
| Appearance | Theme: follow the app, or a theme for the terminal alone | Follow the app |
| | Font | CaskaydiaCove Nerd Font |
| | Font size | 13 |
| | Ligatures | Off |
| | Cursor: bar, block or line | Bar |
| Shell | Shell | The login shell |
| | Start in | The project's folder |
| | Shell integration | On |
| Text | Arabic and right-to-left text | On |
| | Show hidden direction characters | On |
| | Scrollback | 10,000 lines |
| Copy and paste | Ask before pasting several lines | On |
| | Copy when you select | Off |
| | Let programs write to the clipboard | Off |
| | Reset terminal settings | — |

Rules: a font the owner picks must be monospace; one that is not is refused with an error line under the Font row and the font is left unchanged. If the chosen face lacks a character the default face fills in. Diwan's own lines in a terminal (starting, ended) are in the app language; what programs print is never translated. A theme picked for the terminal alone is one of the app's themes; a custom terminal palette is not in the first version. Turning *Arabic and right-to-left text* off shows the text as the engine draws it, for a program that does its own ordering. The frame's direction is not a setting: it is always left to right.

## Domain and contracts

Additive; names are settled in DIW-864.

- **`TerminalSession`**: where it runs (machine, folder, optional run), the shell, size, state (starting, open, ended), who opened it and when.
- **Runner channel messages:** open, input, output, resize, close, ended (with the exit status).
- **Policy action `terminal.open`** with the place as its subject. A terminal on a run's workspace while the agent works is *Take over* and belongs to P13.
- **Events:** `terminal.opened`, `terminal.closed`. The contents are not events and are not stored on the server.

## Security

- **A terminal is the owner's own power on that machine.** Opening one is a policy decision and is written to the activity log: who, where, when. What is typed and shown is not recorded.
- **Output is untrusted.** Clipboard writes by escape sequence are off by default, a link asks before opening, the window title cannot leave the tab, and a paste of several lines is shown before it runs.
- **Run transcripts keep today's rule:** only fixed styles are written; an agent's text cannot move the cursor or hide lines ([14](../14-security-and-privacy.md)).
- **No secrets by default.** A terminal gets the owner's own environment on that machine. Diwan's injected run secrets are not added to it.
- **Remote machines:** input and output travel on the authenticated runner channel only.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The machine disconnects | The tab says so and keeps its scrollback; it reconnects to the same shell if the runner still has it, otherwise offers a new one |
| The shell cannot start | The tab shows the shell, the folder and the error; nothing is retried silently |
| The owner's configuration is slow or broken | The shell still starts; a "start without your configuration" action is offered |
| Policy refuses | The tab is not opened and the refusal names the rule |
| A font lacks a character | The next face in the list is used; the grid does not shift |
| Output arrives faster than it can be drawn | Drawing is throttled; nothing is dropped from scrollback up to its limit |

## Acceptance evidence

- A terminal opens in a project, in a run's workspace and on a second machine, each with the owner's shell, prompt and plugins.
- With the app in Arabic, the terminal's frame is left to right and its header reads right to left.
- Every case in the Arabic fixture set displays joined and ordered, and copies back identical to what was typed.
- An Arabic file name is listed, completed with Tab, opened in an editor, edited and saved.
- The terminal is legible in every theme; no fixed colour remains.
- An escape sequence in program output cannot write the clipboard or open a link without the owner.
- The same terminal starts by itself, outside the main app.

## Open decisions

1. **How Arabic ordering and joining are done.** Proposed: a display layer over xterm.js, chosen from the measured comparison in DIW-862; a different engine only if the comparison shows the layer cannot meet the fixture set.
2. **The monospace Arabic face.** Decided by the owner on 11 November 2026: CaskaydiaCove Nerd Font. DIW-862 confirms its Arabic coverage after patching, and its licence, before it is bundled.
3. **Policy default for `terminal.open`.** Proposed: Auto on the owner's own machine, Ask on another machine.
4. **Whether sessions outlive the app.** Proposed: no in the first version; closing the app ends its terminals.
5. **Windows.** Proposed: PowerShell through ConPTY when the Windows runner exists; not before.
6. **How the standalone terminal is packaged.** Decided in the companion tools decision record (DIW-861).
