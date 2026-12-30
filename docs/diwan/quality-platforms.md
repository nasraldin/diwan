# Application and platform verification

[Interaction Engine](interaction-vision.md) · Require independent baseline review and protected evidence.

[Quality Engine](quality.md) · FR-437–438

## Test adapters

Discover existing frameworks without running repository scripts. Reuse approved project tooling. Resolve explicit platform, isolation, version, resource budget and supported operations through [execution environments](environments.md). Install only with consent and verified provenance, including approved offline packs. Expose discover, plan, run, cancel, stream, collect, normalize and reconcile. Version result schemas, preserve native reports and map parameterized cases to stable IDs. Never silently map unknown outcomes to success.

| Project | Target adapters |
|---|---|
| Rust | Cargo Test, Nextest, Criterion |
| JavaScript and TypeScript | Vitest, Jest |
| Web and React | Playwright by default for qualified web and Electron targets, Cypress |
| Python | pytest, unittest |
| Go | Go Test |
| Java | JUnit, Maven, Gradle |
| .NET | xUnit, NUnit |
| Flutter | Flutter Test and Integration Test |
| Android | Espresso, UI Automator |
| Apple | XCTest, XCUITest |
| React Native | Maestro, Detox |
| Mobile across platforms | Appium and qualified native drivers |
| Desktop native | Native input and accessibility adapters, GPUI harness |
| API | HTTP suites and contract runners |
| Database | Isolated database fixtures and migration probes |
| Kubernetes | Deployment and integration checks |
| Infrastructure | Terraform validation and policy checks |
| Performance | k6, Criterion and custom benchmarks |
| Custom | Permissioned user-defined adapters including fuzz and resilience tools |

## Visual Regression Studio

![Reference and candidate layout](visuals/qa-visual.svg)

The GPUI adapter should support component assertions, measured layout bounds, frame timing, rendering snapshots, input events, available accessibility trees and real application launches. A browser observation does not verify a native journey. Run Diwan, switch Majlis to Rukn, select Arabic, load 50 projects and 20 synthetic agents, cycle terminal sessions, resize and exercise keyboard navigation. Check each button's observable result and disposal. Retest Studio, Marsad and installed styles using shared contracts.

1. Compare pixels with approved references pinned to OS, fonts, scale, viewport, locale, theme and renderer. Mask only reviewed dynamic regions such as clocks.
2. Validate geometry for overlap, clipping and overflow. A Posta row colliding with its Running badge fails even when the changed pixel fraction is small.
3. Verify semantic roles, focus order, keyboard behavior and state changes independently of appearance.
4. Use permitted AI visual review for ambiguous cases. Require independent baseline approval and retain both images and the diff.

## Cross-platform eligibility

![Fourteen passes and four unresolved cells](visuals/qa-matrix.svg)

Reuse the [environment matrix](environment-operations.md#twelve-features) on a single pinned candidate. Record build, tests and UI per platform. In the native fixture Linux ARM64 UI fails. macOS x64 UI and Windows ARM64 tests and UI await proof. All other cells pass. Fourteen of eighteen passes still blocks the release. Schedule approved MacBook M1 Max, MINISFORUM Linux and Windows runners concurrently within device limits. Use another qualified runner or VM on loss only where the requirement allows. Preserve physical, simulator, virtualized and emulated evidence separately. Device-only behavior remains pending without the device.
