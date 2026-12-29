# Session Center, profiles and controls

[Sessions](sessions.md) · [Bilingual lab](visuals/README.md#try-the-session-examples) · [Benchmarks](session-benchmarks.md)

## Session Center

![Session Center example](visuals/ses-center.svg)

Provide the same semantic views and commands in Majlis, Rukn, Studio, Marsad and installed styles. Search and filter authorized sessions by project, participant, type, state or host. Page summaries without subscribing to every stream. Display current controller, last progress, blocker, checkpoint age, recovery level, input authority and cost. Unknown or stale status needs a timestamp. Reveal no counts for inaccessible tenants.

Open in a separate window, attach, request control, review approvals, inspect CPU, memory, GPU, storage, tokens and network, transfer eligible work, recover, terminate, record or archive through checked commands. Differentiate UI, agent, runner and model costs. Do not charge shared buffers twice. Test keyboard, screen readers, Arabic and English, both themes, mobile, split panes and a device change during streaming.

## Six profiles

![Profile budgets](visuals/ses-profiles.svg)

| Profile | Active cache ceiling | Scrollback lines | Checkpoint | Sharing | Recording |
|---|---:|---:|---|---|---|
| Lightweight | 8 MiB | 200 | Milestones | Private | Off |
| Balanced | 32 MiB | 2,000 | 5 min | Private | Off |
| Persistent | 64 MiB | 5,000 | 1 min | Private | Policy |
| Collaborative | 32 MiB | 2,000 | 2 min | Explicit grants | Policy |
| Secure | 8 MiB | 100 | Protected | Restricted | Off |
| Ephemeral | 8 MiB | 200 | None | Private | Off |

Balanced is the ordinary default. Prefer Persistent for long unattended work under supervisor policy. Use Lightweight for short exchanges, Collaborative for governed handoff, Secure for sensitive sessions and Ephemeral for disposable experiments. Clean ephemeral data on exit subject to required audit and holds. Protected means approved storage and capture boundaries only. Policy recording still requires consent.

Values are proposed tuning seeds. Active cache limits are ceilings, never preallocations. Also cap bytes per line, aggregate scrollback and active windows. Adaptive may reduce residency. Keep session profile independent of installation preset, recovery profile, performance profile, autonomy and workspace. Validate profile changes against stricter project and device limits. Show reduced recovery before applying. Never retroactively publish history or start recording on a profile switch.

## Twelve features

| ID | Feature | Acceptance exercise |
|---|---|---|
| SES-X1 | Universal Session Resume | Attach from another authorized device and disclose the actual recovery level. |
| SES-X2 | Session Time Machine | Scrub decisions, changes, agent and spend without executing recorded actions. |
| SES-X3 | Smart Conversation Compaction | Preserve source references and decisions, then invalidate a revoked summary. |
| SES-X4 | Conversation Branching & Comparison | Compare agents, models, cost and verified quality from a common revision. |
| SES-X5 | Live Agent Intervention | Pause, redirect, add instructions, change model or agent, take control, delegate and resume at checked safe points. |
| SES-X6 | Session Handoff | Review a sanitized digest of goal, progress, blockers and next actions before transfer. |
| SES-X7 | Terminal Replay | Change playback speed and seek to permitted commands, errors and stops without writing to a PTY. |
| SES-X8 | Smart Blocker Detection | Distinguish a quiet build, missing heartbeat, resource wait and typed permission request. |
| SES-X9 | Session-to-Task & Knowledge | Create a linked task, bug, requirement, decision, knowledge entry, skill proposal or documentation draft subject to privacy review. |
| SES-X10 | Session Resource Inspector | Attribute a slow panel to presentation, runner, agent or provider and verify release after close. |
| SES-X11 | Multi-Agent Conversation Rooms | Bound participants, turn order, rounds, duration and spend. Stop recursive agent replies. |
| SES-X12 | Personalized Session Restoration | Rebuild a scoped absence digest with approvals, outcomes, spend and authorized deep links. |

![Architecture council and return digest](visuals/ses-room.svg)

Nasr asks Atlas for architecture, Nour for performance evidence and Omar for control boundaries. Hadi supervises, enforces the room budget and consolidates verified findings. Recheck membership before fan-out. Restore the user’s last permitted reading position on return. The illustrative eight-hour digest includes 24 completions, 12 ongoing sessions, seven resolved problems, three approvals and $12.84 of $50. Deduplicate changes by event ID and retain a read watermark. Opening the digest grants no approvals.

## Target CLI

Proposed command surface. See [beta CLI](../user-guide/README.md#command-line) for shipped behavior. These examples assume an explicitly selected and verified context. Require explicit server, organization and project targets for automation and sensitive operations. Support JSON results, stable errors and non-interactive mode. Missing authority or consent must return a structured refusal. Follow interactive confirmation and control checks across UI, API and CLI.

```bash
diwan session list
diwan session inspect 1042
diwan session attach 1042
diwan session detach 1042
diwan session resume 1042
diwan session recover 1042

diwan chat list
diwan chat open 28
diwan chat search "authentication"
diwan chat branch 28 --from 142
diwan chat export 28 --format markdown

diwan terminal list
diwan terminal open --project posta
diwan terminal attach 42 --read-only
diwan terminal request-control 42
diwan terminal release-control 42
diwan terminal replay 42

diwan session blocked
diwan session handoff 1042 --agent atlas
diwan session migrate 1042 --runner runner-03
diwan session stats
diwan session health 1042
diwan session benchmark
```
