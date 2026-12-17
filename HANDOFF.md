# DIW-976 review follow-up

PR #172 now follows the squash merge of #171 on main. The desktop keeps the encrypted sign-in before reading the profile, retains local validation issues and uses the same run text limits as both Go transports.

The 137 client tests and the focused race-enabled Go API tests passed. The [acceptance record](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) includes the regression cases.

Local verification passed all 53 tasks. Linux Electron passed 138 tests and the packaged AppImage passed separately. Two macOS cases need a macOS guest. Semgrep and production audit were clean. SonarQube passed against 19d3a0a with 88.0% new coverage, no new issues and no hotspots. Hosted checks remain for the maintainer. No open product decisions.
