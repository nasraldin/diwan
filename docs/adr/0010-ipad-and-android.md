# ADR-0010 · iPadOS in the iOS app; native Android on hold

**Status:** Accepted · 2026-10-29

## Context
The owner uses an iPad daily and wants native Android (phone and tablet) eventually. Android was previously a non-goal.

## Decision
- **iPadOS** is part of the existing SwiftUI app (one codebase, one App Store listing) with adaptive layouts: `NavigationSplitView` sidebar, multi-column Board with drag and drop, keyboard shortcuts, Split View / Stage Manager. Designed in the same Figma file as iPhone (renamed *Diwan — iOS & iPadOS*), iPhone and iPad frames side by side per screen.
- **Android (phone + tablet)** will be a native app in **Kotlin + Jetpack Compose** (Material 3 patterns, Diwan brand and tokens), with an API client generated from the same OpenAPI, FCM push, BiometricPrompt, Glance widgets and ongoing notifications. It is **on hold as Phase 6** and starts only after Phases 0–5 are complete. Its Figma file exists for organisation only.
- Until then, the responsive web client serves Android devices.

## Consequences
- iPad work is included in Phase 0 design and Phase 3 build tasks.
- Tokens pipeline later emits Android resources (Compose theme) alongside CSS and Swift.
- Two native mobile codebases eventually; acceptable because the API client is generated and design rules are shared.

## Alternatives
Flutter / React Native for both mobiles (would replace the native SwiftUI choice and lose Live Activities/Widgets ergonomics); Compose Multiplatform (immature for iOS widgets/Live Activities). Rejected for now.
