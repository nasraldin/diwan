# DIW-918 · Diwan naming conventions

Ported the neutral package, token, environment and IPC names from #135 onto the Go desktop cutover. Diwan and ديوان are the localized names. Desktop and Windows use com.nasraldin.diwan. The runner handshake, event stream, recovery keys, development passkey domain, database and data folders keep their Diwan identities.

The current main branch already includes the private Sonar baseline, adapter coverage isolation and native runner changes. The retired embedded desktop supervisor does not ship in this branch. The deployment diagnostics and title checks apply to the current code.

[PR #142](https://github.com/nasraldin/diwan/pull/142) is open as a draft. Local `pnpm verify` passed, including all 53 workspace tasks. Swift tokens (7 tests), Swift client (16 tests), the macOS package and signature, and Windows Store configuration passed. The private Sonar gate against main passed at 87.9% new-code coverage with no new issues or pending hotspots.

Refreshed 96 English and Arabic onboarding screenshots and the three first-run guide images. Regenerated the ICU fixture with the pinned Node release and passed all 11,189 localization tests.

The macOS guest did not boot within 180 seconds. The full macOS host desktop run passed 30 cases, timed out in two first-run cases, and skipped one platform-specific case. After correcting the Arabic selector, each of the two cases passed on a focused run. In the latest paired rerun, English passed and Arabic timed out waiting for the local node at owner setup. The full desktop suite still needs a green run. Platform CI and review are pending. The local Docker daemon was unavailable. Release signing and Store submission use the maintainer's registered identities.
