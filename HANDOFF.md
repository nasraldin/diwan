# Scheduled dependency updates

Updated the 30 Renovate entries from issue #10 on PR #141. The packaging helper and ESLint use cross-spawn 7.1.2 and Electron Builder uses 8.0.0. Node's six archive and executable digests were refreshed. The schema spike uses Connect v2, and the Temporal Server compatibility patch regenerates its operator clients for API 1.64.4.

Native Connect reconnect tests, the frozen installs, dependency audit, Swift contracts, workflow lint and macOS desktop packaging passed locally. The full local verification and Sonar gate run against these changes before merge. Renovate continues to own the dashboard.

The upgraded linter found twelve deprecated Zod refinement options. The schemas retain the same validation messages with the current error option. All 422 contract tests and all workspace lint tasks pass. The Temporal, graph and schema spikes pass locally.
