# S15 · New project wizard · مشروع جديد

**[Target supervision behavior](../diwan/supervision.md).** Capture mission goals, exclusions, expiry, limits, authorized devices, review requirements and preflight issues.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** create a new repository, import an existing one, or adopt a local folder — and leave the project fully provisioned. Lifecycle: [17 §6](../17-first-run-and-project-lifecycle.md).

Desktop: full-height modal (880 px) with left step list (D1–D7), content on the right, footer Back / Continue. Draft is saved automatically; closing asks "Keep draft?".

## D1 · How do you want to start? · كيف تريد البدء؟
Three large radio cards:
- ✨ **New project** — "Diwan creates the repository for you."
- 📥 **Import a repository** — "From GitHub or GitLab."
- 📁 **Use a folder on this Mac** — "Diwan detects the remote or keeps it local."

## D2 · Basics · الأساسيات
Name · Key (auto from name, editable, live uniqueness check, preview "Tasks will be AJR-1, AJR-2…") · Description · Colour · Icon.

## D3 · Where the code lives · أين يعيش الكود
- **New:** host segmented (GitHub / GitLab / Local only, default from workspace) → owner/org/group dropdown → repo name (slug, live availability ✓/✕) → visibility (Private default / Internal (GitLab) / Public) → default branch (`main`).
- **Import:** host tabs → searchable repo list (name, visibility, last push, language) → branch.
- **Local folder:** folder picker → detection result ("Git repo · remote github.com/nasraldin/ajrly → linked" or "No remote → Local only") → toggle **Publish to GitHub/GitLab now** (reveals New-mode fields) → option *Move into ~/Diwan/Home/ajrly* (recommended) or *Keep in place (linked)*.

## D4 · Starting point · نقطة البداية (New only)
- Radio: **Empty** · **Template** (grid: Node + TypeScript, Next.js, .NET Web API, Python FastAPI, SwiftUI app, Terraform, Helm chart, Docs site) · **Describe it — the Planner scaffolds it** (textarea).
- Toggles (default on unless noted): README · .gitignore (auto by template) · License (picker, default none for private) · AGENTS.md + CLAUDE.md · CI pipeline (GitHub Actions / GitLab CI) · **Protect default branch** · Labels.

## D5 · Tell the agents about this project · عرّف الوكلاء بالمشروع
- Summary (textarea, 1 paragraph).
- Stack chips (auto-detected for import/local, editable).
- Commands table: install · build · test · lint · run (detected values with "detected from package.json" captions; **Test command** button runs a dry run on the runner).
- Environments (optional rows: name, URL).
- Sensitive paths (suggested chips: `infra/**`, `**/migrations/**`, `.github/**`, `.gitlab-ci.yml`, `*.env*`).
- Project rules (textarea; e.g. "Use pnpm", "Arabic + English required").

## D6 · Agents & limits · الوكلاء والحدود
Role → profile table (inherited from workspace; override dropdown) · autonomy preset (inherit / override) · budget daily & monthly · max parallel runs · machines allowed (checkbox list).

## D7 · Review & create · مراجعة وإنشاء
- Summary card per step group (Basics, Code, Starting point, Context, Agents).
- **"Diwan will:"** ordered list of provisioning steps with icons (exact text generated from the plan, e.g. "Create private repo nasraldin/ajrly on GitHub").
- Primary **Create project**.

### Provisioning progress (same modal)
Vertical step list P1–P11 with live states: pending · running (spinner) · done ✓ · failed ✕ (error + **Fix** action, e.g. rename repo) · skipped. Footer: **Retry from failed step** / **Cancel** (asks whether to keep created repo). Completion → confetti-free success state: "Ajrly is ready" + next actions.

## D8 · After creation · بعد الإنشاء
- New → project Board with empty state "Describe what you want to build first" + **Plan this**.
- Import / Local → Board + suggestion card **"Let the Architect study this codebase"** (creates a task; output delivered as a change request).

## Assistant
The Assistant can fill any step from a sentence (fields animate as they fill) and jump to D7; it never presses Create.

## iOS
Not available on iOS v1 (deep link: "Create on your Mac or web"). Web: same wizard, single-column steps.

## Arabic
Mirrored; repo names, paths, commands, URLs LTR; template names keep Latin product names.

## Design (Figma — Desktop App › 00c · New project (S15))
A 960 × 820 wizard over the dimmed Work workspace. The step list sits on the start side, the content on the end side, and the footer has Back / Continue. Built from the published library, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**.

| Section | Node | Rows |
|---|---|---|
| Start and code | `73:2` | D1 Start · D2 Basics (live key check) · D3 New repository · D3 Import (searchable repositories) · D3 Local folder (remote detected, move or keep). Import and local skip D4. |
| Setup and review | `74:3240` | D4 Starting point (templates + first-commit toggles) · D5 Context (summary, stack, detected commands, sensitive paths, rules) · D6 Agents & limits · D7 Review & create (“Diwan will…” list) |
| Provisioning | `75:6163` | Running · Failed step with inline fix (Rename / Import instead) · Ready · Closing → Keep this draft? |

The Assistant filling the wizard from a sentence is designed with S16.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the wizard stays the same size and centres in the wider space.

**Flow states (DIW-012):** Desktop App › 00c, section *S15 · Flow states (DIW-012)*: D7, provisioning and ready for Ajrly in the Home workspace with the Next.js template (F0, `386:25471`, `386:27147`, `386:28639`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI implementation (DIW-205)

Open **New project** from the sidebar, the command palette or the workspace's Overview. The wizard opens over Overview and follows D1–D7. Import and local folder drafts skip Starting point. Back and the Review edit buttons preserve the entered values. **Keep draft** retains the current step and values in the renderer while the workspace stays selected.

The review shows the draft and its proposed setup. **Create project** stays disabled until the project provisioning workflow is available. Import takes a repository URL while host search is unavailable. Repository availability, automatic discovery, command validation and the provisioning and Ready screens are pending. The app can still create a workspace from System and start a run from Home.

## Desktop UI on this branch

The regular wizard opens its provisioning walkthrough from Review with the current draft. Close the walkthrough to return to Review. Provisioning progress, conflict, and ready states are simulated in the renderer.

Open the New Project preview from the design preview index to start at D1, or open the Project creation flow to inspect the seeded Review. The wizard uses the same layout for the live and example entry points. The example adds sample profiles and machines, a command check, and provisioning progress, repository-name conflict, retry and Ready. The provisioning dialog includes its state controls. Importing an existing repository from a conflict keeps its organisation and repository name. After keeping a draft, Resume draft opens the same step with its existing values. Ready can open the sample Board or start planning a feature.
