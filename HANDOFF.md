# Handoff

- Route all three Linux CI jobs through the repository's self-hosted runner using GitHub's built-in labels.
- The Linux runner uses the Swift 6.4.2 Bookworm toolchain and runs the Swift client tests directly. CI caches include the runner architecture. SwiftUI still runs on GitHub-hosted macOS.
- Local evidence is recorded in the PR. Verify that `changes`, `verify` and `swift client` report the self-hosted runner name and pass before merging.
- Remove this file in the final pre-merge commit after CI and independent review pass.
