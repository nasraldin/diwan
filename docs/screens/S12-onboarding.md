# S12 · First run (Parts A–B) · التشغيل الأول

> **Redesign in progress (ADR-0011).** S12 is being rebuilt as a flow with two layouts — **Conversation** (default, Direction D) and **Step by step** (Direction C) — plus rich panels. Explorations: *Desktop App › Explorations*. The frame map below is the v1 card design, kept until the new frames replace it.

**Purpose:** create the owner and the first workspace with the fewest possible questions, then hand over to the workspace Overview (S14). Flow and rules: [17 · First run & project lifecycle](../17-first-run-and-project-lifecycle.md).

Desktop window: centred card 560–600 px on `bg/canvas`, lockup top-start, language switch top-end, step indicator "Step N of 4" (A2 = 1, B1 incl. Touch ID and recovery codes = 2, B2 = 3, B3 = 4; A1 is not counted), Back / Continue. Card + top bar + footer must fit 1440 × 900 in both languages (Arabic lines are taller — keep descriptions to ≤ 2 lines). No sidebar until B3 is done.

## A1 · Welcome · مرحبًا
- Logo/Lockup (EN/AR), tagline "Your council of agents" / "مجلس وكلائك".
- Language segmented control: **English | العربية** → applies immediately (layout mirrors live).
- Primary: **Get started**.

## A2 · Where should Diwan run? · أين يعمل ديوان؟
Two selectable cards (radio):
- 💻 **On this Mac** — "Start now. Everything stays on this computer. You can move to a server later." *(Recommended badge)*
- 🖥️ **On my server** — "Keep agents working when this Mac is closed." → URL Input (`https://diwan.<tailnet>.ts.net`) + **Check connection** (states: checking, reachable ✓, unreachable ✕ with help link, owner exists → "Sign in instead").
- Primary: **Continue**.

## B1 · Create your owner account · إنشاء حساب المالك
Fields: Full name · What should Diwan call you? · Email · Password (strength meter) · Confirm.
Then **Set up Touch ID / passkey** (recommended) → system sheet.
Then **Recovery codes** sheet: 10 codes, *Download* / *Copy* / checkbox "I saved my codes" (required).
Optional link: "Add authenticator app (2FA)".
Error states: weak password, breached password, passkey cancelled (can skip).

## B2 · About you · عنك
- Timezone (auto, editable).
- Working days + hours (segmented: Sun–Thu / Mon–Fri / custom; time range) → caption "Outside these hours only critical alerts will reach you."
- "How much do you want to hear?" — 3 radio cards: *Only what needs me* · *Balanced* (default) · *Everything*.

## B3 · Your first workspace · أول مساحة عمل
- Name (suggestions as chips: Work · Home · Personal), colour swatches, icon picker.
- "How much freedom should agents have here?" — 3 cards: **Supervised** · **Balanced** (recommended) · **Autopilot**, each with a one-line explanation (it can be changed later per project; S09 says so).
- Primary: **Create workspace** → transition into S14 with the sidebar appearing.

## Sign-in (returning)
Card: lockup, "Welcome back, Nasr" · **Sign in with Touch ID** (primary) · "Use password" · "Use recovery code". After 5 failed attempts: 1-minute lock + Critical notification to other devices.

## iOS / web
Same steps for **server pairing**: iOS starts with A1 → "Connect to your Diwan" (scan QR from desktop Settings → Devices, or enter server URL + sign in) → Face ID enable → notifications permission. iOS never creates the owner.

## Arabic
All mirrored; step dots run right-to-left; email/URL inputs LTR.

## Design (Figma — Desktop App › 00a · First run & sign-in)
Section *S12 · First run & sign-in — EN/AR × Light/Dark*. Rows: **EN·Light**, **EN·Dark**, **AR·Light**, **AR·Dark**. Each row: A1 Welcome · A2 Where Diwan runs · A2 server · B1 Owner account · B1b Touch ID · B1c Recovery codes · B2 About you · B3 First workspace · Sign in.

| Frame | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| A1 Welcome | `10:544` | `12:63` | `16:391` | `19:783` |
| A2 Where Diwan runs | `10:589` | `12:108` | `16:446` | `19:828` |
| A2 server | `10:665` | `12:177` | `16:563` | `19:897` |
| B1 Owner account | `10:755` | `12:261` | `16:699` | `19:981` |
| B1b Touch ID | `11:246` | `12:353` | `16:849` | `19:1073` |
| B1c Recovery codes | `11:306` | `12:415` | `16:927` | `19:1135` |
| B2 About you | `11:386` | `12:497` | `16:1028` | `19:1216` |
| B3 First workspace | `11:531` | `12:611` | `16:1208` | `19:1330` |
| Sign in | `11:647` | `12:721` | `16:1370` | `19:1440` |

Arabic copy notes: write "جهاز Mac هذا" (never "الـMac" — bidi breaks it); product names (Touch ID, Secure Enclave, Tailscale, `main`) stay Latin; URLs, codes, times stay LTR.
