# DIW-977 · PR 173 review

- Fixed the restart race by checking the daemon and a fresh node heartbeat. Removed the 621 MB Swift cache upload that timed out after the tests passed. Changed the password list comparison to a direct matcher.
- Both new CI selection tests failed before the fix. All 23 cases pass now. The three password list tests and actionlint passed. All seven historical SQL files matched the server originals.
- Check local verification, macOS E2E and hosted jobs including Sonar before merge. Keep remaining packages until the [parity inventory](docs/engineering/diw-977-parity.md) is resolved. No live provider authorization assumed.
