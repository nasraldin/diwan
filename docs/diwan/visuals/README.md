# Visual guide to Diwan

[Architecture index](../../architecture/README.md) · [ADR-0036](../../adr/0036-supervision.md) · DIW-1016 · FR-120–583

Examples use synthetic data except for explicitly labeled exploratory timings. Each title opens the owning contract. The diagrams beside those contracts specify the exact transitions and exceptions.

## Try the cross-domain examples

Open [reviews.html](reviews.html) offline. Switch language and theme without losing input. All decisions are synthetic. The six panels correspond to the illustrated cases below.

1. Increase the first reservation from $40 to $55. The $50 available cannot cover it. Reset and verify a $32 final bill leaves $18.
2. Bring the edited revision up to date, then revoke the grant. A matching revision alone cannot authorize a save.
3. Deliver several copies of a reply, then expire the binding. Compare accepted decisions with callback count.
4. Test offline approval and then reconnect with a stale revision. Only a refreshed authorized action is eligible.
5. Expire the commercial term and deny the user grant independently. Compare new work with authorized export.
6. Compare confirmed, unknown and proven absent outcomes. Lose the current lease before retrying.

### [A delayed model invoice](../review-intelligence.md)

![Available for ordinary work · $300 cap · $45 protected](review-intelligence.svg)

A second $40 request waits. A duplicate receipt has no effect.

### [One workbook, two revisions](../review-tools.md)

![The owning device checks scope and version at each boundary](review-tools.svg)

The original stays intact until the owner accepts a matching write.

### [One decision across channels](../review-connections.md)

![One inbox record · three delivery routes · one accepted answer](review-connections.svg)

A delivery receipt acknowledges transport. Authority records the decision.

### [Continue a session on another device](../review-clients.md)

![A resource reference travels between clients. Permissions stay scoped.](review-clients.svg)

A different layout can preserve selection by item ID and discard stale actions.

### [Disconnected renewal](../review-governance.md)

![Community remains usable throughout commercial entitlement changes](review-governance.svg)

A license cannot supply a missing grant. A downgrade cannot remove a hold.

### [The reply was lost](../review-integration.md)

![Recovery of one external effect across two devices](review-integration.svg)

Even after restore, a late response from lease 7 cannot authorize another send.

## Try the Posta example

Download [lab.html](lab.html) with the download button on GitHub and open it in a modern browser. It works offline in English and Arabic. The language and theme buttons preserve edits. Reset restores the example. After a main-branch Pages deployment, open the site’s `supervision.html` path. This file sends no commands, stores no choices and needs no account.

1. Select Balanced, change the mission to 30 days and $600, then confirm a $20 daily average and a $90 recovery reserve. Requesting production still requires approval.
2. On Worker selection give affordability all the weight. Then set every weight to zero and verify that no candidate is selected.
3. On Budget put spending above verified progress. The forecast warns of an overrun. The amount and duration stay synchronized with Mission.
4. On Dashboard switch between Tasks, Decisions and Recovery. This separate day 12 fixture keeps its original $300 baseline.

## [Supervision layers](../supervision.md#who-makes-the-decision)

![The AI proposes, Rust checks and authorized runners execute.](layers.svg)

The AI proposes, Rust checks and authorized runners execute.

## [Portfolio hierarchy](../supervision.md#delegation-and-accountability)

![Marsa, Posta and Diwan share portfolio priorities. Only Posta is expanded to show six workers.](hierarchy.svg)

Marsa, Posta and Diwan share portfolio priorities. Only Posta is expanded to show six workers.

## [Mission editor](../supervision.md#mission-contract)

![Posta runs for 21 days with five workers and $300. Autopilot is explicit and production remains excluded.](mission.webp)

Posta runs for 21 days with five workers and $300. Autopilot is explicit and production remains excluded.

## [Four weekly plans](../supervision.md#rolling-plans)

![Read across one row for the current plan. Follow a column down to see goals become detailed work. Done assumes verified acceptance.](rolling.svg)

Read across one row for the current plan. Follow a column down to see goals become detailed work. Done assumes verified acceptance.

## [Agent ranking](../supervision.md#choosing-a-worker)

![Ahmed leads at 86.5 under the initial weights. Weight affordability alone to put the eligible local server first.](routing.webp)

Ahmed leads at 86.5 under the initial weights. Weight affordability alone to put the eligible local server first.

## [Budget simulator](../controls.md#reserve-before-dispatch)

![At 35% spent and 45% verified, the $300 example has $195 unspent and a linear estimate of $233.33.](budget.webp)

At 35% spent and 45% verified, the $300 example has $195 unspent and a linear estimate of $233.33.

## [Quality and rework](../controls.md#evidence-gates)

![A failed gate returns the candidate for repair and fresh evidence.](quality.svg)

A failed gate returns the candidate for repair and fresh evidence.

## [Health by layer](../continuity.md#when-a-live-agent-stops-making-progress)

![The Mac and its runner are healthy while a permission prompt blocks one task.](health.svg)

The Mac and its runner are healthy while a permission prompt blocks one task.

## [Marsad dashboard](../continuity.md#operator-view-and-away-mode)

![The day 12 snapshot separates verified progress, spending and plan. It is independent of the editable mission.](dashboard.webp)

The day 12 snapshot separates verified progress, spending and plan. It is independent of the editable mission.

## [Daily briefing](../continuity.md#daily-briefing)

![A digest highlights accepted work, recoveries, spend and the single outstanding release approval.](digest.svg)

A digest highlights accepted work, recoveries, spend and the single outstanding release approval.

## [Registry distribution](../registries.md#supervisor-views)

![36 memory, 48 runtime, 48 supervision, 60 security, 48 resource, 48 storage, 48 AI, 48 extension, 48 communication, 48 reliability, 48 distribution, 48 recovery, 48 identity, 48 UI, 48 session, 48 project, 48 environment, 48 quality, 48 delivery, 48 infrastructure, 48 interaction and 48 workflow views share authoritative records.](catalogue.svg)

36 memory, 48 runtime, 48 supervision, 60 security, 48 resource, 48 storage, 48 AI, 48 extension, 48 communication, 48 reliability, 48 distribution, 48 recovery, 48 identity, 48 UI, 48 session, 48 project, 48 environment, 48 quality, 48 delivery, 48 infrastructure, 48 interaction and 48 workflow views share authoritative records.

## [Personal presets](../setup.md#choose-a-preset)

![Lite can use Neo4j while retaining SQLite. Balanced wakes it only when needed.](presets.svg)

Lite can use Neo4j while retaining SQLite. Balanced wakes it only when needed.

## [Agent handoff](../transfer.md#portable-envelope)

![Agent A and task 42 survive the transfer from Mac to Linux. Epoch 13 supersedes epoch 12.](handoff.svg)

Agent A and task 42 survive the transfer from Mac to Linux. Epoch 13 supersedes epoch 12.

## [Project memory](../memory.md#seven-scopes)

![An authorized fix survives departure. Private history stays separate.](memory.svg)

An authorized fix survives departure. Private history stays separate.

## [Workspace layouts](../workspaces.md#built-in-workspace-styles)

![Majlis, Rukn, Studio and Marsad show the same project in different ways.](styles.svg)

Majlis, Rukn, Studio and Marsad show the same project in different ways.

## Try the security examples

[ADR-0037](../../adr/0037-security.md) · FR-152–167 · Planned capabilities. Download [security.html](security.html) from GitHub and open it locally. The Pages build places it at `security-lab.html` after deployment from main. The three examples are independent simulations. They never contact a device, read a file or change a policy.

1. Pause sharing. Request an extra folder and observe the local approval requirement.
2. Change Device owner from Off to Auto. Task still requires Notify. Set Project to Off and observe why changing hosts cannot help.
3. Select an untrusted build and remove VM availability. The step waits for a suitable runner. Switching to inert reading performs no workload execution.

### [Device ownership](../security.md)

![A team request meets independent local enforcement.](device.svg)

A team request meets independent local enforcement.

### [Sharing profile](../security.md#enrollment-and-local-control)

![The owner chooses resource limits and unattended access.](sharing.webp)

The owner chooses resource limits and unattended access.

### [Permission resolution](../security.md#permission-resolution)

![A device veto blocks automatic execution on that device.](permissions.webp)

A device veto blocks automatic execution on that device.

### [Isolation selector](../isolation.md)

![Minimum placement follows work, trust and sensitivity.](isolation.webp)

Minimum placement follows work, trust and sensitivity.

### [Untrusted input](../data-trust.md)

![The model can propose an operation. The original grant controls execution.](context.svg)

The model can propose an operation. The original grant controls execution.

### [Trusted surface](../data-trust.md#extensions-and-protected-views)

![Critical controls remain independent of generated layouts.](protected.svg)

Critical controls remain independent of generated layouts.

### [Recovery example](../security-operations.md)

![Restart only from clean evidence with a fresh lease.](incident.svg)

Restart only from clean evidence with a fresh lease.

### [Security Center](../security-operations.md#security-center-and-audit)

![Show scoped posture, incident status and approval changes.](security-center.svg)

Show scoped posture, incident status and approval changes.

### [Six execution levels](../isolation.md#six-execution-levels)

![Match the boundary to the workload and verify all required controls.](levels.svg)

Match the boundary to the workload and verify all required controls.

### [Stop and revoke](../security-operations.md#stop-and-revoke)

![Disconnected execution cannot renew its own grant. Confirm termination separately.](lease.svg)

Disconnected execution cannot renew its own grant. Confirm termination separately.

## Try the resource examples

Download [resources.html](resources.html) and open it locally or use `resource-lab.html` after site publication. Switch languages and themes. Select a profile, adjust RAM, compare API and build tasks, then withdraw consent or remove destination capacity. Reset restores Adaptive. The calculator illustrates a memory ceiling only. The actual scheduler checks all budgets and permissions.

## [Shared capacity and local veto](../resources.md)

![Shared capacity and local veto](resources.svg)

Follow a reservation from project priority to the final check on the runner.

## [Pressure and recovery](../resources.md)

![Pressure and recovery](pressure.svg)

Reduce admission before interrupting work. Restore capacity gradually.

## [Agent residency](../resource-lifecycle.md)

![Agent residency](residency.svg)

Keep the identity while releasing runtime resources.

## [Bounded presentation](../resource-lifecycle.md)

![Bounded presentation](window.svg)

Separate durable history from the visible list and its live subscriptions.

## [Ahmed withdraws capacity](../resource-operations.md)

![Ahmed withdraws capacity](rebalance.svg)

Moving two tasks requires permission, headroom and exclusive ownership.

## [Beta merge cost](../performance.md)

![Beta merge cost](event-cost.svg)

The isolated timing excludes rendering and transport. See DIW-1017.

## [Qualification schedule](../performance.md)

![Qualification schedule](endurance.svg)

Each duration answers a different question. These runs are planned.

## Try the storage examples

Download [storage.html](storage.html) and open it locally or visit `storage-lab.html` after site publication. Change agent load and batch size, compare context windows, preview local cleanup and move between dated Posta snapshots. Reset restores the synthetic fixtures. No project data is read or changed.

## [Storage engine](../storage.md)

![Storage engine](storage.svg)

Follow a typed request to its authority and dependent stores.

## [Data temperature](../data-lifecycle.md)

![Data temperature](tiers.svg)

Age is one input. Protect live work and pinned data.

## [Conversation window](../storage.md)

![Conversation window](messages.svg)

Open only the latest previews and seek older messages on demand.

## [Object sharing](../data-lifecycle.md)

![Object sharing](objects.svg)

Keep separate permissions even for identical content.

## [Team synchronization](../synchronization.md)

![Team synchronization](sync.svg)

Keep drafts local during disconnection and verify access on return.

## [Context assembly](../retrieval.md)

![Context assembly](context-assembly.svg)

Narrow authorized evidence to fit the selected model.

## [SQLite deep page measurements](../storage-benchmarks.md)

![SQLite deep page measurements](paging.svg)

Measured query timings in memory. Rendering and transport are excluded.

## Try the AI examples

Download [ai.html](ai.html) and open it locally or visit `ai-lab.html` after publication. Compare four illustrative scoring presets. Enable Local Only and raise quality above 86 to force a wait. Change the 30-day API assumptions and test model fit under a memory reserve. Reset restores synthetic inputs. No provider, device inspection or billing is involved.

## [AI engine](../ai-providers.md)

![AI engine](ai-engine.svg)

Grant a scoped capability without transferring credentials.

## [Phase routing](../ai-routing.md)

![Phase routing](ai-phases.svg)

Separate native tools, specialist work and independent review.

## [Context roles](../ai-context.md)

![Context roles](ai-layers.svg)

Protect mandatory input and reserve space for recovery.

## [Prompt reuse](../ai-context.md)

![Prompt reuse](ai-cache.svg)

Confirm actual cache hits from usage evidence.

## [Accepted cost](../ai-economics.md)

![Accepted cost](ai-cost.svg)

Count repeated work and verification.

## [Posta handoff](../ai-economics.md)

![Posta handoff](ai-handoff.svg)

Reconcile confirmed work before resuming on Linux.

## [AI connections](../ai-operations.md)

![AI connections](ai-connections.svg)

Show the source and units for every allowance.

## [Isolated evaluation](../ai-benchmarks.md)

![Isolated evaluation](ai-playground.svg)

Apply hard checks before comparing prices.

## Try the extension examples

Open [extensions.html](extensions.html) locally or use `extensions-lab.html` after publication. Vary shortlist and active count independently. Compare a project read grant with a team retry request. Filter eight sample contributions. Reset restores synthetic values. No real installation, pricing, access grants or network calls.

## [Hybrid runtime](../extensions.md)

![Hybrid runtime](ext-runtime.svg)

Select by execution risk and platform support.

## [Package review](../extensions.md)

![Package review](ext-install.svg)

A Git revision changes one dependency.

## [GitLab cutover](../extensions.md)

![GitLab cutover](ext-cutover.svg)

A normal update preserves the running version.

## [Two MCP roles](../tooling.md)

![Two MCP roles](ext-mcp.svg)

Posta pipeline investigation.

## [Progressive discovery](../tooling.md)

![Progressive discovery](ext-discovery.svg)

Illustrative funnel · excluded inventory stays private.

## [Rust review skill](../skills.md)

![Rust review skill](ext-skill.svg)

Load only the evidence needed for the current step.

## [Agent Productivity widget](../skills.md)

![Agent Productivity widget](ext-builder.svg)

Marsad · time and cost by authorized team.

## [Permission inspector](../extension-operations.md)

![Permission inspector](ext-permissions.svg)

GitLab · Posta only · example effective access.

## [Qualification workloads](../extension-benchmarks.md)

![Qualification workloads](ext-load.svg)

Independent test cohorts · targets only.

## Try the network examples

Open [network.html](network.html) locally or use `network-lab.html` after publication. Compare fixed and adaptive daily pulses. Vary event size and viewer interest. Inspect eight profiles. Simulate a failed repair with or without an eligible runner, sandbox or budget. An uncertain external effect always waits for reconciliation. Reset restores synthetic defaults. No network access, device discovery or permission changes.

## [One owner, four runners](../communication.md)

![One owner, four runners](net-fleet.svg)

Three projects · 25 agents · four control connections.

## [Outbound runner channel](../communication.md)

![Outbound runner channel](net-channel.svg)

The runner opens the control connection through an approved route.

## [Availability during a node outage](../communication.md)

![Availability during a node outage](net-ha.svg)

The elected authority fences old writers before accepting new work.

## [Marsad · Runner fleet](../network-recovery.md)

![Marsad · Runner fleet](net-health.svg)

Four connected runners · one blocked agent · one overloaded host.

## [Posta · Task 482](../network-recovery.md)

![Posta · Task 482](net-recovery.svg)

Illustrative recovery · Search engine · 32 of 50 steps confirmed.

## [Progressive event subscriptions](../network-streams.md)

![Progressive event subscriptions](net-filter.svg)

One viewer · illustrative rates per second · durable source retained.

## [Bounded connection queues](../network-streams.md)

![Bounded connection queues](net-pressure.svg)

Illustrative occupancy · protect urgent control at every level.

## [Agent message routing](../network-streams.md)

![Agent message routing](net-broker.svg)

Seven peers · logical paths before runner multiplexing.

## Try the reliability examples

Open [reliability.html](reliability.html) locally or use `reliability-lab.html` after publication. Vary unexplained memory growth, compare six diagnostic profiles, calculate optional log storage, exercise five repair scenarios, preview a bundle and explore outage budgets. Reset restores synthetic defaults. No collection, repair or transmission occurs.

## [Marsad · System health](../observability.md)

![Marsad · System health](obs-health.svg)

Illustrative fleet · Degraded · 26 days 14 hours since startup.

## [Who watches the Supervisor?](../observability.md)

![Who watches the Supervisor?](obs-watch.svg)

Single restart owner per boundary · optional external watchdog.

## [Posta · Task 482 · Illustrative trace](../telemetry.md)

![Posta · Task 482 · Illustrative trace](obs-trace.svg)

Serial request · 8.4 seconds · inference accounts for 69% of elapsed time.

## [Bounded flight recorder](../telemetry.md)

![Bounded flight recorder](obs-recorder.svg)

Illustrative capture · protect the incident window within a byte cap.

## [One incident · twelve affected tasks](../self-healing.md)

![One incident · twelve affected tasks](obs-cause.svg)

Verify common dependencies before grouping related alerts.

## [Diwan Recovery · Safe UI](../self-healing.md)

![Diwan Recovery · Safe UI](obs-safe.svg)

My Custom Studio 1.4.2 · three startup failures.

## [INC-00241 · Connector regression](../reliability-operations.md)

![INC-00241 · Connector regression](obs-incident.svg)

SEV-3 · 12 tasks · detected in 8 s · restored 42 s after detection.

## [Operating cost · $260 per month](../reliability-operations.md)

![Operating cost · $260 per month](obs-cost.svg)

Example attribution · observation accounts for 1.92% of total charges.

## [Measured p95 · one additional event](../reliability-benchmarks.md)

![Measured p95 · one additional event](obs-merge.svg)

Linux x64 · Node 26.15.1 · original merge only · 100 observations per size.

## [Retained memory · four patterns](../reliability-benchmarks.md)

![Retained memory · four patterns](obs-memory.svg)

Schematic trends at matched load · investigate rising post-idle minima.

## [Change impact · Agent Productivity widget](../reliability-benchmarks.md)

![Change impact · Agent Productivity widget](obs-impact.svg)

Illustrative merge blocked · frame p95 +15.6% and three retained listeners.

## Try the distribution examples

Open [distribution.html](distribution.html) locally or use `distribution-lab.html` after publication. Compare four representative installations, monthly delta traffic and rollback decisions. The default 80 MB example saves 29.44 GB each month. Try an untrusted candidate and an incompatible schema with newer writes. Reset restores the synthetic inputs. No downloads or device changes occur.

## [What runs on this device?](../distribution.md)

![What runs on this device?](dist-install.svg)

Four example plans · package estimates in the offline lab.

## [A/B activation](../distribution-updates.md)

![A/B activation](dist-slots.svg)

Example · configuration and live data remain outside executable slots.

## [Release expansion](../distribution-updates.md)

![Release expansion](dist-rings.svg)

Cumulative share of 10,000 eligible installations · stop at any failed gate.

## [Fleet Deployment Center](../distribution-deployment.md)

![Fleet Deployment Center](dist-fleet.svg)

100 devices · pause new admissions only where required.

## [One artifact · 1,000 devices](../distribution-deployment.md)

![One artifact · 1,000 devices](dist-mirror.svg)

Identical 80 MB payloads · local distribution still uses LAN bandwidth.

## [Changing the storage contract](../distribution-migration.md)

![Changing the storage contract](dist-schema.svg)

Four release windows · each transition requires verified evidence.

## [Uninstall · Keep Data](../distribution-migration.md)

![Uninstall · Keep Data](dist-remove.svg)

Illustrative ownership review · shared and user-owned paths stay protected.

## [Footprint Inspector](../distribution-benchmarks.md)

![Footprint Inspector](dist-size.svg)

Example · 46.2 MB to 51.8 MB · investigate a 12.1% increase.

## Try the recovery examples

Open [recovery.html](recovery.html) locally or use `recovery-lab.html` after publication. Compare retention and compression, move the timeline across 14:35, select six profiles, change device pressure, disconnect the off-site store and rehearse a deployment with an uncertain result. Reset restores all synthetic inputs. No device inspection, network, credential access or production effects.

## [Recovery Orchestrator](../recovery.md)

![Recovery Orchestrator](dr-engine.svg)

Native Rust · independent of the desktop, network, model and graph.

## [Recovery priorities](../recovery.md)

![Recovery priorities](dr-priority.svg)

Preserve unique data first · promote dependencies of active work.

## [Seven days · 84% less space](../recovery.md)

![Seven days · 84% less space](dr-storage.svg)

100 GB base · 2 GB daily change · cumulative GB before compression.

## [Storage destinations](../recovery.md)

![Storage destinations](dr-destinations.svg)

Check capabilities per adapter · keep failure domains independent.

## [Hosting and recovery sites](../recovery-profiles.md)

![Hosting and recovery sites](dr-sites.svg)

Each row shows a different failure domain and recovery path.

## [Offline recovery kit](../recovery-trust.md)

![Offline recovery kit](dr-kit.svg)

Keep separately from the primary machine and backup copies.

## [Progressive restore · 10 TB](../recovery-continuity.md)

![Progressive restore · 10 TB](dr-progress.svg)

Illustrative progress · verified work can resume before archive hydration.

## [Task Recovery Center](../recovery-continuity.md)

![Task Recovery Center](dr-tasks.svg)

Illustrative progress before failure · independently evaluate each task.

## [Posta · Recovery Diff Viewer](../recovery-continuity.md)

![Posta · Recovery Diff Viewer](dr-diff.svg)

Current to yesterday at 14:30 · preserve newer changes for review.

## [Recovery Center · Team Server](../recovery-operations.md)

![Recovery Center · Team Server](dr-center.svg)

Illustrative off-site disconnection · local protection continues.

## [Posta · Recovery timeline](../recovery-continuity.md)

![Posta · Recovery timeline](dr-timeline.svg)

Example · compare the final 86 minutes before deciding what to merge.

## Try the identity examples

Open [identity.html](identity.html) locally or use `identity-lab.html` after publication. Switch Nasr’s workspace, then use Ahmed’s separate Atlas fixture. Compare three grants, test the 12 GB ceiling, request production approval and remove Company A membership with an offline device. Check Company B still works. Reset restores all synthetic inputs. No accounts, network calls or actual permissions are involved.

## [Nasr · One local switcher](../identity.md)

![Nasr · One local switcher](iam-hub.svg)

Only the local vault sees the full account list.

## [Three sign-ins · Three audiences](../identity.md)

![Three sign-ins · Three audiences](iam-sessions.svg)

A local vault association cannot bypass corporate authentication.

## [One project · Four teams](../identity.md)

![One project · Four teams](iam-structure.svg)

Business units and departments are optional · access uses explicit grants.

## [Who keeps the agent?](../identity-sharing.md)

![Who keeps the agent?](iam-owners.svg)

Departure changes custody only where authorized.

## [Ahmed · Atlas](../identity-sharing.md)

![Ahmed · Atlas](iam-bindings.svg)

One personal source · three opaque execution identities.

## [Can a lesson move from A to B?](../identity-sharing.md)

![Can a lesson move from A to B?](iam-memory.svg)

A PostgreSQL incident stays private until a specific release is authorized.

## [Ahmed leaves Company A](../identity-administration.md)

![Ahmed leaves Company A](iam-exit.svg)

Revoke at the authority first · report disconnected devices separately.

## [Company A · Administration](../identity-administration.md)

![Company A · Administration](iam-admin.svg)

Example · only counters visible to the current administrator.

## [Majlis · Organization switcher](../identity-operations.md)

![Majlis · Organization switcher](iam-switch.svg)

Four independent windows · illustrative authorized counters.

## [My Privacy · Selected grants](../identity-operations.md)

![My Privacy · Selected grants](iam-privacy.svg)

Example · 3 organizations · 5 shared agents · 2 devices · 2 grants expiring soon.

## [100 organization contexts](../identity-benchmarks.md)

![100 organization contexts](iam-load.svg)

Local view lifecycle · server tasks remain independent.

## Try the workspace examples

Open [workspace.html](workspace.html) locally or use `workspace-lab.html` after publication. Type a draft, switch styles, adjust panels and preview Saha. Compare Install with Install and use. Reject a broken revision, roll back a valid update, then remove the active style. Change tokens and the number of affected rows. Enable routing and interrupt it. Test both languages and themes. Reset clears the in-memory simulation. No live data, packages or settings are modified.

## [Presentation boundaries](../ui-design.md)

![Presentation boundaries](ui-layers.svg)

Renderers consume contracts  /  Authority stays in the core.

## [Agent directory](../ui-design.md)

![Agent directory](ui-devices.svg)

One inspection command across input modes.

## [One run, four presentations](../ui-runtime.md)

![One run, four presentations](ui-state.svg)

Only the selected tree receives input.

## [Live activation](../ui-runtime.md)

![Live activation](ui-switch.svg)

Keep the last confirmed revision until the next one is healthy.

## [One million messages](../ui-runtime.md)

![One million messages](ui-window.svg)

Illustrative scroll position  /  Bounded rendering.

## [Trusted controls](../ui-runtime.md)

![Trusted controls](ui-trust.svg)

Even a failed layout leaves the host accessible.

## [Widget cost inspector](../ui-runtime.md)

![Widget cost inspector](ui-inspector.svg)

Synthetic samples  /  Example local limit of 8 ms per widget.

## [Style resolution](../ui-operations.md)

![Style resolution](ui-preferences.svg)

Use the first valid choice in this window.

## [A three-display scene](../ui-operations.md)

![A three-display scene](ui-scene.svg)

Illustrative arrangement  /  Display geometry stays local.

## [A blocked workspace change](../ui-benchmarks.md)

![A blocked workspace change](ui-impact.svg)

Illustrative values only  /  No production benchmark was run.

## Try the session examples

Open [sessions.html](sessions.html) locally or use `sessions-lab.html` after publication. Adjust a mission, context allocation, stream load and storage estimate. Transfer terminal control, withdraw permission and disconnect the runner. Compare recovery evidence, inspect Session Center entries and try all six profiles. Switch between English and Arabic and both themes. Reset restores synthetic inputs. No commands, network, credentials, files or actual grants are involved.

## [One session across devices](../sessions.md)

![One session across devices](ses-devices.svg)

Posta  /  One authorized generation per attachment.

## [One conversation, three paths](../session-chat.md)

![One conversation, three paths](ses-branches.svg)

Conversation 1042  /  New heads reference immutable history.

## [From archive to model](../session-chat.md)

![From archive to model](ses-context.svg)

Illustrative selection  /  Recheck sources at disclosure.

## [Ingest once, paint by frame](../session-streams.md)

![Ingest once, paint by frame](ses-stream.svg)

50 agents at 100 tokens per second  /  Illustrative workload.

## [Session presentation residency](../session-streams.md)

![Session presentation residency](ses-residency.svg)

Relative illustration only  /  The runner is accounted for separately.

## [One million messages](../session-streams.md)

![One million messages](ses-window.svg)

Illustrative scroll position  /  Bounded rendering.

## [Terminal 42  /  Exclusive input](../session-terminal.md)

![Terminal 42  /  Exclusive input](ses-control.svg)

One runner checks every write, signal and resize.

## [What survived the disconnect?](../session-recovery.md)

![What survived the disconnect?](ses-recovery.svg)

Use the strongest verified level  /  Hold any unresolved effects.

## [Session Center](../session-operations.md)

![Session Center](ses-center.svg)

Authorized scope  /  Two running, one waiting, one offline, one completed.

## [Active view ceilings](../session-operations.md)

![Active view ceilings](ses-profiles.svg)

Illustrative tuning seeds  /  Global Adaptive limits still apply.

## [Architecture council](../session-operations.md)

![Architecture council](ses-room.svg)

One permitted audience  /  Bound turns, duration and spend.

## [90-day endurance campaign](../session-benchmarks.md)

![90-day endurance campaign](ses-soak.svg)

Illustrative drift from baseline after matched idle periods  /  No measured results.

## Try the project examples

Open [projects.html](projects.html) locally or use `projects-lab.html` after publication. Inspect POS-142, move a task and compare board, table and workload. Test overlapping edits, a failed combined candidate, stale base and revoked approval. Adjust storage and profiles, then exclude a high-scoring solution that failed a gate. English and Arabic, light and dark. Reset restores synthetic fixtures. No repository, shell, real approvals or remote actions are involved.

## [Delivery under delegated authority](../projects.md)

![Delivery under delegated authority](pm-team.svg)

21 days   /   $300   /   Eight concurrent agent seats.

## [Optional project hierarchy](../projects.md)

![Optional project hierarchy](pm-hierarchy.svg)

Organization and portfolio link objectives to deliverables.

## [POS-142   /   OAuth refresh](../projects.md)

![POS-142   /   OAuth refresh](pm-task.svg)

Authentication   ·   Atlas on Runner 03   ·   In progress.

## [Dependency scheduling](../projects.md)

![Dependency scheduling](pm-dag.svg)

Parallel branches join only on verified evidence.

## [Coordinated change set](../project-git.md)

![Coordinated change set](pm-repos.svg)

Pin every revision and reconcile independent receipts.

## [Independent writable roots](../project-worktrees.md)

![Independent writable roots](pm-worktrees.svg)

Shared objects only inside one compatible trust domain.

## [Compatible workers in one trust domain](../project-worktrees.md)

![Compatible workers in one trust domain](pm-storage.svg)

Illustrative disk estimate  /  20 workers with 80% shareable dependencies.

## [Two agents plan the same edit](../project-conflicts.md)

![Two agents plan the same edit](pm-impact.svg)

POS-142 and POS-143   /   Shared symbol refresh_token().

## [PR 184   /   OAuth refresh](../project-integration.md)

![PR 184   /   OAuth refresh](pm-review.svg)

4 commits   /   8 files   /   +218 and −64   /   4 of 5 criteria verified.

## [Integration queue](../project-integration.md)

![Integration queue](pm-queue.svg)

Independent successes do not establish compatibility.

## [Recover a merged change](../project-integration.md)

![Recover a merged change](pm-rollback.svg)

Protect shared history and verify external state separately.

## [Posta 1.0   /   Day 12 of 21](../project-operations.md)

![Posta 1.0   /   Day 12 of 21](pm-forecast.svg)

Illustrative forecast  /  Delivery range crosses the deadline.

## Try the environment examples

Open [environments.html](environments.html) locally or use `environments-lab.html` after publication. Compare isolation, placement, disk reuse, admission, profiles, recovery and cleanup. Disable a device or remove proof of export. English and Arabic, light and dark. Reset restores synthetic inputs. No provider, shell or live project is accessed.

## [12 agents across 3 projects](../environments.md)

![12 agents across 3 projects](env-portfolio.svg)

Share verified inputs   /   Separate writing attempts.

## [Execution boundaries](../environments.md)

![Execution boundaries](env-levels.svg)

Match controls to risk before comparing costs.

## [Optional Marsa Bridge](../environment-providers.md)

![Optional Marsa Bridge](env-marsa.svg)

Independent products   /   Explicit consent.

## [Rust placement   /   Example scores](../environment-providers.md)

![Rust placement   /   Example scores](env-placement.svg)

All four candidates qualify here   /   Check consent again at dispatch.

## [Readiness and demand](../environment-provisioning.md)

![Readiness and demand](env-pool.svg)

Cancel speculative work when demand disappears.

## [Storage for 20 attempts](../environment-provisioning.md)

![Storage for 20 attempts](env-disk.svg)

3 GB image · 4 GB dependencies · 1 GB scratch · 85% shared dependencies.

## [Admission for 20 requests](../environment-resources.md)

![Admission for 20 requests](env-capacity.svg)

44 GiB available · 2 GiB and 1 core per job · 8 cores available.

## [Two previews on port 3000](../environment-resources.md)

![Two previews on port 3000](env-preview.svg)

Authenticated routes   /   Separate origins and leases.

## [Move an attempt safely](../environment-continuity.md)

![Move an attempt safely](env-transfer.svg)

Keep task identity across a change of device.

## [Takeover and release](../environment-continuity.md)

![Takeover and release](env-viewer.svg)

Read-only viewing never grants control.

## [Cleanup dry run](../environment-continuity.md)

![Cleanup dry run](env-cleanup.svg)

25.2 GB eligible after checks   /   21.3 GB protected.

## [Six environment profiles](../environment-operations.md)

![Six environment profiles](env-profiles.svg)

Adaptive by default   /   Security requirements remain independent.

## [Cross-platform test matrix](../environment-operations.md)

![Cross-platform test matrix](env-matrix.svg)

Illustrative native results   /   Release blocked.

## Try the quality examples

Open [quality.html](quality.html) locally or use `quality-lab.html` after publication. Explore the test budget, mutation outcomes, a stale 20/20 verdict, six quality profiles and the three-project Quality Center. Switch language and theme or reset the synthetic examples. No real checks, permissions or merges are affected.

## [Independent verification](../quality.md)

![Independent verification](qa-roles.svg)

Project owner sets requirements and policy.

## [POS-142   /   5 of 8 verified](../quality.md)

![POS-142   /   5 of 8 verified](qa-criteria.svg)

Offline delivery   /   Acceptance blocked.

## [Overnight supervisor exercise](../quality.md)

![Overnight supervisor exercise](qa-night.svg)

Illustrative timeline   /   Maintain the same task through transfer.

## [Mutation testing   /   100 changes](../quality-integrity.md)

![Mutation testing   /   100 changes](qa-mutation.svg)

Illustrative outcomes   /   100% line coverage.

## [Test reliability   /   Last 20 attempts](../quality-integrity.md)

![Test reliability   /   Last 20 attempts](qa-history.svg)

Teal = pass   /   Orange = failure   /   Purple = environment issue.

## [Candidate compared with baseline](../quality-regression.md)

![Candidate compared with baseline](qa-regression.svg)

Blue = reference   /   Teal = decrease   /   Orange = increase   /   Each row scaled separately.

## [Test impact analysis](../quality-regression.md)

![Test impact analysis](qa-impact.svg)

Expand incomplete dependency information   /   Always add mandatory cases.

## [Verification receipt   /   EV-2026-01482](../quality-review.md)

![Verification receipt   /   EV-2026-01482](qa-evidence.svg)

Illustrative receipt   /   Suite result alone cannot authorize integration.

## [Integration candidate   /   Main v120](../quality-review.md)

![Integration candidate   /   Main v120](qa-queue.svg)

Independent passes can mask a combined failure.

## [Visual regression   /   Project list](../quality-platforms.md)

![Visual regression   /   Project list](qa-visual.svg)

Check layout bounds even when the global pixel change is small.

## [Release blocked   /   14 of 18 passed](../quality-platforms.md)

![Release blocked   /   14 of 18 passed](qa-matrix.svg)

Native build, tests and UI   /   Same candidate.

## [Allocate review effort by risk](../quality-operations.md)

![Allocate review effort by risk](qa-cost.svg)

Illustrative ordering   /   Required controls remain mandatory.

## Try the delivery examples

Open [devops.html](devops.html) locally or use `devops-lab.html` after publication. Move through canary stages, vary the evidence and authority for recovery, compare six profiles and inspect three projects in Deployment Center. English and Arabic, light and dark. Reset restores synthetic data. No real grants, credentials or deployments are used.

## [Delivery Engine   /   Rust](../devops.md)

![Delivery Engine   /   Rust](cd-engine.svg)

Supervisor proposes · policy and target authority decide.

## [Three projects   /   Independent routes](../devops.md)

![Three projects   /   Independent routes](cd-projects.svg)

A release stays partial if any required component is unresolved.

## [Native, external and hybrid delivery](../devops-pipelines.md)

![Native, external and hybrid delivery](cd-pipelines.svg)

One versioned pipeline contract.

## [Posta release pipeline   /   Run 1842](../devops-pipelines.md)

![Posta release pipeline   /   Run 1842](cd-dag.svg)

Illustrative independent checks on a single build.

## [Promote the same digest](../devops-pipelines.md)

![Promote the same digest](cd-digest.svg)

Separate configuration and secret references by stage.

## [One GitOps writer](../devops-infrastructure.md)

![One GitOps writer](cd-gitops.svg)

Return to approved desired state through the same authority.

## [Staging plan   /   Estimated monthly spend](../devops-infrastructure.md)

![Staging plan   /   Estimated monthly spend](cd-plan.svg)

Illustrative budget: $100 · 4 creates · 2 updates · 0 destroys.

## [Example deployment authority](../devops-authority.md)

![Example deployment authority](cd-permissions.svg)

Scoped = existing grant · Plan = approved recovery only · Ask = fresh approval.

## [Blue-green deployment](../devops-recovery.md)

![Blue-green deployment](cd-blue.svg)

Verify green and preserve blue during the approved recovery window.

## [Posta   /   10% canary exposure](../devops-recovery.md)

![Posta   /   10% canary exposure](cd-health.svg)

Synthetic HTTP error rate   /   Stable versus candidate.

## [Expand → Migrate → Contract](../devops-recovery.md)

![Expand → Migrate → Contract](cd-schema.svg)

Preserve writes throughout the compatibility window.

## [INC-2048   /   Production](../devops-recovery.md)

![INC-2048   /   Production](cd-incident.svg)

Illustrative timeline   /   Service recovery and investigation are separate.

## Try the infrastructure examples

Open [infrastructure.html](infrastructure.html) locally or use `infrastructure-lab.html` after publication. Explore portfolio health, Kubernetes, impact, forecasts, service budgets, capacity and authorization. Synthetic data only. Toggle language or theme without losing changes. Reset restores defaults.

## [Continuous operations](../infrastructure.md)

![Continuous operations](inf-cycle.svg)

Posta  /  Morning briefing.

## [Inventory boundaries](../infrastructure-inventory.md)

![Inventory boundaries](inf-inventory.svg)

Only explicitly authorized bindings.

## [Diwan Node](../infrastructure-platforms.md)

![Diwan Node](inf-node.svg)

Independent permissions per device and module.

## [Single writer per field](../infrastructure-platforms.md)

![Single writer per field](inf-writers.svg)

Send the proposal to the controller of record.

## [Bounded runbook](../infrastructure-authority.md)

![Bounded runbook](inf-permission.svg)

Stop at any missing prerequisite.

## [Safe maintenance](../infrastructure-operations.md)

![Safe maintenance](inf-maintenance.svg)

One batch at a time.

## [Blast radius  /  Synthetic users](../infrastructure-inventory.md)

![Blast radius  /  Synthetic users](inf-impact.svg)

Independent scenarios · counts may overlap.

## [Infrastructure Center](../infrastructure-operations.md)

![Infrastructure Center](inf-center.svg)

Servers shown as bars · monthly cost in USD.

## [Storage runway](../infrastructure-intelligence.md)

![Storage runway](inf-disk.svg)

500 GB · constant growth of 4 GB per hour.

## [Posta API  /  99.95%](../infrastructure-intelligence.md)

![Posta API  /  99.95%](inf-slo.svg)

30 days · eligible downtime in minutes.

## [Digital twin  /  CPU demand](../infrastructure-intelligence.md)

![Digital twin  /  CPU demand](inf-capacity.svg)

Bars normalized to 104% · saturation at 100%.

## [Monthly opportunities](../infrastructure-intelligence.md)

![Monthly opportunities](inf-cost.svg)

Bars show potential savings · USD 676 total.

## Try the interaction examples

Open [interaction.html](interaction.html) locally or use `interaction-lab.html` after publication. Explore the inspector, pixel volume, delivery proof, lost Save response, grants, takeover, semantic recovery, visual matrix and session center. Switch Arabic or English, theme and reset. The synthetic lab cannot capture, control, grant access or issue commands.

## [Interaction Engine](../interaction.md)

![Interaction Engine](int-engine.svg)

Choose an eligible surface and prove the business outcome.

## [Nine logical browser sessions](../interaction-surfaces.md)

![Nine logical browser sessions](int-browser.svg)

Separate project identities and storage.

## [Isolated workspaces](../interaction-surfaces.md)

![Isolated workspaces](int-desktop.svg)

No implicit host input, clipboard or file sharing.

## [Protected sign-in](../interaction-authority.md)

![Protected sign-in](int-auth.svg)

Keep secrets outside observations and evidence.

## [Transfer input control](../interaction-authority.md)

![Transfer input control](int-control.svg)

Revocation and emergency stop remain available locally.

## [Posta visual inspector](../interaction-vision.md)

![Posta visual inspector](int-inspector.svg)

Only permitted values leave the worker.

## [Incremental screen processing](../interaction-vision.md)

![Incremental screen processing](int-delta.svg)

Synthetic 1080p workload at 2 fps for eight hours.

## [Posta QA and Diwan regression checks](../interaction-vision.md)

![Posta QA and Diwan regression checks](int-regression.svg)

The baseline requires independent review.

## [What proves delivery?](../interaction-continuity.md)

![What proves delivery?](int-evidence.svg)

Posta test reference 4821.

## [Lost Save response](../interaction-continuity.md)

![Lost Save response](int-journal.svg)

ERP purchase request PR-4821.

## [Semantic recovery](../interaction-operations.md)

![Semantic recovery](int-heal.svg)

A new label can change the effect.

## [100 agents and limited execution slots](../interaction-operations.md)

![100 agents and limited execution slots](int-pool.svg)

Logical demand and physical capacity are separate.

## [Interaction Center](../interaction-operations.md)

![Interaction Center](int-center.svg)

Open live views only on authorized demand.

## Try the workflow examples

Open [workflow.html](workflow.html) locally or use `workflow-lab.html` after publication. Explore branching, catch-up, duplicate invoices, retry delays, approvals, run status and backend evaluation. Switch language or theme without losing edits. Reset restores synthetic defaults. No live operations.

## [Workflow Engine](../workflows.md)

![Workflow Engine](wf-engine.svg)

One typed contract from authoring to proof.

## [One execution authority](../workflows.md)

![One execution authority](wf-runtime.svg)

Candidate placement only. Never dispatch from two engines..

## [Posta issue resolution](../workflow-authoring.md)

![Posta issue resolution](wf-compiler.svg)

The same draft can be edited in English, Arabic or on the canvas.

## [Execution patterns](../workflow-authoring.md)

![Execution patterns](wf-patterns.svg)

Bound control flow and preserve independent progress.

## [Durable event routing](../workflow-events.md)

![Durable event routing](wf-events.svg)

One accepted envelope can feed multiple authorized consumers.

## [Compensating a failed deployment](../workflow-recovery.md)

![Compensating a failed deployment](wf-saga.svg)

Verify ownership and newer writes before each reverse action.

## [Posta 2.4.0](../workflow-authority.md)

![Posta 2.4.0](wf-approval.svg)

Approval is bound to the exact candidate.

## [Run 4821   ·   Posta issue 127](../workflow-operations.md)

![Run 4821   ·   Posta issue 127](wf-timeline.svg)

Fenced reassignment preserves verified progress.

## [Visible canvas](../workflow-authoring.md)

![Visible canvas](wf-viewport.svg)

Detailed controls only inside the active viewport.

## [Overlapping starts](../workflow-scheduling.md)

![Overlapping starts](wf-overlap.svg)

Two-hour work requested hourly. Replacement requires a verified safe stop..

## [Version boundaries](../workflow-runtime.md)

![Version boundaries](wf-versions.svg)

Publication moves new admissions. Existing runs retain their plan..

## [Durable waits](../workflow-runtime.md)

![Durable waits](wf-waits.svg)

Worker activity is intermittent. State survives the gaps..

## [Shadow candidate](../workflow-operations.md)

![Shadow candidate](wf-optimization.svg)

Synthetic comparison. No live dispatch..

## [90-day endurance target](../workflow-benchmarks.md)

![90-day endurance target](wf-endurance.svg)

Illustrative retained memory after warmup at fixed load.

## Maintaining the examples

Verify AI eligibility, refusal, cost, memory and reset in both languages and themes. Keep image names unique across contracts.

Verify the four storage examples in both languages and themes at narrow and wide widths. Check reset, cleanup preview, context totals and the December regression.

Check the resource calculator at narrow and wide widths in Arabic and English. Exercise all six profiles, zero fit, both independent transfer refusals and reset. Keep the fixture offline and the site copy identical.

Use the same capture settings for [security.html](security.html) and section IDs sharing, permissions and isolation. Validate all four verdicts, unavailable isolation, local withdrawal, both languages and both themes.

Edit the SVG sources directly. Each includes its own light and dark palette, title and description. Preserve the labels when changing color. The four WebP previews come from the section elements in [lab.html](lab.html). For reproducible captures use English, dark appearance, a viewport of 820 × 1000 CSS pixels, scale 1 and Reset. Capture each section by its ID (mission, routing, budget, dashboard) and save as WebP with the matching filename. Check Arabic and English at 360 and 820 pixels in both themes. Run the [site tests](../../../website/README.md) and documentation checks.
