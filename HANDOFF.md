# Handoff

- Route all three Linux CI jobs through the repository's pool of three self-hosted runners using GitHub's built-in labels.
- The Linux runner uses the Swift 6.4.2 Bookworm toolchain and runs the Swift client tests directly. CI caches include the runner architecture. SwiftUI still runs on GitHub-hosted macOS.
- Workflow lint, all 15 change-detection tests and the full Turborepo suite pass locally with the pinned Node distribution. GitHub's first Linux verification run found that Debian's Git 2.39 lacks `--attr-source`. The local runner image now builds with Git 2.56.1. Verify that `changes`, `verify` and `swift client` report a name from the self-hosted runner pool and pass before merging.
- Remove this file in the final pre-merge commit after CI and independent review pass.
