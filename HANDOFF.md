# DIW-965 · Go migration evidence

## Completed on 14 December 2026

- Reconciled the roadmap, README and seven implementation plans against main at `19b2937`, PRs #124–131, #142, #148–149 and #160, and [beta.82](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82).
- Added seven run manager regression tests for R5, R6, R10, R11, R13 and R15. No production behaviour changed.
- All 20 runner, adapter and runs packages passed under the Go race detector on macOS arm64. The Linux keyring test skipped. Four HTTP and channel tests passed separately. The final run manager suite passed with all new cases. See the [evidence and remaining cases](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs).

## Next steps and decisions

- Complete the Go runner scenario checks and remaining DIW-965 cases. Desktop E2E uses the Go API with a TypeScript runner and fake Claude. The R15 timeout test checks a registered fake process. Live provider checks, Windows shell-test gaps and a real process exit check remain open.
- Close DIW-975 with its dependencies. DIW-976 remains proposed. Confirm ownership of the [missing schema operations](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) before changing the client. Retain the TypeScript backend until DIW-977 meets its dependencies.
- [Foundation sign-off](docs/15-roadmap-and-tasks.md#open-milestone-items-after-the-foundation-audit) still needs real daily use, Tailscale, design and setup evidence. No release or deployment was initiated.

## Checks

- `pnpm verify` passed locally with all 53 workspace tasks successful and none cached. The desktop and adapter suites each reported a skipped test file. Final documentation checks passed with 44 governance tests and 91 diagrams. The changed package passed a separate golangci-lint run with zero issues.
- No new desktop VM run, branch CI, Sonar analysis or publication. The desktop matrix cited above belongs to the main revision, not this branch.
