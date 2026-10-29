# S12 · First run (Parts A–B) · التشغيل الأول

**Purpose:** create the owner and the first workspace with the fewest possible questions, then hand over to the workspace Overview (S14). Flow and rules: [17 · First run & project lifecycle](../17-first-run-and-project-lifecycle.md).

Desktop window: centred card 560 px on `bg/canvas`, logo top, step dots (5 steps), Back / Continue. No sidebar until B3 is done.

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
- "How much freedom should agents have here?" — 3 cards: **Supervised** · **Balanced** (recommended) · **Autopilot**, each with 2-line explanation and "you can change this anytime".
- Primary: **Create workspace** → transition into S14 with the sidebar appearing.

## Sign-in (returning)
Card: lockup, "Welcome back, Nasr" · **Sign in with Touch ID** (primary) · "Use password" · "Use recovery code". After 5 failed attempts: 1-minute lock + Critical notification to other devices.

## iOS / web
Same steps for **server pairing**: iOS starts with A1 → "Connect to your Diwan" (scan QR from desktop Settings → Devices, or enter server URL + sign in) → Face ID enable → notifications permission. iOS never creates the owner.

## Arabic
All mirrored; step dots run right-to-left; email/URL inputs LTR.
