# DIW-918 · Diwan naming conventions

Ported the neutral package, token, environment and IPC names from #135 onto the Go desktop cutover. Diwan and ديوان are the localized names. Desktop and Windows use com.nasraldin.diwan. The runner handshake, event stream, recovery keys, development passkey domain, database and data folders keep their Diwan identities.

The current main branch already includes the private Sonar baseline, adapter coverage isolation and native runner changes. The retired embedded desktop supervisor does not ship in this branch. The deployment diagnostics and title checks apply to the current code.

Verification in progress: full repository checks, macOS guest E2E and a private Sonar comparison with main. Release signing and Microsoft Store submission use the maintainer's registered identities.
