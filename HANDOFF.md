# DIW-976 review follow-up

PR #172 now follows the squash merge of #171 on main. The desktop keeps the encrypted sign-in before reading the profile, retains local validation issues and uses the same run text limits as both Go transports.

The 137 client tests and the focused race-enabled Go API tests passed. The [acceptance record](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) includes the regression cases.

Next, finish workspace verification, Linux Electron and the private SonarQube comparison before publishing. No open product decisions.
