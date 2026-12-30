# QA and execution environments

[ADR-0055](../adr/0055-workflows.md) requires [isolated workflow qualification](../diwan/workflow-benchmarks.md).

[ADR-0054](../adr/0054-interaction.md) binds [visual QA](../diwan/interaction-vision.md) to [isolated sessions](../diwan/interaction-surfaces.md).

[ADR-0052](../adr/0052-delivery.md) extends FR-69 with [project pipelines](../diwan/devops-pipelines.md), [production controls](../diwan/devops-authority.md) and [qualification](../diwan/devops-benchmarks.md).

[ADR-0051](../adr/0051-quality.md) extends FR-68 through [independent verification](../diwan/quality.md), [integrity checks](../diwan/quality-integrity.md) and [qualification](../diwan/quality-benchmarks.md). Distinguish quality profile, autonomy and mandatory evidence floors.

**[Security target](../diwan/isolation.md).** Use mandatory isolation for execution. Do not treat worktrees or browser profiles as containment.

**[Supervision target](../diwan/controls.md#evidence-gates).** Bind evidence to the candidate digest and environment. Separate independent acceptance from release authority.

**Status:** accepted Community scope; not implemented beyond the existing runner/worktree foundation. Requirements FR-65, FR-68 and FR-69. [Edition boundary](../23-editions-and-commercial-boundary.md).

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#quality-engine). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## 1. Isolated execution

A git worktree separates file changes, but is not a complete operating-system isolation boundary. Community must support containers, virtual machines and remote runners for work that needs stronger isolation or a different platform.

Tart, QEMU, containers, Android SDK and xtool are integration targets where their host, guest, licence and hardware requirements allow. They are not interchangeable, and naming them does not approve bundling or installation. Each environment adapter must declare its supported hosts, guest/toolchain versions, capabilities and limitations. An Android emulator is not an iOS test device; a remote runner does not remove the destination platform's build/signing requirements.

Environment setup should record the image/toolchain, allowed network access, resource limits, workspace mounts, secret injection and cleanup policy. Main clones remain protected. Agent processes must not gain access to the runner's credentials or another run's files merely because both share a host.

## 2. QA Engine

Community includes automated end-to-end testing and manual test cases for web, desktop and mobile software. QA connects requirements to test cases, executions, failures and evidence.

| Record | Required context |
|---|---|
| Test case | Expected result, steps or automation reference and linked acceptance criteria |
| Execution | Source revision, environment, runner/device, timestamps and outcome |
| Evidence | Producing execution, source revision, artifact location and access restrictions |
| Manual result | Person recording it, observed result and supporting evidence |

An agent saying “passed” is not evidence. Keep process success separate from test success and task Done. New commits invalidate evidence where its revision no longer matches. Missing, cancelled and unavailable tests must not appear as passed. QA must preserve failed executions and make retries traceable rather than replacing the failure history.

Enterprise may add organisation-wide test policy, certification workflows and formal retention. Manual cases, automated tests, ordinary evidence and export remain Community.

### Browser automation tools

Diwan agents can use multiple browser tools through a shared, policy-controlled interface. Playwright is the planned default for repeatable web tests. [ego-lite](https://github.com/citrolabs/ego-lite) is a selected optional integration target for agent-driven browsing, exploratory checks and authenticated web workflows. Neither integration is implemented yet.

The browser-tool adapter handles session creation/resumption, page snapshots, navigation, interaction, file transfer, evidence capture, cancellation and cleanup where the provider supports them. Diwan selects a tool using the requested capabilities and available runner, applies project permissions and records the outcome. A successful click or script exit does not prove that a test assertion passed or that an external change completed.

Use dedicated project/test profiles and authorised accounts. Never import a person's everyday browser session into a shared workload. Separate browser Spaces must not be treated as proof of separate credentials or an operating-system sandbox. Human takeover follows the same exclusive-input rules as other live environments.

The ego-lite integration must declare the installed browser/runtime version, supported host platforms and actual capabilities. Verify its separate browser distribution terms, offline setup and unattended operation before packaging or advertising support. If unavailable, select another compatible browser tool or report the missing capability. These checks belong to the adapter; they must not bypass Diwan's policy or evidence requirements. See [implementation task P17](../superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md#p17-discover-and-execute-existing-test-frameworks).

## 3. DEV, QA, PP and PROD

Community supports multiple named environments, including DEV, QA, PP and PROD, without an edition quota. An environment identifies its target, connection, deployment history and quality/approval gates. A run sandbox is temporary execution space; a delivery environment is a deployment target. Keep their identities and permissions separate.

Connectors execute deployments through explicit authority and policy checks. Bind the artifact, source revision and evidence to the deployment under review. A test in DEV must not satisfy a PROD gate simply because it has the same task key. Show failures and partial deployments honestly; retries must avoid repeating a completed destructive step. Define rollback or recovery for each connector rather than promising universal rollback.

Enterprise adds central environment policy and formal change-management controls. Creating an environment, using a production gate or deploying safely must not require Enterprise.

## 4. Acceptance evidence

Prove sandbox isolation and cleanup, repeatable environment preparation, automated and manual result traceability, stale-evidence rejection, an authorised promotion across environments, denied unauthorised production changes, and recovery after an interrupted deployment. Record the supported platform matrix and run real-device checks where emulation cannot prove the requirement.

## Detailed domain specifications

- [Managed execution](execution-environments.md): isolation defaults, selectable providers, persistence and live control.
- [Devices and toolchains](devices-and-toolchains.md): official Android, Xcode/xtool paths and offline provisioning.
- [Quality Engine](quality-engine.md): plans/cases, framework adapters, presets and gates.
- [Delivery and releases](deployment-and-releases.md): real infrastructure, GitOps and immutable promotion.

These are approved target requirements. Existing worktree/run code does not yet provide the full managed runtime.
