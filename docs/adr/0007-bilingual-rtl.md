# ADR-0007 · Arabic + English with variable-driven typography and direction variants

**Status:** Accepted · 2026-10-29

## Decision
- Fonts: Geist (English), Readex Pro (Arabic, includes harmonised Latin), Geist Mono (code, always LTR).
- Figma: a `Language` variable collection (English / العربية) drives font family, line height and letter spacing of every text style; directional components have `Direction=LTR|RTL` variants.
- Code: i18next/ICU messages, `dir` on the root, CSS logical properties only, bidi isolation for code/IDs inside Arabic text, Western digits everywhere.

## Consequences
One design system for both languages; RTL snapshot tests are mandatory for every screen.
