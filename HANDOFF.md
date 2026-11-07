# HANDOFF · DIW-103 tokens

Branch: `diwan/DIW-103-tokens` · Task row: [docs/15](docs/15-roadmap-and-tasks.md) DIW-103 (S).

Acceptance criteria:
1. `packages/tokens` generated from the Figma variables, as CSS and Swift.
2. Light/dark/RTL CSS variables.
3. Names = Figma code syntax.

## Status

- [x] Figma code syntax completed in the library (see Decisions).
- [x] Variables exported to `packages/tokens/figma/variables.json` (checksum matches Figma).
- [x] Plan (this file).
- [ ] Generator, outputs, tests.
- [ ] Swift package builds and tests.
- [ ] Docs (12, 13, design/HANDOFF), review pass, PR.

## Plan

### Pipeline (docs/13 §3)

```
Figma (JxR18l6GTSHFpcfXbFd2I2)
  └─ figma/export-variables.js  (run read-only via the Figma Plugin API)
       └─ figma/variables.json  (committed source: 4 collections, 214 variables)
            └─ pnpm --filter @diwan/tokens generate
                 ├─ css/tokens.css                          (--dw-* variables)
                 ├─ src/generated/tokens.ts                 (TS constants, for charts)
                 └─ swift/Sources/DiwanTokens/Tokens.swift  (Color.dw.*, CGFloat.dw.*, DWLanguage)
```

No new dependency: the generator is plain TypeScript (Node built-ins only). The Swift package uses SwiftUI only.

### Files (`packages/tokens`)

| File | Role |
|---|---|
| `figma/export-variables.js` | Plugin API script that produces `variables.json` |
| `figma/variables.json` | The export, committed |
| `src/source.ts` | Reads and validates the export: collections and modes present, every variable has WEB code syntax (`var(--dw-…)`), every non-primitive has iOS code syntax with the right prefix, names unique, aliases resolve to Primitives, colours are hex |
| `src/emit-css.ts` | `tokens.css` |
| `src/emit-ts.ts` | `src/generated/tokens.ts` |
| `src/emit-swift.ts` | `Tokens.swift` |
| `src/generate.ts` | Writes the three files |
| `src/index.ts` | Public API: generated constants + `cssVar()` |
| `swift/Package.swift` | `DiwanTokens` library (iOS 15, macOS 12) + tests |

### CSS contract

- `:root` holds Primitives, Dimension (px), Color Light and Language English.
- Dark: `[data-theme="dark"]`, and `prefers-color-scheme: dark` on `:root:not([data-theme="light"])` (S09: theme System/Light/Dark). `color-scheme` set with each theme.
- RTL: `[dir="rtl"]` → Language العربية values (Readex Pro, taller line heights, letter-spacing 0); `[dir="ltr"]` resets to English for LTR islands.
- Semantic colours alias primitives (`--dw-bg-canvas: var(--dw-ink-50)`), as in Figma.
- Exported as `@diwan/tokens/tokens.css`.

### Swift contract

- `Color.dw.<name>`: dynamic light/dark colours (UIKit trait / AppKit appearance), values resolved from primitives.
- `CGFloat.dw.<name>`: space, radius, layout.
- `DWLanguage` (`.english`, `.arabic`) with the Language values, and `EnvironmentValues.dwLanguage` so `dwLanguage.<name>` matches the iOS code syntax.

### Tests

| Criterion | Test |
|---|---|
| 1 | `generate.test.ts` › committed outputs equal a fresh generation (freshness, like openapi.json) |
| 2 | `emit-css.test.ts` › light in `:root`, dark under `[data-theme=dark]` and the media query, Arabic under `[dir=rtl]`; every Color variable has a value in both themes |
| 3 | `source.test.ts` › every CSS custom property and Swift member equals the variable's Figma code syntax; validation rejects missing/duplicate/malformed code syntax and broken aliases |
| Swift | `swift test --package-path packages/tokens/swift` › light/dark resolution, dimensions, both languages |

## Decisions

- **Figma code syntax completed (owner approved, 2026-11-07).** 128 code-syntax entries set in the Design System library, metadata only, nothing published:
  - WEB added to 17 primitives (indigo/*, ink/350·420·450·520, saffron/600, emerald/600), layout/*, material/selected, border/input, type/hero·title-xl·body-l(-strong).
  - `bg/running-subtle` used `bg/accent-subtle`'s names; now `--dw-bg-running-subtle` / `Color.dw.bgRunningSubtle`.
  - chart/* iOS names were `Color.dwChartSeries1`; now `Color.dw.chartSeries1`, like every other colour.
  - iOS added: `Color.dw.*` (bg/danger-hover, material/selected, border/input), `CGFloat.dw.*` (Dimension), `dwLanguage.*` (Language). Primitives have no iOS name: Swift exposes semantic colours only.
- Theme default follows the OS; `data-theme` overrides it.
- `font/sans` is emitted with a generic fallback (`"Geist", sans-serif`) so text renders before the web font loads.

## Open questions

- CI for the Swift tokens package: it needs SwiftUI, so it can't run in the Linux `swift` container the contracts job uses. A macOS job (or a step in a future iOS job) needs a change to `.github/workflows`, which this task may not make without the owner's yes.
