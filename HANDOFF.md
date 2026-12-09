# Handoff

## Desktop production build warnings (DIW-113)

- Rolldown splits the desktop renderer by package and feature. The largest minified chunk fell from 2,314.85 kB to 436.21 kB with Vite's 500 kB warning threshold.
- The desktop build removes the React Server Components directive from Framer Motion and Radix UI modules while keeping source offsets. The Electron renderer runs entirely on the client.
- The production build passed without warnings on macOS and Linux arm64. The build regression test reproduced both warnings against the original configuration and passed with the fixes. The desktop suite passed 546 tests, and desktop lint and type-check passed.
- `pnpm verify` passed locally with 53 successful workspace tasks.
- The local macOS E2E attempt timed out waiting for the Tart guest to start. The app tests did not start in that guest.
- The Linux VM passed all nine enabled desktop E2E tests. The host command returned an error after testing because the guest had no screenshots directory to archive.

## Before merge

- Check Platform CI and the SonarQube Quality Gate for the new head of [PR #149](https://github.com/nasraldin/diwan/pull/149).
