# DIW-769 · Composer controls (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **09 · Assistant (S16)**, section `77:2`, three new rows at the end. Written from [composer](../../platform/composer.md).

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Controls: Automatic, limits, voice, send; scope, where and autonomy below | `229:10005` | `229:10151` | `229:10297` | `229:10443` |
| Model menu open: Automatic, the models of one account, an account that is cooling down and cannot be chosen | `229:10589` | `229:10869` | `229:11105` | `229:11385` |
| A pinned model with its effort level, and the limits popover | `229:11621` | `229:11787` | `229:11952` | `229:12118` |

## Parts

The composer is composed in place: the fills, stroke, effect style and buttons of the library *Composer*, with a control row of pills (library colour variables and the caption text style, the library chevron and shield icons). The model menu uses *Menu Item* instances; the limits popover is an *Account Meter* instance. Effort is shown only with a pinned model, as the specification says.

## Checked

Looked at the model menu in EN·Light, and the pinned state in EN·Light and AR·Dark after two fixes (the control row overflowed in Arabic, and the popovers were anchored to the wrong side). The other nine frames were not looked at one by one.

## Not done: still owed by DIW-769

- The other controls' open states: effort, where, scope, the autonomy explanation, connections.
- Attachments (chips, the provider named beside them, the local-only warning, limits reached), the `/` commands menu, voice (listening, not available for the language).
- Stop while answering, a multi-line draft at its height limit, focus and disabled states.
- The limits popover with several windows, an estimate ("≈"), "not reported", and an API-key account's budget.
- An unavailable isolation class, and a less capable fallback named before continuing.
- The composer where a run is started (S04), not only in the Assistant panel.

## Library gaps

- **A composer with a control row** as a library part (a new variant of *Composer*), with a **control pill** part. Both are built in place here.
- **A limits popover** with one row per window; *Account Meter* shows one.
- The model names (Opus, Sonnet) are examples. Diwan ships no model list; the adapters report them.
