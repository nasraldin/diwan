# Changelog

Every change people using the app would notice, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). A pull request adds its lines under Unreleased; a release turns them into its version's section ([docs/16 §2](docs/16-conventions.md#2-git)).

## Unreleased

### Added

#### Node

- Generated clients can now start and control runs, read run events, enrol and revoke machines, and list machines and provider accounts ([#166](https://github.com/nasraldin/diwan/pull/166)).

- On the same machine, the node answers through a local socket (or a named pipe on Windows) by default, so other users and browser pages cannot reach it over a network port ([#109](https://github.com/nasraldin/diwan/pull/109)).

#### Command line

- **Breaking change for earlier local installations, including beta.89.** Stop the old service and runner, verify separate backups of data and credentials, and retire the old service before a fresh setup. Existing data stays on disk and does not appear in the new node. Setup blocks on previous installation markers or an incompatible service configuration. A newer configuration requires its matching program. To recover, use the matching earlier build and backup. See the [clean installation guide](https://github.com/nasraldin/diwan/blob/main/docs/user-guide/update-and-uninstall.md#clean-installation-for-the-service-rename) ([#177](https://github.com/nasraldin/diwan/pull/177)).

- Running work on an enrolled machine now requires [local authorization](https://github.com/nasraldin/diwan/blob/main/docs/platform/node-service.md#local-runner-authorization) for every attempt. Configure `--authorize-run` or `DIWAN_RUN_AUTHORIZER` on the runner before starting work. You can pause or stop an attempt during local approval. If the runner has yet to confirm a stop, keep tracking the same attempt ([#177](https://github.com/nasraldin/diwan/pull/177)).

- Use `diwan` on macOS, Linux and Windows. The standalone downloads, help, MCP identity and machine enrolment now use the same name. On Linux the desktop launcher moves to `diwan-desktop`. The service uses a fresh `diwan-node` namespace for installation, storage and credentials ([#177](https://github.com/nasraldin/diwan/pull/177)).

- The node binary exposes every API method as a command, with `--json` for scripts, plus offline `status`, `start`, `stop`, `logs` and `doctor` when the node is stopped; sign-in without a browser works with a recovery code ([#111](https://github.com/nasraldin/diwan/pull/111)).
- An agent can call the node with the same methods as the command line. A method that agent may not use is not offered ([#129](https://github.com/nasraldin/diwan/pull/129)).

#### Desktop app

- Require a password and recovery-code confirmation during owner setup. Show recent failed runs in Home and report run-control or setup failures with a way to retry. Include the app icon in the packaged About window ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Open the desktop UI workflows from their regular pages, including Board lifecycle tabs, Inbox, Assistant, Settings, and System. The New project wizard carries its draft into the provisioning walkthrough ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Refine the Home and workspace setup previews for the original Assistant and onboarding flows ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Apply the chosen accent to Home’s provider usage meter and the active status palette to Run’s acceptance criteria ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Reconcile the Extensions, Terminal and theme editor previews with the desktop review, picker and confirmation states ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Match the Settings dialog previews for search, keyboard, notification routing, agent defaults, appearance, security and privacy ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Add the full-page Settings preview with policy scopes, overrides, notification routing, skills, devices and activity ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Keep first-run conversation, form controls and sign-in messages within narrow desktop windows ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Match the Run and docked Terminal previews to the desktop timeline, takeover, transcript and resize states ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Match the Agents live runs, provider chains, account setup and runner states to the desktop design ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Match the desktop System Controls previews for Processes, Resources, Licences and Modules, including the install review and refusal screens ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Recreate the desktop cover and both onboarding exploration layouts with a live location choice and language switch ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Match Languages & Text to the desktop language wizard, editor, and import and publish review states ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Match the Usage and Activity previews to the desktop charts, account cards, budget states and year-long activity grid ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Give the Assistant preview a docked Home layout, a full conversation view, and anchored composer controls for models, scope, machine and Connections ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Refine the New Project wizard layout, first-commit switches and agent profile selection. The preview can resume a kept draft and show provisioning progress, conflict and retry states ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Rework the System Status and Members previews with a process table, service confirmations, member invitations and a full-window sign-in screen ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Expand Lifecycle previews with finding evidence, editable automations, specification coverage, rollback steps, agent comparison and discussion threads ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Walk through the Workspace Overview checklist from the first step, see machine enrolment and connection states, and open a project draft from the Assistant ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Bring the desktop Board preview in line with the Figma column and list layouts, including filters, loading and drag feedback ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Rework the Home, Command Palette, plan and app-wide installation previews to match their Figma layouts and states ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Expand Desktop design previews with interactive task, run, Settings, Assistant, Inbox, Usage, Library, project setup, and service setup states ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Desktop design previews and app-level pages fill the space beside the sidebar on wide windows ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Multiline form fields match the desktop input styles and stay within their form columns in English and Arabic ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Open Desktop design previews from the command palette to walk through plan approval, project provisioning, lifecycle, language packs and other desktop flows using examples. Settings search opens matching controls, and app-level navigation groups Workspaces, System, Members, Machines, Usage and Settings ([#149](https://github.com/nasraldin/diwan/pull/149)).

- The Inbox separates items that need you from updates, folds updates about one task into a thread, and shows the connection status when it goes offline ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Find a run by task key in the command palette. Runs needing attention appear first when you open it, and you can carry any query into the Assistant's composer ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Draft a new project, repository import or local project in the New project wizard. Review its settings and keep the draft while you work in the same workspace ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Rebuild the central `@diwan/tokens` and `@diwan/ui` design system packages from the Figma *Diwan — Design System* library (`Readex Pro` + `IBM Plex Mono` by default; Settings lets you choose the English, Arabic and code fonts from the bundled open-licence font options, and the terminal font from 11 Nerd Fonts installed on the Mac, CaskaydiaCove by default, 7 variable collections, 8 colour modes, 6 accent palettes, plummy glass shadows, charts, command palette, shell overlays, work/form/pattern cards) and implement desktop shell, Home digest, Board, Agents & Runs, Usage, New Project wizard, Library, System & Settings screens backed by the node API ([#149](https://github.com/nasraldin/diwan/pull/149)).
- First run, sign-in, assistant avatars and desktop package icons use the five-petal Diwan Bloom ([#148](https://github.com/nasraldin/diwan/pull/148)).
- First run follows the approved Figma screens: the agent-freedom step lists what agents do alone under each preset (with *Reset to Balanced*) and gets its own *Fine-tune actions* page in Step by step; the sidebar shows what you answered so far; the logo carries the Diwan wordmark; a globe menu switches the language; the window uses the corner glow backdrop; and the assistant introduces itself by name. Running tests and CI is a policy action of its own (`ci.run`, low risk) ([#149](https://github.com/nasraldin/diwan/pull/149)).
- On macOS the menu bar has the Diwan app menu in the app's language, with *Settings…* (⌘,) that opens Settings once you are signed in, plus Edit, View and Window menus ([#149](https://github.com/nasraldin/diwan/pull/149)).
- *About Diwan* opens a dedicated About window (icon, version, build date, *Copy version info*, copyright). *Check for Updates…* is in the app menu and on that window; until automatic updates ship it says so honestly ([#149](https://github.com/nasraldin/diwan/pull/149)).
- A workspace's Overview walks you through setting it up: this machine and its tools, your machines (with a one-time code to add one when the app runs on a server), and agent accounts. Each step ticks itself off from what the node reports, steps that need features not built yet stay locked with the reason, and the sidebar shows how far setup has got. Once done, Overview becomes the workspace dashboard ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Home always shows *Needs you* (waiting and failed runs, or an *All clear* empty state with *Open board*), a *Since you last looked* digest of real finished runs, a paused banner when every run is paused, and a locked *Ready queue* under *Usage today* until the board dispatcher lands. Approvals, agent questions and the Manager retro stay out until their backends exist ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Ask is named after the character you choose in Settings, Robot by default, and the list shows each face beside its name. Account and Machines open inside the sidebar. The command palette list scrolls. Ask and Inbox stay open until you close them. Switching the first-run layout moves only the page ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Continue on the lock screen goes to Home without a second startup screen. When no password was set, Sign in does not say so ([#149](https://github.com/nasraldin/diwan/pull/149)).
- Pages fill the area beside the sidebar. Buttons, fields and cards share one set of sizes, and Usage no longer reserves a column when there are no accounts ([#149](https://github.com/nasraldin/diwan/pull/149)).

- Windows restarts the node up to three times when the service reports a startup failure. Desktop setup finds the protected service helper in either Windows Program Files folder and reports an error if it cannot prepare the helper ([#131](https://github.com/nasraldin/diwan/pull/131)).
- When you switch from the local node to another server, the desktop checks the owner on the selected server ([#131](https://github.com/nasraldin/diwan/pull/131)).
- The macOS node preserves both authentication keys and stops with [recovery instructions](docs/platform/node-key-recovery.md) if its legacy file conflicts with Keychain ([#131](https://github.com/nasraldin/diwan/pull/131)).

- On this Mac the app installs or finds the node and leaves it running when you quit, so a run in progress and the API keep going. You can connect this machine from Start a run and choose a home folder for its runner. The dialog scrolls in short windows. Existing nodes can adopt desktop passkey settings, and Windows can request administrator approval for local node setup. The app no longer carries its own database, workflow engine or Node.js ([#131](https://github.com/nasraldin/diwan/pull/131)).
- The app runs its own server, database and workflow engine on your Mac, so it works with no separate server ([#26](https://github.com/nasraldin/diwan/pull/26)).
- A packaged macOS app with all of that inside ([#31](https://github.com/nasraldin/diwan/pull/31)).
- The app's window: sidebar, navigation and the run terminal ([#35](https://github.com/nasraldin/diwan/pull/35)).
- First run: create the owner account, then sign in with a password, recovery codes or a passkey ([#46](https://github.com/nasraldin/diwan/pull/46)).
- A usage view: today's usage, by account ([#48](https://github.com/nasraldin/diwan/pull/48)).
- Packages for Linux (AppImage and .deb) and Windows (installer), each for x64 and arm64 ([#70](https://github.com/nasraldin/diwan/pull/70)).
- The app works on Linux: it starts everything it needs with no Docker, keeps its secret key in your desktop's keyring, and walks you through first run and sign-in as on macOS ([#85](https://github.com/nasraldin/diwan/pull/85)).
- Releases: each version comes with installers for macOS (signed and notarised), Windows and Linux, a list of what changed and checksums to verify the downloads ([#86](https://github.com/nasraldin/diwan/pull/86)).

#### Server

- Running the server with Docker Compose uses the Go node for the API, with the same backups and restore, and the API stays on this machine or the tailnet unless asked to publish it further ([#130](https://github.com/nasraldin/diwan/pull/130)).
- The Go node serves workspaces, the owner profile and today's usage (same behaviour as the TypeScript server's routes) ([#107](https://github.com/nasraldin/diwan/pull/107)).
- The server: its API, its PostgreSQL database, the event history and live updates ([#18](https://github.com/nasraldin/diwan/pull/18), [#58](https://github.com/nasraldin/diwan/pull/58)).
- The owner account, sign-in and device sessions ([#24](https://github.com/nasraldin/diwan/pull/24)).
- Running the server yourself with Docker Compose, reachable over Tailscale, with backups ([#30](https://github.com/nasraldin/diwan/pull/30), [#61](https://github.com/nasraldin/diwan/pull/61)).
- The Go node keeps the same event history and live updates: append, replay, resume and a stream that several API copies can share ([#108](https://github.com/nasraldin/diwan/pull/108)).

#### Runner and agents

- The Go node authenticates runners over the channel, enrolls them and sends them runs ([#115](https://github.com/nasraldin/diwan/pull/115)).
- The Go node can act as a runner: it enrolls a machine from the command line, keeps its key, reconnects after an outage and replays the events it stored on disk ([#124](https://github.com/nasraldin/diwan/pull/124)).
- The Go node's runner prepares a sandbox for each task, runs Git only through a hardened path that turns off every driver a repository can name, reports the tools installed on the machine and removes secrets it has been told about from its log ([#125](https://github.com/nasraldin/diwan/pull/125)).
- The Go node can run Claude Code as an agent: it checks the installed version, starts it with settings of the runner's own, passes on its questions, refuses actions it has not been allowed, and stops or pauses it on request ([#126](https://github.com/nasraldin/diwan/pull/126)).
- The Go node can run Codex as an agent: it checks that the installed Codex CLI is the supported version, carries a run across turns with the same thread, passes on its questions, stops or pauses it on request, and tells a usage limit (with the time it resets) from a sign-in problem ([#127](https://github.com/nasraldin/diwan/pull/127)).
- The Go node's runner can run a task to a checkpoint: it starts the agent in a sandbox, keeps the run's events until the server has stored them, pauses or stops the run on request, and continues a paused run from the note it left ([#128](https://github.com/nasraldin/diwan/pull/128)).

- The runner, which registers a machine, finds its coding tools, runs agents in a home folder and streams their logs ([#29](https://github.com/nasraldin/diwan/pull/29)).
- Claude Code as an agent: headless runs, events, usage and rate-limit detection ([#32](https://github.com/nasraldin/diwan/pull/32)).
- Codex as an agent, with the same ([#34](https://github.com/nasraldin/diwan/pull/34)).
- The policy engine, which decides what an agent may do, with scopes, locks and an explanation for each decision ([#36](https://github.com/nasraldin/diwan/pull/36)).

#### Contracts and shared packages

- The shared data shapes and the API description (OpenAPI), with a Swift client ([#12](https://github.com/nasraldin/diwan/pull/12), [#60](https://github.com/nasraldin/diwan/pull/60)).
- Design tokens for the web and Swift, from the design library ([#14](https://github.com/nasraldin/diwan/pull/14)).
- English and Arabic text for the whole interface, and a check that every translation keeps its placeholders ([#15](https://github.com/nasraldin/diwan/pull/15), [#59](https://github.com/nasraldin/diwan/pull/59), [#25](https://github.com/nasraldin/diwan/pull/25)).

#### Design

- The design system and its component library ([#4](https://github.com/nasraldin/diwan/pull/4), [#6](https://github.com/nasraldin/diwan/pull/6)).
- First run designs ([#3](https://github.com/nasraldin/diwan/pull/3), [#5](https://github.com/nasraldin/diwan/pull/5)).
- The Notch companion: characters, styles, icons and the glass system ([#19](https://github.com/nasraldin/diwan/pull/19), [#47](https://github.com/nasraldin/diwan/pull/47), [#54](https://github.com/nasraldin/diwan/pull/54), [#57](https://github.com/nasraldin/diwan/pull/57)).
- iPhone and iPad layouts, the language settings screen, and end-to-end prototypes ([#63](https://github.com/nasraldin/diwan/pull/63), [#65](https://github.com/nasraldin/diwan/pull/65)).
- Web sign-in and pairing, and responsive Home, Board, Approvals and Assistant ([#66](https://github.com/nasraldin/diwan/pull/66)).

#### Documentation

- A user guide: installing on macOS, Windows and Linux, first run and everyday use, step by step with screenshots ([#87](https://github.com/nasraldin/diwan/pull/87)).
- This changelog, kept current by a check on every pull request ([#79](https://github.com/nasraldin/diwan/pull/79)).
- The product's documents: first run, projects, the Assistant, iPad and Android plans, and the platform architecture and delivery plan ([#1](https://github.com/nasraldin/diwan/pull/1), [#2](https://github.com/nasraldin/diwan/pull/2), [#49](https://github.com/nasraldin/diwan/pull/49), [#56](https://github.com/nasraldin/diwan/pull/56)).
- Languages the owner adds, and custom interface text ([#17](https://github.com/nasraldin/diwan/pull/17)).
- Open source under Apache-2.0, with contributing and security policies ([#37](https://github.com/nasraldin/diwan/pull/37)).
- Designs and plans for one desktop window on every operating system, shell panels (notifications and a side workspace) and project navigation, and the rule that the product's name lives in one place ([#72](https://github.com/nasraldin/diwan/pull/72)).
- Plans for Linux and Windows builds and for running the end-to-end tests in VMs ([#68](https://github.com/nasraldin/diwan/pull/68)).

#### CI and tooling

- Instructions for the coding agents that build the app ([#7](https://github.com/nasraldin/diwan/pull/7)).
- The monorepo ([#8](https://github.com/nasraldin/diwan/pull/8), [#21](https://github.com/nasraldin/diwan/pull/21)).
- Continuous integration that runs only the checks a change needs, on the repository's own runners ([#38](https://github.com/nasraldin/diwan/pull/38), [#53](https://github.com/nasraldin/diwan/pull/53)).
- Security scanners, CodeQL, Mermaid checks and SonarQube ([#62](https://github.com/nasraldin/diwan/pull/62)).
- Code owners for the files that govern agents ([#50](https://github.com/nasraldin/diwan/pull/50)).
- A macOS runner that runs each job in a fresh VM ([#67](https://github.com/nasraldin/diwan/pull/67)).
- `pnpm e2e`, which runs the desktop end-to-end tests in a fresh VM instead of on your machine ([#69](https://github.com/nasraldin/diwan/pull/69)).
- Linux and Windows VMs for `pnpm e2e`, and Windows and Linux CI runners that use them ([#71](https://github.com/nasraldin/diwan/pull/71)).

### Changed

- The desktop reconnects when your computer wakes and picks up run updates you missed. If your profile takes longer to load after you sign in, you won’t need another recovery code ([#172](https://github.com/nasraldin/diwan/pull/172)).
- Desktop and Windows Store builds use the application ID `com.nasraldin.diwan`. [Compose upgrades](deploy/README.md) require renaming the old `DIWAN_*` settings to `APP_*` and rebuilding the server image. Startup reports obsolete Compose settings before the backup service starts ([#142](https://github.com/nasraldin/diwan/pull/142)).

- The terminal follows the app's theme ([#52](https://github.com/nasraldin/diwan/pull/52)).
- Copy and token fixes in the designs ([#16](https://github.com/nasraldin/diwan/pull/16), [#20](https://github.com/nasraldin/diwan/pull/20)).

### Fixed

- On Windows, an interrupted database setup waits for its child processes to exit so the next launch can keep the unfinished folder aside and start again ([#177](https://github.com/nasraldin/diwan/pull/177)).
- Stopping the runner during a reconnect closes the new connection too, so shutdown can finish even if the server stops responding ([#177](https://github.com/nasraldin/diwan/pull/177)).
- On macOS, uninstall waits for the service name to become available before removing the node. If removal fails, it keeps the service definition and program ([#177](https://github.com/nasraldin/diwan/pull/177)).
- Starting a run now requires an absolute folder path. If the machine refuses the run, the desktop can show why ([#171](https://github.com/nasraldin/diwan/pull/171)).
- Start the local database when the Windows service can access its data folder but cannot list an ancestor such as AppData ([#163](https://github.com/nasraldin/diwan/pull/163)).
- Restart the installed node when an upgrade cannot save the running program, so the same version and data remain available ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Scope version copying and update prompts to the macOS About window ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Preserve a run's assignment when its events or completion commit as the node handles a concurrent runner refusal ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Reject malformed owner setup and runner registration requests before spending a one-time code ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Report Linux keyring connection failures during runner setup and recovery ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Preserve queued runner events when restored outbox metadata names another run ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Keep the Assistant draft open when Enter confirms text in an input method ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Include UTC in the first-run timezone search and expose the highlighted option to screen readers during keyboard navigation ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Preserve the keyboard highlight in the first-run timezone suggestions when the mouse is stationary ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Pressing Escape in the sign-in language menu closes the menu and preserves the selected sign-in method ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Wait for a newly registered machine to come online before confirming its connection in the desktop app ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Keep the machine enrollment code usable if the desktop keyring cannot save the runner's identity ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Let a machine retry the same enrollment code if the node cannot publish its registration event ([#162](https://github.com/nasraldin/diwan/pull/162)).
- A competing node start cannot create an identity in a data folder held by another node ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Refresh the open Usage page when the owner saves a different time zone ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Choose the Assistant character by keyboard and close the picker with Escape while Settings stays open ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Reject invalid subscription limit windows before calculating the remaining usage estimate ([#162](https://github.com/nasraldin/diwan/pull/162)).
- The node uses its database connection pool for health checks, so a temporary failure to open new database connections does not report an outage while the existing connections still work ([#162](https://github.com/nasraldin/diwan/pull/162)).
- On Windows, node startup recovers if the previous node stopped while PostgreSQL was creating its database for the first time ([#162](https://github.com/nasraldin/diwan/pull/162)).
- The node can start PostgreSQL when its data folder is reached through a filesystem alias, including macOS temporary folders ([#162](https://github.com/nasraldin/diwan/pull/162)).
- A run keeps its recorded result when it finishes while a pause or stop request is waiting for the machine to reply ([#162](https://github.com/nasraldin/diwan/pull/162)).
- A supervised PostgreSQL restart keeps the address used by the running node, so its API and event listener can reconnect when the database returns ([#162](https://github.com/nasraldin/diwan/pull/162)).
- A failed write of a replacement PostgreSQL port preserves the previous recorded port until the node can save the new one ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Home’s activity example keeps run controls reachable when the Side Workspace reduces the space beside them ([#162](https://github.com/nasraldin/diwan/pull/162)).

- Windows runner enrollment can finish its tool scan when a tool uses a command shim or an installed program fails to start ([#161](https://github.com/nasraldin/diwan/pull/161)).
- `diwan-runner --help` prints usage and exits successfully, like help for an individual command ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Saving device preferences together preserves changes to different settings, including appearance, terminal font and language ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Operations example keeps the monitor form open when the address is invalid and accepts a valid URL from the keyboard ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The automation editor requires a whole-number run or work item limit before saving ([#161](https://github.com/nasraldin/diwan/pull/161)).

- Desktop language and theme JSON exports and Library Markdown downloads now reach the native save dialogue. The sidebar's Machines and Account menus support arrow keys and restore focus on Escape ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Incomplete cards stay out of Ready and In progress in the Board preview, including when using Move to column. A paused Board disables its move control, and Board filters expose their labels to assistive technologies ([#161](https://github.com/nasraldin/diwan/pull/161)).

- The runner uses a valid fallback checkpoint author address for machine names that contain no ASCII letters or numbers ([#161](https://github.com/nasraldin/diwan/pull/161)).

- Re-enabling an account in the Agents preview preserves its previous status, and opening Add account starts a fresh draft. The policy scope selector supports arrow keys, Home and End ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Codex version check records complete output lines, using the same ordered logging as adapter runs ([#161](https://github.com/nasraldin/diwan/pull/161)).

- The Run preview keeps the selected task and branch when opening a replacement run after a provider handoff. The selected run's operator commands appear in its summary only when the owner includes the transcript with redaction turned off ([#161](https://github.com/nasraldin/diwan/pull/161)).

- A runner can finish stopping an agent whose process group exits between the final check and stop signal ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Resetting the Assistant handoff preview restores the initial dock and reasoning mode. The System Resources preview recognises hardware changes in both directions ([#161](https://github.com/nasraldin/diwan/pull/161)).

- When publishing a disconnect fails, the node retries after the event store recovers so the machine does not stay listed as online ([#161](https://github.com/nasraldin/diwan/pull/161)).

- Reopening a completed task in the preview clears its previous pause. Policy explanations show the effective setting at each scope, and published wording stays searchable in the language editor ([#161](https://github.com/nasraldin/diwan/pull/161)).

- The project setup preview keeps the organisation when importing an existing repository. Its workspace form applies the same name rules as the node ([#161](https://github.com/nasraldin/diwan/pull/161)).

- The node shuts down PostgreSQL if it cannot save its process record, so startup can be retried after the folder is repaired ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Usage preview keeps budget warnings in their project, and the System licence preview clears the expiry when a licence is removed ([#161](https://github.com/nasraldin/diwan/pull/161)).

- Home and End reach the first or last available date on the same weekday in the activity calendar, even when a week is incomplete ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Correcting a language import clears the previous error while keeping the draft intact ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The runner removes its temporary key file when a write fails. The Compose server builds with the repository’s pinned Go toolchain ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The machine scan reports Claude Code as signed out when its sign-in check fails ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The local node can start its database when the data folder path contains an apostrophe, including for databases the node already set up ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Assistive technology reads the name of each group in the theme colour picker, the Assistant choices, and the language and task controls ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The onboarding reference opens its location choices with keyboard focus on the selected option ([#161](https://github.com/nasraldin/diwan/pull/161)).
- When an onboarding connection attempt fails, any new server address already typed in the conversation stays in the message field ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Assistive technology announces the Linux and Windows window buttons as one group ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Reinstalling the node preserves an unreadable previous configuration and reports the error before replacing the binary ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Usage period buttons announce the selected period to assistive technology ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Usage chart keeps each run’s cost attached to its own bar when a resumed run shares the same task key ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Use the arrow keys to move through the workspace chooser, Enter to switch workspaces, and Escape to return to the chooser button ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Usage chart keeps each billing category in its own segment when a second cost type appears ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Opening Diwan again keeps one window and lets startup finish before the window opens ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Inbox preview keeps item shortcuts inside the selected tab’s content ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Form fields announce their active validation errors and busy states to assistive technology ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The module preview opens the Local models update review from the matching module ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The policy preview’s explanation shows the same effective mode as the action it describes ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Use the arrow keys, Home, and End to switch Side Workspace tabs ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Editing the server address during setup clears the old connection check, even if its response arrives later ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Run preview’s timeline ends at the last event shown by its duration filter ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Closing and reopening the Side Workspace keeps the open tabs and the selected tool ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The specification preview and its coverage view agree on which requirement still needs a test ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Runner reconnects and removals keep installation events flowing while waiting for a run to finish updating ([#161](https://github.com/nasraldin/diwan/pull/161)).
- During setup, screen readers can read the password validation error together with password strength guidance ([#161](https://github.com/nasraldin/diwan/pull/161)).
- The Activity heatmap remains reachable by keyboard when its first week has no available dates ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Screen readers can identify the run context meter and read its warning when one is shown ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Keep trend chart points visible when the series has more measurements than date labels ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Report failed pause and resume actions in Agents and keep the run controls available for retry ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Keep anchored menus inside the window when space is limited in English and Arabic ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Show errors from run actions in the Board detail sheet so owners can retry from the same card ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Show each recorded run artifact once in the desktop Library when a run is both active and recent ([#161](https://github.com/nasraldin/diwan/pull/161)).

- Desktop window controls and toolbar tooltips respect the system’s reduced-motion preference ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Removing a machine keeps it out of the desktop inventory when its final offline event arrives ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Board cards and Inbox notifications can be opened with the keyboard when they have an action ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Press Escape to dismiss a desktop side sheet and return focus to the control that opened it ([#161](https://github.com/nasraldin/diwan/pull/161)).
- Dragging from inside a desktop dialog to the backdrop keeps the dialog open ([#161](https://github.com/nasraldin/diwan/pull/161)).

- First-run node setup uses Maven Central’s primary download endpoint for the PostgreSQL archive to avoid rate limits on the alternate endpoint ([#143](https://github.com/nasraldin/diwan/pull/143)).
- On Windows, the node can answer local HTTP requests over its named pipe while listening for the next request. This fixes health checks timing out during service installation ([#134](https://github.com/nasraldin/diwan/pull/134)).
- The Linux AppImage bundles its launcher dependencies on x64 and ARM64 ([#136](https://github.com/nasraldin/diwan/pull/136)).
- `pnpm test:tools` no longer leaves an untracked Go `fixture` binary in the tree ([#106](https://github.com/nasraldin/diwan/pull/106)).
- Catalog and policy smoke checks get a 30-second Vitest budget so they do not time out under CI load ([#112](https://github.com/nasraldin/diwan/pull/112)).
- The macOS app can be packaged again after a plain install ([#78](https://github.com/nasraldin/diwan/pull/78)).
- The window controls sit centred over the collapsed sidebar ([#51](https://github.com/nasraldin/diwan/pull/51)).
- Tests that failed under load ([#44](https://github.com/nasraldin/diwan/pull/44)).
- Bugs and code smells SonarQube found ([#64](https://github.com/nasraldin/diwan/pull/64)).

### Security

- Updated the Go YAML parser dependency used by the node and the Temporal integration to the version that fixes GHSA-hwp8-w8pv-xq8f ([#162](https://github.com/nasraldin/diwan/pull/162)).
- Verify each passkey against the credential held under the database lock during sign-in and unlock ([#162](https://github.com/nasraldin/diwan/pull/162)).

- The Go policy engine rejects malformed provider, profile and risk conditions instead of dropping them ([#161](https://github.com/nasraldin/diwan/pull/161)).

- Reject drive-qualified repository paths after normalization. Preserve the desktop event cursor without persisting the server URL, and recover runner outboxes without deleting an incomplete run folder ([#161](https://github.com/nasraldin/diwan/pull/161)).

- The TypeScript server limits requests per client address before checking sessions, including clients behind a configured reverse proxy. Its HTTP 429 response tells clients when to retry ([#158](https://github.com/nasraldin/diwan/pull/158)).
- Agent output in the run terminal is shown as text only, never interpreted ([#45](https://github.com/nasraldin/diwan/pull/45)).
- The runner treats a worktree as untrusted input to Git, and needs Git 2.41 or later for a hardened checkout ([#33](https://github.com/nasraldin/diwan/pull/33), [#42](https://github.com/nasraldin/diwan/pull/42)).
- Dependency updates for known vulnerabilities (minimatch, esbuild) and newer i18next ([#11](https://github.com/nasraldin/diwan/pull/11), [#23](https://github.com/nasraldin/diwan/pull/23), [#27](https://github.com/nasraldin/diwan/pull/27), [#28](https://github.com/nasraldin/diwan/pull/28)).
