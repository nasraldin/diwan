# DIW-976 desktop generated client

## Completed

- This branch starts at `ab5650d` on `codex/diw-965-run-parity`. DIW-965 and DIW-975 passed their private SonarQube comparison against `d5088c7`. Their branch records the result in `8f29cd6`.
- `75dee05` moved sessions, refresh, validated operations and event replay to the generated client. `eaa82a8` covers passkey challenges, the selected server, remote response encoding and suspend/resume.
- [Acceptance evidence](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) includes the separate Go runner, generated service calls and real socket test. The API client passed 132 tests. The desktop workspace passed 551 tests with 13 skipped.
- Runner registration stays outside the renderer. Compatibility endpoints remain for other clients. No user guide steps or screenshots changed.

- `9a411a8` passed the 119 Linux Electron shell tests, including the suspend and resume case with a real node update. The private SonarQube comparison against `ab5650d` passed with 86.1% coverage, zero duplication, no violations and no security hotspots on new code.
- The [security workflow](https://github.com/nasraldin/diwan/actions/runs/50011656088) passed on `524bc62`. Local Semgrep and the production dependency audit found no issues.

## Next

- Check the full verification run and final Linux VM results. The remote sign-in cases passed after the client began requesting identity encoding.
- No product decisions are open. Platform CI requires an open PR. Replace the changelog branch search with the PR link when one exists.
