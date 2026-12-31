# 08 · Notifications

[Project architecture](diwan/project-operations.md) · Show deadline uncertainty and failed integration reasons.

[Session architecture](diwan/session-terminal.md) · Notify on verified blockers without exposing private output.

[Incident severity](diwan/security-operations.md#the-unattended-laptop) and delivery priority are separate. Route S3 and S4 immediately, redact sensitive evidence and check access again when an action opens.

[Supervisor delivery](diwan/continuity.md#operator-view-and-away-mode) maps info to Silent or Digest, routine updates to Digest, needs_you to Important and critical to Critical. Use Silent by default for idle checks. A substitute receives only still-authorized actions.

Route actionable blockers to the assigned supervisor and authorized substitutes. Deduplicate notifications by task, attempt and cause. A notification is never authorization. Expire stale actions after [transfer](diwan/transfer.md).

## 1. Model

```
Domain events → Notification rules → Notification (one per thread) → Channel deliveries
```

- Every notification belongs to a **thread** (`threadKey`, usually the work item). "Failed, retried, succeeded" is one thread, not three alerts.
- **Read state syncs everywhere.** Acting in Telegram marks it read on desktop and iOS.
- Every delivery is logged (channel, state, time, error).

## 2. Severities

| Severity | EN / AR | Examples | Default channels | Quiet hours |
|---|---|---|---|---|
| `critical` | Critical / حرج | Budget exceeded and paused, all providers unavailable, auth failure, security finding (high), kill switch triggered | In-app, push, Telegram, email | Ignored |
| `needs_you` | Needs you / بانتظارك | Approval requested, agent question, task Failed after retries | In-app, push, Telegram; escalate to WhatsApp after 30 min | Held unless separately classified Critical |
| `update` | Update / تحديث | PR ready, task Done, provider switched, plan proposal ready | In-app, push | Held |
| `info` | Info / معلومة | Run started, retries, cooling ended | In-app only, daily email digest | Held |

Group labels (the routing rows in Settings › Notifications) use the plural where it reads naturally: Critical / حرج · Needs you / بانتظارك · Updates / التحديثات · Info / معلومات (`severityGroup.*` in `packages/i18n`).

## 3. Event catalog (v1)

| Event id | Severity | Title (EN) | Inline actions |
|---|---|---|---|
| `approval.requested` | needs_you | Approve: {action} | Approve · Deny · Open |
| `run.question` | needs_you | {agent} asks: {question} | Reply · Open |
| `task.failed` | needs_you | {key} failed: {reason} | Retry · Open |
| `budget.exceeded` | critical | Budget reached on {project} | Request revised budget · Review obligations |
| `provider.unavailable` | critical | No provider available for {profile} | Open Agents |
| `provider.auth_failed` | critical | {account} sign-in failed | Open Agents |
| `security.finding` | critical/needs_you | Security finding on {key} | Open |
| `pr.ready` | update | PR #{n} ready for review | Open PR |
| `task.done` | update | {key} done | Open |
| `provider.switched` | info/update | {from} limit reached — {to} took over | Open |
| `plan.proposed` | update | Plan ready for {item}: {n} tasks | Review plan |
| `catchup.daily` | info | Since you last looked | Open Home |
| `auth.new_device` | critical | New sign-in on {device} | It was me (`device.confirm`) · Revoke (`device.revoke`) |
| `auth.failed_attempts` | critical | {count} failed sign-in attempts | View devices (`devices.open`) |
| `project.provisioned` | update | {project} is ready | Open board · Plan first feature |
| `project.provision_failed` | needs_you | Setting up {project} stopped at: {step} | Fix · Retry |
| `repo.drift_detected` | needs_you | {repo}: {setting} changed on {host} | Fix · Ignore |
| `machine.offline` | update | {machine} went offline · {n} runs paused | Open Machines |
| `assistant.basic_mode` | info | All providers cooling down — Assistant in basic mode until {time} | Open Agents |
| `language.outdated` *(planned)* | info | {language}: {n} new strings to translate | Translate with Diwan · Open |
| `language.translated` *(planned)* | update | {language} is translated · {n} strings to review | Review |
| `language.translation_paused` *(planned)* | needs_you | Translating {language} paused: no provider available | Open Agents · Resume |

Auth notifications carry `deviceId` when they are about one device: `auth.new_device` sets it to the device that signed in, and its actions answer `confirmDevice` or `revokeDevice` for that device ([03 §2.1](03-architecture.md)); Revoke is a step-up operation, so the client asks for the passkey first unless the session signed in or unlocked in the last 10 minutes ([14 §3](14-security-and-privacy.md)). Its body reads “If this wasn’t you, revoke it now.” `auth.failed_attempts` has no `deviceId` (a failed sign-in has no device yet); one is sent per lock, and its body gives the lock length, which grows with consecutive locks: “Sign-in is locked for {minutes} minutes.” (1, 5, 15, then 60, [14 §3](14-security-and-privacy.md)).

## 4. Routing rules

```yaml
notifications:
  routes:
    - when: { severity: critical }           to: [inapp, push, telegram, email]
    - when: { severity: needs_you }          to: [inapp, push, telegram]
      escalate: { after: 30m, to: [whatsapp] }
    - when: { severity: update, workspace: home }  to: [inapp]
    - when: { severity: info }               digest: { daily: "08:00", to: email }
  quietHours: { start: "23:00", end: "07:00" }   # the notifications.quietHours setting (07 §1)
  awayMode:
    needs_you: [push, telegram]
  groupBy: thread
```

Routing uses the same scopes and explain tooling as settings ([07](07-settings-and-policies.md)).

## 5. Channels

| Channel | Implementation | Inbound actions | Notes |
|---|---|---|---|
| In-app | WebSocket → desktop panel, iOS inbox, web | All | Source design for all channels |
| Push (iOS) | APNs (token auth), actionable categories, Live Activities | Approve/Deny (low-medium risk), Reply | High-risk opens the app → Face ID |
| Telegram | Bot (grammY), inline keyboards | Approve/Deny, Reply, Retry | Accepts only the owner's chat id |
| WhatsApp | WhatsApp Business Cloud API, interactive buttons | Approve/Deny, Reply | Outside the 24-hour window only approved templates can be sent → used for escalation. Templates exist in English and Arabic only, so custom text and added languages don’t apply here ([21 §7](21-languages-and-text.md)) |
| Email | SMTP / Resend, React Email templates (EN/AR, RTL) | Signed, single-use, 15-min links | Digest + critical |
| Webhook | Signed JSON POST | — | Slack/Discord/others later |

## 6. Templates

Each event has one template with locale variants (`en`, `ar`). *Planned ([21 §7](21-languages-and-text.md)): templates become message keys rendered at delivery in the channel’s language, so custom text and added languages apply (WhatsApp excepted).* Fields: `title`, `body`, `meta` (project · key · time), `actions[]`. Arabic templates are RTL; code, IDs and costs stay LTR inside bidi isolation (`⁨…⁩`).

## 7. In-app notification centre

- Desktop: right-hand panel (collapsible), tabs **Needs you · Updates · Info**, grouped by thread, keyboard navigation (`J/K`, `A` approve, `D` deny, `E` mark done).
- iOS: Inbox tab with the same tabs, swipe actions, batch approve for low-risk.
- Web: same as desktop panel; full-screen on narrow widths.
- *Proposed 16 November 2026, not approved:* archived and cleared states, and the rule that a waiting approval or question is never archived or cleared ([shell panels](platform/shell-panels.md#mark-read-archive-clear), DIW-903).
