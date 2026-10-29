# 14 · Security & privacy

Diwan executes code-writing agents with access to repositories and credentials. Security is a product feature, not an add-on.

## 1. Assets

| Asset | Where it lives | Protection |
|---|---|---|
| Provider API keys, git credentials | Runner OS keychain | Never sent to the control plane; injected per run as env vars; redacted from logs |
| Source code | Runner disks, GitHub | Never stored on the control plane (only diffs/summaries for review UI) |
| Channel tokens (APNs, Telegram, SMTP, WhatsApp) | Server secrets (SOPS / Docker secrets) | Not exposed to agents |
| GitHub App private key | Server secrets | Minimal repo permissions |
| Approvals & audit | PostgreSQL | Append-only events; nightly backups |

## 2. Threats and mitigations

| Threat | Mitigation |
|---|---|
| **Prompt injection** in repo content, issues or web pages instructs an agent to exfiltrate secrets or push to main | Policies enforced outside the model (runner hooks, sandbox, path/command guards); `secrets.read` Off 🔒; `git.force_push` Off 🔒; merge to default branch Ask 🔒; network egress Ask |
| Agent escalates its own permissions | Agents can only *propose* policy changes (Ask 🔒) — P4 |
| Agent edits outside its worktree | Worktree jail + path guard; runner rejects writes outside |
| Secret leakage in commits/logs | Secret scanning in QA gate; log redaction of known secret values |
| Remote approval spoofing (Telegram/email) | Telegram bound to owner chat id; email links signed, single-use, 15-min expiry; high-risk approvals only in-app with Face ID |
| Stolen phone | Face ID for high-risk; device tokens revocable from desktop; Away mode can require re-auth |
| Exposed control plane | No public ports; Tailscale only; mutual auth with device tokens |
| Malicious dependency added by agent | `deps.add` Ask; Security review on dependency changes |
| Supply chain of adapters/CLIs | Pinned versions per runner; contract tests before upgrade |

## 3. Device pairing

1. Desktop (already on the tailnet) shows a pairing QR containing a one-time code.
2. iOS/web scans/enters it → receives a long-lived device token bound to device id.
3. Devices listed in **Settings → Devices** with last seen, revocable instantly.

## 4. Privacy

- Single user; no telemetry leaves your infrastructure.
- Provider data handling follows each provider's terms; Diwan shows which provider saw which task.
- Logs retained 90 days by default; configurable.
