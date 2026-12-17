# DIW-977 — first retirement increment

The maintainer approved incremental implementation after #172 merged at `be5cbdc`. All five prerequisites are satisfied. [The inventory](docs/engineering/diw-977-parity.md) records 1,632 original cases across 79 suites. Retire only the four checks for the empty CLI and workflows packages in this increment. Keep the remaining implementations as references.

- The schema fixture, reviewed password list and seven historical SQL files have independent Go checks. No applied migrations changed. The website and packaged reader share the same config source.
- Local verification passed all 45 workspace tasks uncached. The Go schema and store suites passed under the race detector after the additional tests. All four Codex live cases passed in both languages with the complete pinned CLI. All 16 AppAPI cases passed. The owner confirmed no external consumers and approved withdrawal once equivalent tests pass.
- Keep the runtime validators, transport checks and runner integration until their replacements are verified. Port policy change authorization and explanations. Scope workflow changes separately before removing the native coverage inputs.
- The owner deferred native Windows evidence. The Claude CLI needs a signed-in session. Local SonarQube setup failed at DNS and the repository endpoint returned HTTP 530. The owner will review hosted checks.

The maintainer requested a reviewable PR with no follow-up cleanup commit after CI. Remove this handoff before publishing. DIW-977 remains in progress.
