# S15 · New project wizard · مشروع جديد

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
