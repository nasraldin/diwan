# Devices and managed toolchains

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#execution-environments). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Android

Use official Android SDK command-line tools, ADB and Android Emulator, with the project's own Gradle/Flutter/React Native build configuration. Reuse existing native Espresso/Compose/Gradle Managed Device tests; Maestro/Appium adapters add supported E2E interaction. Tool setup discovers versions/acceleration, explains SDK terms/downloads, creates an appropriate AVD, boots it, waits for actual readiness, installs an app, interacts and collects evidence.

Select API levels/device profiles from project requirements; do not create every phone/tablet/foldable image by default. Devices have exclusive test/input reservations. Capture logcat/screenshots/reports and reset only managed disposable devices. Personal-device wipe, installation and access require their own explicit permission.

Nested acceleration may be unavailable. A dedicated managed host emulator or remote device runner is an explicit isolation exception, not an invisible fallback from strict VM policy.

## iOS

Separate build/signing, physical-device deployment, simulator management and automated assertions. Use Xcode/simctl/XCTest on eligible Mac nodes for supported simulator testing. xtool is a selected integration target for compatible iOS build/sign/device workflows, including evaluated Linux and Windows-supported environments. It is not an iOS emulator or proof of general Xcode-project/XCUITest compatibility.

A Windows/Linux user can submit and inspect tests on an authorised Mac without operating that Mac manually. If no suitable device/runner is available, report what can be built/deployed and what remains unverified. Experimental emulators cannot satisfy supported production-release gates. Review official SDK/signing/distribution terms; credentials remain local and do not enter model context.

## Toolchain contract

Manifests name tool/version, OS/architecture, checksums, provenance, external SDKs, privileges and supported operations. Managed setup supports verified offline import, health checks, cancellation, recovery and owned-resource uninstall. Test framework, guest agent and device provider capabilities are separate. A green installer exit is not device readiness.

## Acceptance evidence

Demonstrate build → install → readiness → interaction/assertion → evidence → reset on the actual supported combination. Reject concurrent device input, preserve personal resources, expose nested-virtualisation failures and distinguish xtool build success from iOS UI-test evidence. Tasks: DIW-709/719/720. Android testing support is independent of the deferred native Moca Studio Android client.
