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
- [x] Generator, outputs, tests (TS 249, Swift 7).
- [x] Docs: 12 §2, 13 §2–§3, README, design/HANDOFF.
- [x] Independent review and the automated security review: all findings fixed (see "Review fixes").
- [x] Owner follow-up: Readex Pro fallback in English `--dw-font-sans`; macOS CI job for the Swift tokens.
- [ ] PR merged.

## Evidence

| Criterion | Evidence |
|---|---|
| 1 Generated from Figma (CSS + Swift) | `generate.test.ts` › "… matches a fresh generation from figma/variables.json" (css, ts, swift); verified to fail when one export value changes. Export checksum FNV-1a `813602fe` (32,941 bytes) equals the one computed in Figma |
| 2 Light/dark/RTL | `emit-css.test.ts` › "has a light value for every colour…", "has a dark value for every colour, chosen or from the OS", "orders the theme rules…", "switches the Language values for right to left" |
| 3 Names = Figma code syntax | `generate.test.ts` › "names = Figma code syntax (checked against the raw export, not the parser)": one case per variable (214), checks CSS, TS and Swift; `source.test.ts` › "parseTokenSource rejects …" |
| Swift | `pnpm --filter @diwan/tokens swift:test`: "Test run with 7 tests in 1 suite passed" (macOS, Swift 6 language mode) |
| All | `pnpm verify`: 49/49 tasks |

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
| `src/outputs.ts` | Output paths and `buildOutputs()` (used by `generate` and the freshness test) |
| `src/source.ts` | Reads and validates the export: collections and modes present, every variable has WEB code syntax (`var(--dw-…)`), every non-primitive has iOS code syntax with the right prefix, names unique, aliases resolve to Primitives, colours are hex |
| `src/emit-css.ts` | `tokens.css` |
| `src/emit-ts.ts` | `src/generated/tokens.ts` |
| `src/emit-swift.ts` | `Tokens.swift` |
| `src/generate.ts` | Writes the three files. Built alone by `tsconfig.generate.json`, so it can repair a broken generated file |
| `src/index.ts` | Public API: generated constants + `cssVar()` |
| `swift/Package.swift` | `DiwanTokens` library (iOS 16, macOS 13: `Locale.Language`) |
| `swift/Sources/DiwanTokens/DynamicColor.swift` | `Color(dwLight:dark:)` via UIKit traits / AppKit appearance (hand-written) |
| `swift/Sources/DiwanTokens/DWLanguage+Environment.swift` | `EnvironmentValues.dwLanguage`, `DWLanguage(locale:)` (hand-written) |
| `swift/Tests/DiwanTokensTests` | Swift Testing suite |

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
| 3 | `generate.test.ts` › each variable's WEB/iOS code syntax appears in tokens.css, tokens.ts and Tokens.swift (read from the raw JSON, not the parser); `source.test.ts` › validation rejects missing/duplicate/malformed code syntax and broken aliases |
| Swift | `swift test --package-path packages/tokens/swift` › light/dark resolution, dimensions, both languages |

## Decisions

- **Figma code syntax completed (owner approved, 2026-11-07).** 128 code-syntax entries set in the Design System library, metadata only, nothing published:
  - WEB added to 17 primitives (indigo/*, ink/350·420·450·520, saffron/600, emerald/600), layout/*, material/selected, border/input, type/hero·title-xl·body-l(-strong).
  - `bg/running-subtle` used `bg/accent-subtle`'s names; now `--dw-bg-running-subtle` / `Color.dw.bgRunningSubtle`.
  - chart/* iOS names were `Color.dwChartSeries1`; now `Color.dw.chartSeries1`, like every other colour.
  - iOS added: `Color.dw.*` (bg/danger-hover, material/selected, border/input), `CGFloat.dw.*` (Dimension), `dwLanguage.*` (Language). Primitives have no iOS name: Swift exposes semantic colours only.
- Theme default follows the OS; `data-theme` overrides it.
- `font/sans` fallbacks are added by the generator, not Figma (owner request): English `"Geist", "Readex Pro", sans-serif`, so Arabic text in the English UI uses Readex Pro; Arabic `"Readex Pro", sans-serif`. Test: `emit-css.test.ts` › "falls back to Readex Pro after Geist in English…".
- Swift tokens CI (owner approved): `.github/workflows/swift-tokens.yml`, macOS, runs only when `packages/tokens/**` (or the workflow) changes, not a required check.

## Review fixes

- Security review: variable names (Swift comments) and font names (CSS/Swift strings) are now restricted to plain characters, so an export can't inject code.
- Independent review: duplicate collection and variable names rejected; Swift keywords rejected as members; string Language variables must be `font/…`; clearer hex error; `generate` builds alone; names test now checks the raw export against every output; theme/direction rule order tested; Swift minimums and LTR islands documented in docs/13.

## Open questions

- None.
