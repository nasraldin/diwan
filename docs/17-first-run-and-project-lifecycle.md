# 17 · First run & project lifecycle

[Execution environments](diwan/environment-provisioning.md) · Validate locked toolchains and offline packs.

[Project architecture](diwan/project-git.md) · The Git setup flow applies to repository-backed work. Other projects skip Git provisioning. Verify all repository bindings independently.

[Session architecture](diwan/session-recovery.md) · Show host availability before detaching.

[Workspace architecture](diwan/ui-operations.md) · Preselect Majlis independently of installation presets.

[Identity architecture](diwan/identity-administration.md) · Joining an organization never implies sharing personal agents.

[Recovery architecture](diwan/recovery-profiles.md) · Show validated recovery objectives during setup.

[Distribution architecture](diwan/distribution-migration.md) · Preserve committed work across cutover.

[Reliability architecture](diwan/self-healing.md) · Recover a failed workspace independently of healthy agents.

[Communication architecture](diwan/communication.md) · Select the authority explicitly and enroll outbound.

[Extension architecture](diwan/extensions.md) · Support offline packs with local approval and no unsolicited discovery.

[Connection discovery is separate from consent](diwan/ai-providers.md) · ADR-0040

[First connection and bounded bootstrap](diwan/synchronization.md) · ADR-0039

[Independent performance profile at setup](diwan/resources.md) · ADR-0038

On mission creation [validate scope and unattended capacity](diwan/supervision.md#mission-contract). At expiry preserve evidence, reconcile spend and show what remains. Reopening a project never revives expired grants.

Use [the visual setup guide](diwan/setup.md) for new work. Personal Balanced preselects SQLite, Neo4j on demand and Majlis. Offer six presets and Custom. Distinguish hosting from joining. Show hardware recommendations and allow compatible overrides, including Lite with Neo4j. Preserve saved settings on upgrade. [Migration and recovery](diwan/lifecycle.md) apply after setup.

> **Scope:** A1–B3 and the single-owner account describe the current foundation flow. The adopted product also includes Community teams and distributed project authority ([ADR-0016](adr/0016-community-and-enterprise.md)). Those onboarding paths need new designs; the existing wizard does not create team membership or Enterprise configuration.

How Diwan goes from a fresh install to agents working on a real repository — and how Diwan **owns** each project's repository, clones and folders from then on.

Screens: [S12 First run](screens/S12-onboarding.md) · [S14 Workspace overview](screens/S14-workspace-overview.md) · [S15 New project wizard](screens/S15-new-project.md) · [S16 Assistant](screens/S16-assistant.md).

---

## 1. Principles

| # | Principle |
|---|---|
| L1 | **Forms first, Assistant joins when it can.** Setup always works with zero AI; the Assistant appears as soon as an agent is usable and fills the same forms. |
| L2 | **Security steps never go through AI.** Owner account, passwords, passkeys, tokens and secrets are entered in plain forms only. |
| L3 | **Wizard ends inside the product.** Only what is needed to create the owner and first workspace is a wizard; everything else is a resumable checklist in the workspace. |
| L4 | **Diwan owns the project lifecycle.** It creates or imports the repository, configures it, clones it to every machine that needs it and manages branches, PRs/MRs and merges. |
| L5 | **Your main clone is yours.** Agents never write to it; they work in per-attempt worktrees within verified execution boundaries. |
| L6 | **Show what will happen before it happens.** Every provisioning step is listed on a Review screen and then executed visibly, step by step, retryable. |

## 2. Journey overview

```mermaid
flowchart LR
  A1[A1 Welcome<br/>language] --> A2[A2 Where Diwan runs<br/>this Mac / server]
  A2 --> B1[B1 Owner account]
  B1 --> B2[B2 About you]
  B2 --> B3[B3 First workspace]
  B3 --> OV[S14 Workspace overview<br/>setup checklist]
  OV --> C1[C1 This machine<br/>scan + home folder]
  C1 -. agent detected .-> AS((Assistant<br/>wakes up))
  C1 --> C2[C2 Machines]
  C2 --> C3[C3 Agent accounts]
  C3 --> C4[C4 Code hosts]
  C4 --> C5[C5 New project wizard D1–D8]
  C5 --> C6[C6 Phone & Telegram]
  C6 --> DONE[Overview becomes<br/>workspace dashboard]
```

## 3. Part A · Before login

### A1 · Welcome
- Logo, tagline, language choice **English / العربية** (applies instantly, stored per device).
- Theme follows the system; changeable later.

### A2 · Where should Diwan run?
| Option | What happens |
|---|---|
| **On this Mac** (recommended to start) | Once the owner picks it (not before: a Mac that uses a server never starts one), the desktop app installs or finds the node on this machine (`diwan`; [03 §2.7a](03-architecture.md)). The package does not contain PostgreSQL, Temporal or Node.js. The window shows the status (`controlPlane.phase.*`) and, on a problem, its `controlPlane.error.*` text with **Try again**. This machine does not ask for a setup code. Quitting the app leaves the node running. |
| **On my server** | User enters the server URL (Tailscale name, [deploy/README.md](../deploy/README.md)). Diwan checks the URL (https, or plain http only to a node the local Tailscale lists, [14 §3c](14-security-and-privacy.md)), reachability and TLS, that a Diwan server answers and its database is ready, then shows *Create owner* (fresh server; the owner types the setup code from `docker compose logs server`) or *Sign in* (owner exists). A1 *I already have a Diwan* starts here. The choice is remembered on this Mac (`preferences.json`) and is not changed from first run once an owner is signed in (moving is §10). `checkServer` in `apps/desktop/src/server-connection` ([03 §5](03-architecture.md)). |

Editing the server address clears its connection status. A check that finishes after the address changes cannot supply a result for the new address.
If a connection check fails, the conversation returns the failed address to an empty message field. If the owner has started typing a different address, their draft stays in the field.

The owner-status check follows the current choice. On this Mac it uses the local node socket. After switching to a server it uses that server’s URL, even if the local node is still running.

The desktop's own folder is `~/Library/Application Support/Diwan` on a Mac and `$XDG_CONFIG_HOME/Diwan` (by default `~/.config/Diwan`) on Linux (`APP_DATA_DIR` overrides it; runs from source use `Diwan Dev`). It holds preferences and the owner's session (`session.bin`, encrypted with Electron `safeStorage`). The node keeps its program, data and `node.log` in the install paths from DIW-970 (on a Mac, `~/Library/Application Support/diwan-node`). A test that sets `APP_DATA_DIR` installs the node under `<data>/node` instead. The node's API secret is in the operating system's keychain, not in the desktop folder. With no keychain the node does not start; it does not write a plain-text key.

Moving later from Mac to server: **Settings → Diwan server → Move to server** exports the database and re-points runners (see §10).

## 4. Part B · Owner

### B1 · Owner account
| Field | Rules |
|---|---|
| Full name | Required |
| Preferred name | Required; used for greetings and notifications ("Nasr" / "نصر") |
| Email | Required; used for email notifications and recovery |
| Password | ≥ 12 chars, strength meter, checked offline against a bundled breached-password list (from Pwned Passwords, [14 §3](14-security-and-privacy.md)) |
| Passkey / Touch ID | Strongly recommended; becomes the default daily sign-in |
| Recovery codes | 10 single-use codes, shown once, download/print |
| 2FA (TOTP) | Optional at setup; required to sign in from a new device if enabled |

Only **one owner** exists per Diwan server. There is no sign-up after that.

### B2 · About you
Timezone (auto-detected) · working hours (default 09:00–18:00, Sun–Thu or Mon–Fri selectable) → quiet hours default = outside working hours · update preference (*Only what needs me* / *Balanced* / *Everything*) → initial notification routing preset.

The timezone search includes UTC and keeps focus in the text field. It exposes the highlighted suggestion while you move through the list with the arrow keys. Enter chooses the suggestion and Escape closes the list.

### B3 · First workspace
Name, colour, icon, default autonomy preset (Supervised / **Balanced** / Autopilot).
On **Create**, the user lands on the workspace **Overview** (S14) with the setup checklist.

**Resuming.** Quitting during first run resumes where it stopped. This Mac remembers how far it got in `preferences.json` (`firstRun`: the place, whether Touch ID was added or skipped, whether the recovery codes were confirmed saved). Before the owner exists, first run resumes at B1 on the place chosen in A2. After it (signed in, no workspace yet):
- **B1b** when Touch ID was neither added nor skipped: it is offered again.
- **B1c** when the codes were never confirmed saved: they were shown once and are not shown again, so **new codes replace them** (`regenerateRecoveryCodes`) and the old ones stop working. Adding a passkey or new codes needs a recent sign-in (14 §3); after a longer pause the owner types the password again in the step.
- **B2** otherwise.
- **How the record is kept.** Before the owner creation is sent, this Mac writes a *creating* intent for the place; once the server answers 201 it replaces it with the record (codes shown, not yet saved) before the page hears of success (fsync + rename). A definite refusal removes the intent; no answer keeps it. A resume that finds the intent treats the owner as this Mac's: sign in, then B1b/B1c with new codes. A record that cannot be written fails the step visibly instead of going on without it.
- **No record on this Mac for that Diwan** (the owner was created on another device, or on this Mac before it kept progress): first run goes on at **B2** after sign-in and says the recovery codes were set up on the other device. Codes are **never** replaced then: they may be saved there. Touch ID can be added later.
- **Creating the owner when one already exists.** Only when this window's own earlier create went unanswered (timeout, network: the server may have made the owner) does the same password sign in and new codes replace the ones never shown. Any other `owner_exists` (an owner made elsewhere) is left alone: the owner signs in, codes unchanged.

**Session ending during first run.** If the session ends after the owner exists (the idle lock, or the device revoked from another device), Sign in covers the flow as a modal dialog: the flow underneath is inert (no focus, no screen reader, no keys), focus moves into the dialog and comes back after. Signing in lifts it and first run goes on at the same step.

On the sign-in screen, Escape closes the language menu and returns focus to its button, keeping the current sign-in method.

The conversation says only what this window knows: it greets the owner back and does not repeat earlier answers, nor claim whether Touch ID was added before a restart.

## 5. Part C · Setup checklist (inside the workspace)

| Item | Completes when | Unlocks |
|---|---|---|
| **C1 · This machine** | Runner registered, tool scan done, **Diwan home folder** chosen | C2, C3, Assistant (if an agent is signed in) |
| **C2 · Machines** | ≥ 1 machine assigned to this workspace | — |
| **C3 · Agent accounts** | ≥ 1 provider account Active | Assistant (if not already) |
| **C4 · Code hosts** | ≥ 1 host connected **or** Local only chosen; workspace defaults set | C5 |
| **C5 · First project** | Project provisioned | "Plan your first feature" |
| **C6 · Take Diwan with you** | Optional: iPhone paired / Telegram linked | — |

Rules: items can be skipped and resumed; the checklist persists per workspace; when done it collapses to "Setup complete ✓" and the Overview becomes the workspace dashboard. A second workspace reuses machines, accounts and hosts (shown pre-ticked).

### C1 · This machine — tool scan
The runner detects and reports:

| Tool | Detection | Shown as |
|---|---|---|
| Claude Code | `claude --version`, `claude auth status --json` (`loggedIn`) | ✓ signed in / ⚠ not signed in / ✕ missing → install link |
| Codex | `codex --version`, `codex login status` | same |
| opencode | `opencode --version`, `opencode auth list` (a stored credential) | same |
| Gemini CLI | `gemini --version`; signed in when `~/.gemini/oauth_creds.json` exists or `GEMINI_API_KEY` is set (it has no status command) | same |
| Git | version ≥ 2.41 (`--attr-source` is required for the runner’s hardened checkout) | required: ready / outdated / missing |
| GitHub CLI / glab | optional helpers | info |
| Package managers | node, pnpm, python (`python3`, then `python`), dotnet, swift | info (used for templates) |

Each row is a `RunnerTool` (`name`, `kind`, `version`, `signedIn`, `status`: `signed_in` · `signed_out` · `ready` · `outdated` · `missing`, [04](04-domain-model.md)). Probes run in parallel without stdin, 10 s each; a probe that fails or hangs counts as missing or signed out, never as a failed scan. A sign-in probe must exit successfully before the runner can use its result. The runner keeps only yes or no and discards the account names and emails the CLIs print. The scan only reports; the runner also checks Git itself before every run starts and refuses a run on Git older than 2.41 (`git_unsupported`, «That machine needs Git 2.41 or later. Update Git there, then start the run again.») before it creates anything. On macOS, `/usr/bin/git`, `swift` and `python3` are stubs that open the developer-tools install dialog, so the scan asks `xcode-select -p` first and counts them as missing without one. The enrolled runner reports the result over the authenticated channel. Discovery gives no permission to run tasks.

**Discovery grants no access.** List detected tools, explain missing permissions and require [local authorization](06-agents-and-providers.md#2a-local-cli-eligibility-and-consent) per attempt. The Assistant follows the same rule.

An unavailable tool must not stop other probes. Never expose provider credentials in discovery results.

### C1 · Diwan home folder
Default `~/Diwan` (configurable per machine). Layout:

```
~/Diwan/
├─ <Workspace>/                 # one folder per workspace (slug, e.g. Home, Work)
│  └─ <project-slug>/           # MAIN CLONE — yours; agents never write here
├─ .diwan/
│  ├─ worktrees/<project>/<repo>/<attempt>/          # one worktree per writing attempt, separate from isolation
│  ├─ logs/<project-slug>/<run-id>.log
│  ├─ cache/                    # adapter caches, templates
│  ├─ outbox/<run-id>/          # run events not yet stored by the server (survives restarts)
│  └─ machine.json              # runner identity (no secrets)
```

Rules:
- The main clone always tracks the default branch and is fast-forwarded after merges; Diwan never leaves it dirty. If the user has local changes there, Diwan does not touch it and shows "Main clone has local changes — Diwan will not update it until clean".
- Use a managed repository per trust domain. Inspect ownership, leases, dirty files, unpushed commits and retention before [cleanup](diwan/project-worktrees.md).
- Workspace folder renamed → Diwan moves folders and updates git worktree metadata.

### C2 · Machines
List of runners assigned to this workspace (work runs only on assigned machines). *Add machine* shows a one-line install command with a one-time enrollment token:

```bash
curl -fsSL https://<diwan-server>/install.sh | sh -s -- --token <one-time-token>
```

The new machine scans itself, chooses its home folder and appears online. The dialog hides the used code when the machine registers and waits until the runner reports online before confirming the connection.

### C3 · Agent accounts
Add provider accounts (subscription / API key). Secrets go into the **chosen machine's keychain**; the server stores only `secretRef`. Test connection before saving.

### C4 · Code hosts
| Host | Connection | Permissions requested |
|---|---|---|
| **GitHub** | Diwan GitHub App installed on user account and/or orgs (manifest flow creates a private app owned by the user) | Contents RW, Pull requests RW, Administration (repo create, branch protection), Webhooks, Checks/Statuses R, Issues RW (labels) |
| **GitLab** | gitlab.com or self-hosted base URL + personal/group access token | `api` scope (projects, MRs, protected branches, webhooks, pipelines) |
| **Local only** | Nothing to connect | Repos live only on Diwan machines |

Then **workspace defaults**: default host, owner/org/group, default visibility (private), default branch name (`main`).

## 6. Part D · Project lifecycle

### 6.1 Three ways to start a project
| Mode | Source | Diwan does |
|---|---|---|
| **New** | Nothing yet | Creates repo on chosen host (or local), initial commit, settings, clone |
| **Import** | Existing repo on GitHub/GitLab | Links, optionally applies Diwan settings via PR, clones, analyses |
| **Local folder** | Folder on this machine | Detects remote (links host) or keeps local-only; moves or links it into the home folder layout |

### 6.2 Wizard data captured (S15)
| Step | Fields |
|---|---|
| D1 Start | mode |
| D2 Basics | name, key (2–5 letters, unique per Diwan), description, colour, icon |
| D3 Code location | New: host, owner/org/group, repo name, visibility, default branch · Import: repo, branch · Local: folder path, publish-now toggle |
| D4 Starting point (New) | empty / template / planner scaffold; toggles: README, .gitignore, license, AGENTS.md + CLAUDE.md, CI pipeline, protect default branch, labels |
| D5 Project context | summary, stack (auto-detected for import/local), commands (install, build, test, lint, run), environments, sensitive paths, rules |
| D6 Agents & limits | role → profile overrides, autonomy preset override, budgets, max parallel runs, machines allowed |
| D7 Review | ordered list of provisioning steps; Create |
| D8 After | New → "Plan your first feature"; Import/local → "Let the Architect study this codebase" |

Project context (D5) is stored in Diwan **and** written to the repo as `AGENTS.md` / `CLAUDE.md` sections (inside `<!-- diwan:begin/end -->` markers) so agents always see it.

### 6.3 Provisioning (ProjectProvisionWorkflow)

Each step records durable status and an effect identity under the [workflow contract](diwan/workflow-recovery.md). Show progress and the cause of failure. Resume a failed step only when reconciliation allows it. Hold unknown outcomes to prevent duplicate repositories or writes.

| # | Step | New | Import | Local |
|---|---|---|---|---|
| P1 | Validate inputs (name free on host, key unique, folder writable) | ✓ | ✓ | ✓ |
| P2 | Create repository on host (`repo.create`) | ✓ (unless local-only) | — | publish-now only |
| P3 | Generate initial files (template, README, .gitignore, license, AGENTS.md, CLAUDE.md, CI) and initial commit | ✓ | as PR (optional) | as commit/PR (optional) |
| P4 | Push default branch | ✓ | — | publish-now only |
| P5 | Branch protection on default branch (`repo.protect`) | ✓ (toggle) | optional (`repo.settings.change`) | host only |
| P6 | Labels sync (`security`, `infra`, `migration`, `docs`, `diwan`) | ✓ | ✓ | host only |
| P7 | Webhooks (push, PR/MR, checks/pipelines) | ✓ | ✓ | host only |
| P8 | Clone into `~/Diwan/<Workspace>/<slug>` on primary machine | ✓ | ✓ | move/link |
| P9 | Detect stack & commands, verify `install` + `test` run (dry run) | template-known | ✓ | ✓ |
| P10 | Create board, apply context, policies, budgets | ✓ | ✓ | ✓ |
| P11 | Post-create suggestion (plan / architect study) | ✓ | ✓ | ✓ |

Rollback: if P2 succeeded but later steps fail, Diwan **does not delete** the repository automatically; it offers *Retry* or *Delete repository* (Ask, with typed confirmation).

### 6.4 Clones on other machines
When the dispatcher assigns a run to a machine that lacks the project, the runner clones it into the same relative path before creating the worktree. Each machine's clone status is visible in **Project → Settings → Machines**.

### 6.5 What Diwan manages afterwards
| Concern | Diwan behaviour |
|---|---|
| Branches | Short-lived task or candidate refs under [branch policy](diwan/project-git.md). Verify cleanup eligibility. |
| PR / MR | Opened by the workflow; title `<KEY> <title>`; body with criteria checklist + evidence; labels |
| Reviews | Reviewer agent posts PR/MR review; CI status ingested via webhooks |
| Merge | Via [verified integration](diwan/project-integration.md) after all required gates, including applicable approvals |
| Main clone | Refresh managed refs. Leave user checkouts and edits untouched. |
| Drift | Daily check of branch protection, webhooks, labels; **repo.drift_detected** notification with *Fix* |
| Local-only projects | Branches local; review in Diwan diff view; verify integration on a managed target ref |
| Archive | Project archived → drain runs and inspect worktrees for safe reclamation, clones kept (optional delete), host repo untouched unless you choose archive on host |

### 6.6 GitHub vs GitLab vs Local mapping
| Concept | GitHub | GitLab | Local only |
|---|---|---|---|
| Change request | Pull request | Merge request | Diwan review (branch diff) |
| CI | GitHub Actions / checks | GitLab CI pipelines | Local `test` command run by QA |
| Protection | Branch protection / rulesets | Protected branches + MR approvals | Policy only |
| Webhooks | App webhooks | Project webhooks | Runner file watchers |

The UI uses **"Change request"** generically and shows the host-specific name in context ("PR #48", "MR !48").

## 7. Assistant during setup
Parts A–B run in the **Conversation** layout by default (Diwan asks, the owner answers) or in **Step by step**; both render the same steps ([ADR-0011](adr/0011-layout-variants-and-rich-panels.md)). Before any agent account exists, the conversation is driven by basic mode — no AI is needed to set Diwan up.

From C1 onwards (if an agent is usable) the Assistant panel can be opened. In setup it can: explain any option, recommend choices, and **fill checklist forms and the project wizard** from a sentence. It never submits: it opens the relevant Review step (e.g. D7) for confirmation. Details in [18](18-diwan-assistant.md).

## 8. Data model additions
See [04 · Domain model](04-domain-model.md): `Owner`, `Device`, `Session`, `CodeHostConnection`, `Project.source`, `Project.repo`, `MachineHome`, `ProjectClone`, `ProvisioningRun`, `SetupChecklist`.

## 9. Security notes
- Host tokens are stored encrypted on the server (needed for API calls) — never exposed to agents; agents push using short-lived credentials minted per run (GitHub App installation tokens; GitLab project access tokens scoped to the repo).
- Enrollment tokens for new machines are single-use and expire in 15 minutes.
- New-device sign-in → Critical notification to existing devices.

## 10. Moving Diwan from Mac to server

This is a [planned authority transfer](diwan/lifecycle.md). The beta supports [fresh server setup](../deploy/README.md). It has no automatic transfer or credential import.

1. Quiesce the source and reconcile outstanding effects. Verify a backup and a complete recovery path before changing authority.
2. Restore supported data in isolation. Verify identities, counts, revocations, deletion records and current policy before activation.
3. Fence the old writer before activating the destination. Reauthorize runners and verify device sign-in and passkey relying-party settings at the destination. Recover offline if verification fails.

## 11. Community setup and team growth

A new Community installation must remain usable on one machine with local credentials and no vendor account or licence. Discover usable installed agents, and make provider/model selection explicit. A prepared offline installation uses locally available runtimes and models; downloading or paying for inference is never a hidden setup step.

The current owner creates the installation's first workspace. Future team setup must add explicit membership and project roles, identify the project's authority and explain which nodes/runners can execute work. Define this evolution before adding sign-up, invitation or authority-transfer routes. Existing owner sessions cannot be treated as shared credentials.

External-system import, two-way sync and full migration follow the [integration contract](platform/integrations-sync-and-migration.md). They add work/knowledge authority mappings alongside repository provisioning; a Jira connection does not replace Git or CI truth. Enterprise can distribute setup/governance centrally, but ordinary project creation, collaboration, connector use and migration remain Community.

## Deep project import and managed tool setup

[Project discovery and Studio](platform/database-studio.md) inspect manifests, code, ORM/migrations, supplied configuration, tests and infrastructure without running arbitrary repository scripts. Offline import can construct declared architecture/schema before a live connection is available. Expose coverage and unresolved facts.

Present database candidates/environment/network context; obtain scoped access before live introspection and register verified connections in Studio. Keep source-declared and observed schema distinct. [Architecture indexing](platform/architecture-intelligence.md) and [retrieval](platform/knowledge-and-retrieval.md) run bounded resumable jobs tied to exact revisions.

Offer [managed provider/toolchain setup](platform/devices-and-toolchains.md) when needed: detect, plan downloads/terms/privileges, verify/import, configure, validate and register. User-owned tools/resources remain separate from Diwan-owned resources. Never label a missing offline SDK or emulator as ready.
