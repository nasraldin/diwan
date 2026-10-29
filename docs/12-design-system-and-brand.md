# 12 · Design system & brand

## 1. Figma files

| File | Role |
|---|---|
| [Diwan — Design System](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2) | **Published library**: tokens, styles, components, brand, bilingual rules |
| [Diwan — Desktop App](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU) | Desktop screens (1440 × 900) |
| [Diwan — iOS & iPadOS](https://www.figma.com/design/QdwuJKU1XuAwM1mKcXFUMS) | iPhone (402 × 874) and iPad (1032 × 1376 / 820 × 1180) side by side per screen + system surfaces |
| [Diwan — Android (Phone & Tablet)](https://www.figma.com/design/djJVhNVMkKRFw7wMwjyLU6) | On hold (Phase 6) — phone 412 × 917, tablet 1280 × 800 |
| [Diwan — Web](https://www.figma.com/design/ZFszKuWVvrpmZtWZzb3Pf7) | Responsive web + pairing |

Product files **only** use library components and variables. A new pattern is added to the library first.

## 2. Tokens

| Collection | Modes | Contents |
|---|---|---|
| Primitives | Value | `ink/*`, `lapis/*`, `saffron/*`, `emerald/*`, `rose/*`, `violet/*` — hidden from pickers |
| Color | Light · Dark | `bg/*`, `status/*`, `text/*`, `icon/*`, `border/*` (40 semantic tokens) |
| Dimension | Default | `space/0…64` (4-pt), `radius/xs…full` |
| Language | English · العربية | `font/sans`, `direction`, per-style `line-height/*` and `letter-spacing/*` |

Code syntax is set on every variable (`var(--dw-…)`, `Color.dw.…`) so Dev Mode and the token export use the same names.

### Status colours (never invent new ones)

| Status | Token |
|---|---|
| Running | `status/running` (lapis) |
| Needs you | `status/needs-you` (saffron) |
| In review | `status/review` (violet) |
| Done | `status/done` (emerald) |
| Failed | `status/failed` (rose) |
| Queued, Paused | `status/idle` (ink) |

## 3. Typography

| Use | Font | Notes |
|---|---|---|
| English UI | **Geist** | Regular, Medium, SemiBold, Bold |
| Arabic UI | **Readex Pro** | Same weight names; taller line heights; letter-spacing 0 |
| Code, IDs, costs, logs | **Geist Mono** | Always LTR |

Text styles: Display, Title/L/M/S, Body/M(+Strong), Body/S(+Strong), Caption(+Strong), Overline, Mono/M, Mono/S, and iOS sizes (Large Title … Caption). Switching the Language mode re-types every style.

## 4. Bilingual & RTL rules

1. **Direction is a variant, language is a mode.** Set `Direction=RTL` on components and the frame's Language mode to العربية.
2. **Mirror layout, not meaning.** Flip arrows, chevrons, back/forward, send and progress direction. Never flip checkmarks, clocks, play/pause, logos, charts' time axis labels or code.
3. **Code stays LTR** — branch names, task keys, file paths, commands, costs, inside bidi isolation.
4. **Western digits** (0–9) in both languages.
5. **No fixed-width labels.** Hug or Fill; Arabic strings may be 20–30% longer/shorter.
6. **Boards read right-to-left** in Arabic; sidebar on the right; notification panel on the left.
7. No uppercase/tracking for Arabic emphasis — use weight.

## 5. Components (library v0.1)

Icons (39, incl. RTL mirrors) · Button · Status Badge · Avatar · Agent Chip · Tag · Kbd · Autonomy Control · Input · Toggle · Checkbox · Progress · Count Badge · Nav Item · Project Item · Tab · Task Card · Approval Card · Notification Item · Channel Chip · Logo/Symbol · Logo/Lockup · Logo/App Icon.

Directional components have `Direction=LTR|RTL`.

## 6. Brand

The mark is a **D folded like a ribbon**, opening into a speech bubble whose open window shows an agent's two glowing eyes — *your council of agents, talking to you.*

| Asset | File |
|---|---|
| Symbol (color, ≥ 48 px) | `brand/svg/diwan-symbol-color.svg` |
| Symbol (small, 16–32 px) | `brand/svg/diwan-symbol-small.svg` |
| Mono ink / white | `brand/svg/diwan-symbol-mono-ink.svg`, `…-mono-white.svg` |
| App icon | `brand/svg/diwan-app-icon.svg`, PNG 16–1024 |
| Lockups EN/AR on light/dark | `brand/svg/diwan-lockup-{en,ar}-on-{light,dark}.svg` |

| Brand colour | Hex |
|---|---|
| Violet | `#B36BF5` |
| Blue | `#4B47E6` |
| Cyan | `#22D3EE` |
| Eye (Ocean) | `#007EC7` — 4.4:1 on white and on night |
| Night (app icon) | `#0B0F1A` |

Rules: the face is a transparent cut-out (never filled); don't recolour gradients, rotate, stretch, outline or add glow; on busy or colourful backgrounds use Mono White; minimum 16 px (Small) / 96 px lockup.
