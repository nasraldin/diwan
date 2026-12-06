# Diwan brand assets

Use the same five-petal Bloom for Diwan and ديوان. In a React screen, import `LogoSymbol` from `@diwan/ui`. It selects the small drawing through 32 px. Supply a localized `label` when the logo stands alone. Beside the visible product name, omit the label so a screen reader announces the name once. Read the display name from [the brand configuration](../packages/contracts/src/brand.json).

| Placement | Asset |
|---|---|
| Header, navigation or assistant avatar | [Color symbol](svg/diwan-symbol-color.svg) or [small symbol](svg/diwan-symbol-small.svg). Micro and monochrome variants are in the same directory. |
| Product name beside the symbol | `svg/diwan-lockup-{en,ar}-on-{light,dark}.svg`. The Arabic artwork includes RTL placement. Choose the export for the actual background. |
| Wordmark alone | `svg/diwan-wordmark-{en,ar}-{ink,off-white,white}.svg`. The Auto export captures the source mode at export time. |
| Platform header or graphic | `svg/diwan-platform-{desktop,web,ios,ipados,android}-{inline,stacked}-{en,ar}.svg` |
| Browser tab | [Favicon](svg/diwan-favicon.svg) |
| Desktop launcher and installer | [macOS ICNS](desktop/macos/icon.icns), [Windows ICO](desktop/windows/icon.ico), [Linux PNGs](desktop/linux/). The Windows Store tiles live in [the packager's resource folder](../apps/desktop/build/appx/). |
| Mobile artwork | [iOS](svg/diwan-app-icon.svg), [iOS tinted](svg/diwan-app-icon-ios-tinted.svg), [Android adaptive artwork](svg/diwan-app-icon-android-adaptive.svg), [Android themed artwork](svg/diwan-app-icon-android-themed.svg). These are artwork masters for native packaging. |
| A surface that needs a bitmap | [PNG exports](png/) include symbols, app icons and both language lockups at 4×. |
| Toolbar, navigation or other action | Use the existing `Icon` component and [named UI glyphs](../packages/ui/src/icons.ts). |

## Updating exports

Export the matching component as SVG with outlined text from the [Design System logo page](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2/?node-id=440-155). Preserve its viewBox, transparent padding, aspect ratio and colors. Keep the symbol upright in both writing directions.

After replacing an SVG, run `bash brand/render-icons.sh` from the repository root on macOS with librsvg (`rsvg-convert`), ImageMagick (`magick`) and Apple's `iconutil`. Commit the generated resources with the SVG. Consumers can build the app using the checked-in files.
