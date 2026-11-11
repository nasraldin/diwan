# DIW-860 · The terminal follows the theme

Built on 11 November 2026. The design is the library Terminal part (`86:1064`) as changed in [DIW-863](../DIW-863/README.md); what is built is in [terminal › theme](../../platform/terminal.md#theme).

## Acceptance cases

| Case | Evidence |
|---|---|
| light_theme | `packages/ui/src/styles.test.ts` › "colours the Terminal from theme tokens, as the library part does"; `terminal-theme.test.ts` › "takes every colour from the theme it is given"; [EN light](terminal.en.light.jpg), [AR light](terminal.ar.light.jpg) |
| dark_theme | The same two tests; [EN dark](terminal.en.dark.jpg), [AR dark](terminal.ar.dark.jpg). Two things differ from before on purpose, both from the library part: the header is `bg/subtle`, and the live dot is `status/running`, not green |
| theme_switch | `terminal-theme.test.ts` › "theme changes" (two tests); `apps/desktop/e2e/shell.e2e.test.ts` › the DIW-860 block before the `s04-run-terminal` snapshots (macOS only, **not run here**); checked by hand in Chromium, below |
| every_theme | `terminal-theme.test.ts` reads the list of themes from `packages/tokens`. That list is Light and Dark today: the colour-vision and high-contrast themes are not in the tokens yet, so they are **not** checked. They are covered without a change once they are added |
| contrast | `terminal-theme.test.ts` › "contrast in the light theme" and "contrast in the dark theme" (five styles each), and "checks every style the transcript writes" |

## Contrast on the terminal surface

Computed from `packages/tokens` (WCAG 2.2 relative luminance). The test requires 4.5:1.

| The transcript writes | Token | Light | Dark |
|---|---|---|---|
| Default text | `text/primary` | 18.11 | 16.90 |
| Command lines (cyan) | `text/accent` | 8.23 | 8.33 |
| Passes (green) | `text/success` | 6.44 | 9.60 |
| Failures (red) | `text/danger` | 5.48 | 7.58 |
| Tool calls (was faint, now bright black) | `text/secondary` | 6.63 | 7.75 |

The test was written first and failed on one style: faint text (SGR 2), which xterm.js draws as the text colour at half opacity, came to 3.43:1 on the light surface. Tool-call lines now use bright black, mapped to `text/secondary`.

## Checked in a browser

The S04 snapshots come from the desktop end-to-end test, which runs on macOS only. This session ran on Linux, so the four images here are **not** S04 snapshots: they are the real `TerminalView` (with `@diwan/tokens`, `@diwan/ui` and the app's styles) on a bare page in Chromium, with a live and a read-only terminal.

With that page open, each of these recoloured both terminals and left their text unchanged:

- the OS appearance changed from light to dark and back;
- `data-theme="light"` was set on the root element while the OS was dark;
- `--dw-text-accent` was set inline on the root element (an accent change): the command lines took the new colour.

## Owed

- The `s04-*` snapshots in `apps/desktop/e2e/screenshots/`, EN and AR, light and dark: run `pnpm --filter @diwan/desktop test` on a Mac and commit the `s04-*` images only (the run rewrites every snapshot, DIW-751).
- The same run is the first run of the DIW-860 block in `shell.e2e.test.ts`.
