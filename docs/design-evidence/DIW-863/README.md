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
