# SonarQube setup (owner)

Official scan via [`SonarSource/sonarqube-scan-action`](https://github.com/SonarSource/sonarqube-scan-action) v8.5.1 in [`.github/workflows/quality.yml`](../../.github/workflows/quality.yml). Scope lives in [`sonar-project.properties`](../../sonar-project.properties).

Works with **SonarQube Server** or **SonarQube Cloud**. Diwan does not embed a Sonar instance.

`sonar.projectKey` (GitHub variable `SONAR_PROJECT_KEY`) is the stable technical id. `sonar.projectName` in the properties file is only the UI label (currently `Diwan`); it may differ from the key (for example key `SWF`, name `Diwan`).

## 1. Token and project

### SonarQube Server (typical for self-hosted)

1. Generate a **Global analysis** token if the project does not exist yet (first CI scan can provision it when your account may create projects). After the project exists, prefer a **Project analysis** token for that key and revoke the global one.
2. Choose the project key you want (for example `SWF`) and use it as `SONAR_PROJECT_KEY`.
3. Set `SONAR_HOST_URL` to the server base URL (for example `https://sonar.example.com`). The Cloud organization argument is commented out in the workflow for now.

### SonarQube Cloud

1. [Create / import the project](https://sonarcloud.io/projects/create) in the Cloud UI (Cloud does not rely on Server-style auto-provision from CI).
2. Generate a [personal access token](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens/) (or a Team scoped organization token).
3. Copy the **project key** and **organization key**.

## 2. GitHub Actions secrets and variables

Repository → **Settings** → **Secrets and variables** → **Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `SONAR_TOKEN` | Analysis token ([Server](https://docs.sonarsource.com/sonarqube-server/latest/user-guide/managing-tokens/); [Cloud](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens/)) |
| Variable | `SONAR_PROJECT_KEY` | Project key (required — the workflow skips until this is set) |
| Variable | `SONAR_ORGANIZATION` | Commented out in the workflow for now. Restore the `sonar.organization` argument when using Cloud. |
| Variable | `SONAR_HOST_URL` | Server base URL only; leave unset for Cloud |

## 3. Confirm

1. Push to `main` or open a pull request.
2. The `sonarqube` job on the self-hosted Linux runners installs Node **24** (Sonar-supported LTS for the JS/TS analyzer; not the repo `.nvmrc` if that is newer), checks `gpg`/`dirmngr`, runs the scanner, uploads the analysis and waits for the Quality Gate result.
3. Open the project in Server or Cloud and confirm the latest analysis.

Self-hosted runners need `unzip`, `curl`, `gpg`, and `dirmngr` ([action prerequisites](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/ci-based-analysis/github-actions-for-sonarcloud)). The runner image provides them; the workflow only checks they are there and fails with the missing tool's name. It never installs packages on a runner at job time.

### PR baseline on Community Build

A push to main updates the configured project. For a PR the workflow uses a private project keyed by its number and the merge base with the target branch. It analyzes that base once, sets it as the specific-analysis baseline, then submits the PR head to the same Quality Gate as main. Both use `SONAR_TOKEN`, a user token for an account with Browse and Execute Analysis on the main project, and Browse, Execute Analysis and Administer on the private PR project. Automatic provisioning also requires Create Projects and a permission template that gives the account access to newly created PR projects. A 403 during project lookup requires correcting access to the named project. A permissions error fails the job before PR code is uploaded. The head scan imports Go coverage from the Linux suites, the Temporal preparation tool, and native macOS and Windows tests. The Windows Go report includes native PostgreSQL supervisor tests and preserves the coverage of both platform-specific and shared Go source files. The macOS and Windows service lifecycle tests install, restart and upgrade isolated nodes, then verify rollback to the last working build and purge their databases. The Go reports include the installer and the native service manager code executed by those commands. The Windows runner also tests its TypeScript tool scan against native executables and command shims, and includes that report in the Windows tooling coverage. The macOS and Windows coverage jobs run the four unpackaged Electron suites and contribute their renderer reports. The macOS job also imports native TypeScript coverage from the temporary Keychain round trip and the Mach-O comparison against `otool`. macOS uses its dedicated isolated runner and a temporary keychain for the Electron suite. It also exercises the Windows install-media builder with native wimlib and mtools. The test makes a temporary WIM with two fixture editions and checks that the FAT32 output contains only the Pro image and keeps the EFI boot path. The macOS job also imports Go coverage from the schema-stream probe after a sandboxed Electron renderer and a disposable iOS simulator verify ordered delivery across connection resets and TLS stalls. The Go reports also include the appnode and test server subprocesses started by the runner end-to-end tests and the fake CLI subprocesses started by the adapter contract tests. Separate reports include the graph-footprint and schema-clients Go tests and the schema client TypeScript tests. The ARM64 Linux coverage jobs run in separate disposable VMs so each suite can be retried independently. They cover Neo4j graph rebuild and resource limits, Temporal crash recovery in embedded and external modes and schema reconnects after resets over cleartext and TLS and after a TLS stream stalls past the client's watchdog, the installed node lifecycle through systemd, and the Electron desktop tests for first run, the shell, node survival across app restarts, and WebAuthn origin enforcement. Each job that needs PostgreSQL prepares the same checksum-verified archive once. The Linux integration job uses the Go fixture command and includes its execution in the native node report. Desktop test fixtures share that archive by hard link when the cache and the fixture are on the same volume. Each fixture independently verifies and extracts PostgreSQL and keeps its own database. The scanner requires all seven Linux integration coverage reports, including the Linux desktop keyring round trip and connection failure. The V8 coverage provider resolves renderer and shared UI coverage to the original TypeScript. Vite composes the shared UI package’s TypeScript source maps with the renderer maps. For coverage runs of the unpackaged app, the test command builds the renderer without JavaScript minification. Minification can collapse multiple executed statements into one generated statement and leave their original TypeScript lines without counts. The Electron main process disables V8’s JavaScript compilation tiers and compilation cache before any renderer starts to preserve detailed block counts. The packaging and release checks keep the normal production renderer build. The renderer tests save V8 counters after each shell test and before a page reload or restart so Chromium can release old scripts without losing their counts. The Linux, macOS and Windows jobs require executed lines in both source trees, in the Agents and System routes, in the project wizard after an Electron restart, and in the deferred workspace submission after the local node becomes ready. Workspace Vitest suites, the Node tooling tests, and the standalone governance, Mermaid and schema checks supply the remaining JavaScript and TypeScript coverage. The adapter contract suite includes the Node fixture process via Vitest's subprocess coverage. The fixture forwards only the coverage directory through the test launcher. The repository-pinned Node runs those tests and Node 24 runs the scanner.

In the workflow log, open **Report quality gate and new-code coverage** for the gate, whole-project coverage, changed-code coverage, and the open issue count on that revision. A stacked PR can report zero new conditions after its base advances. When that happens, record the changed lines and branches exercised by the native test report against the exact Git merge base, with the commit IDs and denominator. A zero denominator supplies no coverage percentage.

The PR's merge base and the default project's new-code period can cover different changes. Before merging a PR intended to fix a failed default-branch gate, compare its coverage with the failing condition and period shown on the default project's Quality Gate page. A private analysis against the same historical baseline can verify this before merge. Whole-project coverage is a separate measure shown in the same report.

The hosted Linux ARM64 Compose job builds the deployed Go node and exercises the desktop connection, backups, and restoration in fresh stacks. The scanner imports its desktop coverage alongside the native runner reports.

The Linux integration runner starts from a fresh clone per job. The job restores Go module and build caches keyed by the operating system, architecture, pinned toolchain and module manifests. Temporary compiler and linker files use the runner's disk so they leave memory available to the Go compiler. The complete integration suites run on every revision and produce fresh coverage reports.

The first-run Electron suite releases each finished installation before starting the next case. It uninstalls the isolated node, frees its database and PostgreSQL cache, and keeps the node logs and process records. Cases that test relaunch and reconnect keep their data until their final assertion. The macOS, Linux and Windows desktop jobs then upload node logs on failure and remove only the temporary directory created for that job attempt.

The merge-base scan uses the base commit’s exact committer timestamp in UTC for `sonar.projectDate`. The workflow searches analyses from that UTC day for the exact merge-base revision, so later scans do not displace the baseline.

## 4. What this does not replace

CodeQL (DIW-747), Diwan Semgrep rules, gitleaks, and osv-scanner stay the repository’s CI security gates. SonarQube is an additional quality and security dashboard; do not drop those controls when Sonar is green.

## 5. Agents: before a pull request

When `SONAR_PROJECT_KEY` (and `SONAR_TOKEN`) are set, every agent session that changes product or tooling code must treat Sonar as a **hard gate before opening a PR** ([AGENTS.md §3](../../AGENTS.md#3-how-to-work), [engineering standards §8](engineering-standards.md#8-before-you-open-or-update-a-pull-request)):

1. Finish the change, run `pnpm verify`, and self-review.
2. Push the task branch (without opening a PR yet), or run a local scan against the same project key and host.
3. Clear every **new-code** finding the change introduces: bugs, vulnerabilities, code smells, security hotspots, and Quality Gate failures (including new-code duplication and coverage when the gate tracks them).
4. Fix findings by correcting the code. Do **not** use `NOSONAR`, rule suppressions, skipped tests, or "open the PR and fix Sonar later".
5. Open or mark the pull request ready only when the branch’s new-code analysis is clean (CI `sonarqube` job and/or local scanner + project UI).

Local scan (same scope as CI; use Node 24 for the scanner when the repo `.nvmrc` is newer — see the workflow):

```bash
# Token and host from the owner’s environment (never commit them).
sonar-scanner \
  -Dsonar.projectKey="$SONAR_PROJECT_KEY" \
  -Dsonar.host.url="$SONAR_HOST_URL" \
  -Dsonar.token="$SONAR_TOKEN"
```

If Sonar is not configured yet, say so in the PR and still meet the same bar through `pnpm verify` and the engineering standards (complexity, await-in-loop, encoding, duplication, and the rest).

Owner tip: set a Sonar Quality Gate that fails on new issues and require the `sonarqube` check (once it has reported successfully) under branch protection when `main` is protected ([branch protection](branch-protection.md)). Until then this gate is **advisory for merge** but **mandatory for agents before they open a PR**.

For a same-repository pull request the workflow creates a private project for that PR and its merge base. It analyses the base once, assigns the same Quality Gate as the main project, and compares the PR head with that baseline. The PR check waits for the gate and reports new line and condition coverage. Its token needs permission to create and administer these private projects as well as read the main project's gate.
