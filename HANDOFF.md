# DIW-1016 · Diwan architecture review

## Stop confirmation at the API boundary

The heartbeat regression now exercises two timed-out stops on the same connection. Before runner activity the RPC returns runner_unavailable and the original run stays live. Once the runner acknowledges activity the server records cancellation and the next heartbeat sends a new stop. The regression passed three consecutive race runs. Both catalogs explain that the request was unconfirmed. All 57,732 catalog tests passed. The previous CodeQL thread is resolved. Check the final head in Actions.

## Final review

The CLI, desktop, MCP and OS service require configuration version 2 and use the local socket or pipe. Stop and Pause cover local authorization and the interval before dispatch. The runner checks the approved directory identity, keeps null costs and validates usage before acknowledgement. A retry needs evidence from the attempt chain to use an existing branch. The scheduler commits assignments. The CSS dependency reader advances past comments and strings in one pass.

Local checks include the runner and run store race suites, service regressions, both language catalogs, governance, diagrams, Rust, TypeScript and quality tests. See PR #177 for final CI. Native Unix sockets are restricted in this workspace. The maintainer excluded the unavailable SonarQube service for this merge. Its CI configuration is unchanged.

## Cutover update

[ADR-0062](docs/adr/0062-clean-cutover.md) supersedes conflicting instructions below. See the [21 findings and evidence](docs/diwan/cutover.md) and [review tracker](ARCHITECTURE_REVIEW_TRACKER.md). The beta uses Connect and the Go runner. The first Rust workspace exercises domain decisions. Retired TypeScript processes, policy and adapters, legacy JSON routes, Swift AppAPI, the patched workflow experiment and bundled helpers have been removed.

This is a breaking clean installation. Quiesce and back up a previous installation before moving it offline. Preserve the original data for recovery. Each runner requires an owner-controlled authorization program. Scans alone cannot authorize work.

Initial local validation covered governance, generated contracts, 220 diagrams, Rust, Go lint and targeted race tests, TypeScript, English and Arabic, Swift wire tests, packaging, site and CI rules. The sandbox denied Unix socket creation for the Go and Electron suites. Full native CI, installed upgrades and independent recovery drills still require evidence.

The first hosted audit reported six advisories across two transitive dependencies. The updated lockfile resolves minimatch 11.0.31 and its nonrecursive matcher 1.1.14. The frozen install and production audit passed locally. Removed stale npm installation permissions and the retired Mac helper exception. Check the current commit in Actions.

Hosted workspace verification on 468a75b passed all 29 tasks including four desktop socket tests. The portable Swift and Pages jobs also passed. On the subsequent replay check, a changed event at an existing sequence was acknowledged. The runner channel now compares only the replayed prefix against committed JSON under the same assignment lock. The regression fails on 468a75b and passes three consecutive race runs with the fix. Six unsigned CLI builds passed archive inspection. Seven desktop filenames were placeholders for that manifest check.

The [d7810c8 run](https://github.com/nasraldin/diwan/actions/runs/52929417866) passed Verify, including the native Linux socket suites, and desktop builds on all three platforms. The Apple client and token job passed. Three subsequent failures prompted changes.

- Pinned OSV reported eight advisories in the development graph. Updated glob, tar and js-yaml, removed obsolete overrides, and made the earlier audit cover the whole workspace. The pinned OSV vulnerability and license checks, Semgrep and full pnpm audit passed locally.
- Compose restored application access but the test matched an obsolete log message. Assert application access, continued exclusion of PUBLIC and a working sign-in route. Verified the privilege transition on disposable PostgreSQL.
- Vitest rejected test-scoped polling in the desktop suite setup. Use the hook-safe wait API for readiness and cleanup. A local Connect, runner and CLI fixture smoke test covered success, estimated usage and intentional failure.

Recheck the hosted results on the latest revision before promotion. The smoke tests do not cover a complete native desktop session or deployment.

[21357e5](https://github.com/nasraldin/diwan/actions/runs/52933178530) passed Verify, scanners, the Apple client, all desktop builds and the 12 Compose checks. The live shell exposed two fixture assumptions. Match the command line separately from the Bash activity summary. Wait for terminal success before leaving the usage scenarios so cleanup cannot race completion. Three local race runs confirmed the original and resumed charges, subscription estimate and empty active list with the real Go runner and test provider.

The [7f1e8f5 run](https://github.com/nasraldin/diwan/actions/runs/52938004439) passed Verify, Ubuntu desktop E2E (139 passed, 2 skipped), Windows desktop E2E (138 passed, 3 skipped) and the Linux and Windows installation scenarios. The macOS coverage job failed on immediate reinstall after rollback. Uninstall now stops the node, issues one bootout, and retains the property list and program until launchd confirms the label is absent. The simulated delayed, denied and unverified removal cases reproduced the defect. All four cases, including an already absent service, passed three race runs on Linux with a test overlay. The Darwin ARM64 tests compiled and Darwin lint passed. Check the native lifecycle job on the new revision.

The final documentation pass removed the obsolete engine deployment diagram and corrected stale policy, packaging, automation, roadmap and coverage instructions. All 219 remaining diagrams parsed. Removed the unused library-validation plist for retired helpers and added it to the retirement check. Desktop packaging passed 36 tests with one platform skip. Desktop types and the packaging lint check passed.

On [662a82b](https://github.com/nasraldin/diwan/actions/runs/52942804568), Go reported a test database setup timeout and a blocked runner shutdown. Cancel reconnects before reading the attached session and start the close deadline before writing to the socket. The new connection regression failed immediately on the previous code, then passed 50 race runs. The full connection package passed four race runs. Separate cold PostgreSQL setup from the external node restart deadline and report the underlying error. The restart test passed three race runs and a separate cold extraction run. Go lint passed across the module. The [macOS native package and installed lifecycle checks](https://github.com/nasraldin/diwan/actions/runs/52942804568/job/163932717544) passed, including immediate reinstall after rollback. All three desktop builds and the Compose restore tests passed on that revision.

[26aa831](https://github.com/nasraldin/diwan/actions/runs/52950001812) passed Verify, scanning, builds, Apple and Compose. Windows exposed a startup recovery race during PostgreSQL bootstrap. The supervisor now retains its process record through job cleanup and waits for zero active members before returning. Removed the unused Windows descendant walk. The Windows regression checks one job member and an unrelated process. Cross-compilation, Windows and Linux supervisor lint, and three Linux recovery race runs passed. Check the new Windows execution before promotion.

The [0eda5dc run](https://github.com/nasraldin/diwan/actions/runs/52952758259) passed Verify, builds, scans, Compose, the three installed service checks, Windows and Linux coverage and Windows and Ubuntu desktop E2E. macOS passed 139 desktop cases and skipped one. The initial timezone assertion timed out before it saw the usage summary. A route change alone cannot confirm a loaded summary. Wait for the visible period to contain the exact expected timezone before and after saving. Keep the invalid setting rejection and persistence checks. The twelve usage presentation tests, desktop type check and lint passed.

## Earlier review work

[ADR-0061](docs/adr/0061-review-integration.md) · P51–P60 reviewed. DIW-1040 remains proposed. Require single-writer evidence, platform budgets, independent recovery and explicit release exclusions before promotion.

[ADR-0060](docs/adr/0060-review-governance.md) · P41–P50 reviewed. DIW-1039 remains proposed. Keep Community independent of activation, preserve auth protections and fence stale writers even during downgrade.

[ADR-0059](docs/adr/0059-review-clients.md) · P31–P40 reviewed. DIW-1038 remains proposed. Keep Majlis as default and approval, stop, identity and recovery accessible across renderers, locales and custom layouts.

[ADR-0058](docs/adr/0058-review-connections.md) · P21–P30 reviewed. DIW-1037 remains proposed. Separate notification delivery from decisions, map external authority per field and reconcile duplicate callbacks.

[ADR-0057](docs/adr/0057-review-tools.md) · P11–P20 reviewed. DIW-1036 remains proposed. Resolve files at origin, sandbox previews and require expected revisions on writes.

[ADR-0056](docs/adr/0056-review-intelligence.md) · P01–P10 reviewed. DIW-1035 remains proposed. Reserve once per effect, retain uncertain exposure and never turn feedback into permissions.

[ADR-0055](docs/adr/0055-workflows.md) covers FR-504–523, WF-01–48, WF-X1–12, six profiles and [seven simulations](docs/diwan/visuals/README.md#try-the-workflow-examples). DIW-1034 retains implementation and backend selection.

[ADR-0054](docs/adr/0054-interaction.md) covers FR-484–503, INT-01–48, INT-X1–12, six profiles and [nine simulations](docs/diwan/visuals/README.md#try-the-interaction-examples). DIW-1033 retains implementation and qualification.

[ADR-0053](docs/adr/0053-infrastructure.md) covers FR-464–483, 48 views, 12 capabilities, six profiles and [seven simulations](docs/diwan/visuals/README.md#try-the-infrastructure-examples). DIW-1032 tracks pending qualification.

[ADR-0052](docs/adr/0052-delivery.md) covers FR-444–463, 48 views, 12 features, six profiles and [delivery simulations](docs/diwan/visuals/README.md#try-the-delivery-examples). DIW-731–734 and DIW-1031 retain runtime and qualification work.

[ADR-0051](docs/adr/0051-quality.md) covers FR-424–443, 48 views, 12 features, six profiles and [offline examples](docs/diwan/visuals/README.md#try-the-quality-examples). DIW-406, DIW-716–718 and DIW-1030 retain implementation, queue triggers and qualification.

[ADR-0050](docs/adr/0050-environments.md) covers FR-404–423, optional Marsa, 48 views, 12 features, six profiles and [offline examples](docs/diwan/visuals/README.md#try-the-environment-examples). DIW-707–713 and DIW-1029 retain implementation and qualification.

[ADR-0049](docs/adr/0049-projects.md) covers FR-384–403, 48 views, 12 features, six profiles and [offline examples](docs/diwan/visuals/README.md#try-the-project-examples). DIW-1028 tracks implementation and qualification.

[ADR-0048](docs/adr/0048-sessions.md) covers FR-364–383, 48 session views, twelve features, six profiles and [offline exercises](docs/diwan/visuals/README.md#try-the-session-examples). DIW-1027 tracks delivery. DIW-1017 remains open.

[ADR-0047](docs/adr/0047-workspace.md) covers FR-344–363, 48 UI views, twelve features and [workspace exercises](docs/diwan/visuals/README.md#try-the-workspace-examples). DIW-1026 tracks delivery. DIW-1017 remains open.

[ADR-0046](docs/adr/0046-identity.md) covers FR-324–343, four ownership forms, 48 views, ten features and [offline exercises](docs/diwan/visuals/README.md#try-the-identity-examples). DIW-1025 tracks runtime implementation and qualification.

[ADR-0045](docs/adr/0045-recovery.md) covers FR-304–323, six profiles, 48 views, ten features and [six offline exercises](docs/diwan/visuals/README.md#try-the-recovery-examples). DIW-1024 tracks implementation, live consistency and disaster qualification. The beta still uses sequential dumps.

[ADR-0044](docs/adr/0044-distribution.md) records FR-284–303, 48 distribution views, ten operator features and [three simulations](docs/diwan/visuals/README.md#try-the-distribution-examples). DIW-1023 tracks implementation and qualification. Beta updates remain manual.

[ADR-0043](docs/adr/0043-observability.md) records FR-264–283, six diagnostic profiles, seven recovery modes, 48 views, ten features and [six simulations](docs/diwan/visuals/README.md#try-the-reliability-examples). DIW-1022 tracks delivery and calibration. DIW-1017 retains the run-history investigation.

[ADR-0042](docs/adr/0042-communication.md) records FR-244–263, 48 communication views, ten operator features, self-healing and eight profiles with Adaptive default. See [offline examples](docs/diwan/visuals/README.md#try-the-network-examples). DIW-1021 starts with malformed events and session expiry under load. Transport comparisons and performance qualification remain open.

[ADR-0041](docs/adr/0041-extensions.md) records FR-224–243, bidirectional MCP, the hybrid extension lifecycle, nine skill scopes, 48 views, ten features and [offline examples](docs/diwan/visuals/README.md#try-the-extension-examples). DIW-1020 tracks delivery. Only the beta list/encode observation is measured here.

[ADR-0040](docs/adr/0040-ai-routing.md) records FR-204–223, nine profiles with Balanced default, independent Local Only, 48 views, ten features and [interactive illustrations](docs/diwan/visuals/README.md#try-the-ai-examples). DIW-1019 covers implementation and qualification. Pricing, scores and timings in examples are synthetic.

[ADR-0039](docs/adr/0039-storage.md) covers FR-184–203, 48 storage views, ten features and [four simulations](docs/diwan/visuals/README.md#try-the-storage-examples). Only the isolated SQLite query example was measured. DIW-1018 tracks implementation and qualification. DIW-1017 remains open.

[ADR-0038](docs/adr/0038-resources.md) records FR-168–183, six profiles with Adaptive default, 48 resource views, ten features and [interactive illustrations](docs/diwan/visuals/README.md#try-the-resource-examples). [DIW-1017](docs/diwan/performance.md#run-history-evidence) tracks the beta merge finding. Implementation and endurance qualification remain open.

[Engineering Excellence & Zero Technical Debt](docs/engineering/quality.md) is wired into Verify. The TypeScript export rule is scoped by extension. Shared tooling, workspace warnings, module hygiene and Rust discovery have regression checks. The root Rust workspace is mandatory. Review the current CI run and the manual review boundaries in the policy before merge.

Recorded the architecture transition in [ADR-0033](docs/adr/0033-diwan.md) and the [design index](docs/diwan/README.md). Updated requirements, diagrams, backlog precedence, agent guidance and historical screen boundaries. The owner chose Rukn, Studio, Majlis (default) and Marsad. [FR-125](docs/diwan/workspaces.md) now covers installing an agent-designed style in the same selector. The [CLI guide](docs/user-guide/README.md#command-line) covers the public `diwan` command (DIW-970–972). The release job names six standalone programs and archives after the slug. The Linux desktop launcher uses `diwan-desktop`. The service, socket and credential namespace is `diwan-node`. Start with a clean installation. The CLI has no fallback to pre-release names or data. Verify signed packages and PATH resolution on native hosts at release.

[ADR-0034](docs/adr/0034-knowledge-graph.md) restores Neo4j as the primary knowledge graph from the first delivery. Relational Graph remains the lightweight option. [Operations and acceptance](docs/diwan/graph.md) cover managed and remote deployments. No graph comparison is required. Workflow evaluation remains separate.

[ADR-0035](docs/adr/0035-installation-presets.md) adds [six presets plus Custom](docs/diwan/setup.md), six configuration features and [component lifecycles](docs/diwan/lifecycle.md). Personal Balanced starts with Majlis and Neo4j on demand. Lite can enable Neo4j explicitly. Eight diagrams are indexed in [Architecture](docs/architecture/README.md).

[ADR-0036](docs/adr/0036-supervision.md) records hybrid supervision, bounded autonomy, the 21-day mission, S01–48 and X1–X8. [Twelve diagrams](docs/architecture/README.md#supervisor-and-task-orchestration) connect FR-136–151 to the [qualification plan](docs/diwan/supervisor-benchmarks.md). Workflow selection and measured limits remain open.

The [visual guide](docs/diwan/visuals/README.md) adds eleven editable SVG illustrations and four WebP previews linked to a bilingual offline lab. The website build copies it to supervision.html. Public deployment waits for main. No application or runtime changes.

[ADR-0037](docs/adr/0037-security.md) records owner-enforced device sharing, isolation, AI and data controls, incident operations and security qualification. The [security walkthrough](docs/diwan/visuals/README.md#try-the-security-examples) adds ten illustrations and the site build includes security-lab.html. No enforcement implementation or platform support is claimed.

## Evidence

The [cross-domain series](docs/diwan/reviews.md) connects P01–60 to R59–118, FR-524–583, six decisions and six proposed qualification tasks. The [name audit](docs/diwan/review-ownership.md) resolves 69 recurring labels across 1,056 logical IDs. The two cross-domain governance tests verify traceability and mapping. Chromium checks exercised six offline scenarios at 360, 820 and 1280 pixels in Arabic and English, light and dark. All six new SVGs passed label bounds checks. These are documentation fixtures. Product measurements and G0–G6 qualification remain open.

Checked security simulations in local Chromium at 360 and 820 pixels, in Arabic and English, with light and dark themes. Require actual enforcement fixtures before unattended rollout.

The lab passed local Chromium interaction checks at 360 and 820 pixels in English and Arabic under both themes. Site lint and 47 site tests passed. The previews use synthetic example data.

Supervision documentation passed the link and policy checks, 44 governance tests, 117 Mermaid parses and formatting. Local consistency checks covered all 132 catalogue entries, X1–X8 and matching FR-136–151 rows. These checks do not exercise the proposed runtime or certify an endurance run.

The installation update passed governance, 44 tests, 105 Mermaid syntax checks and formatting. Coverage includes seven setup choices, six configuration features, twelve module responsibilities and FR-129 through FR-135 in both requirements and traceability.

Governance and link checks, 44 governance tests, 97 Mermaid diagrams and formatting passed for the graph documentation update. The local coverage check found 36 memory views, 48 agent views and matching FR-120 through FR-128 in requirements and traceability. The tool suite passed 130 with one skip. Use the PR for final verification status.

## Next

Check hosted CI, Apple client behavior, native shell and service tests, signed archives, and a prior-install restore. Keep a pinned beta release for offline comparison. Remove this note before merge after CI and review.

## Open

The [delivery gates](docs/diwan/delivery.md) still require live GPUI and Rust service parity, team authorization, workflow backend qualification, failover and recovery drills. The available Go node and Electron shell remain the only implementations of their live roles.
