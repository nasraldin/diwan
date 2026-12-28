# Sharing a run

**[Current contract](../diwan/README.md).** Resolve readers on every stream and export. A shared run never grants access to a personal account. Prior implementation choices below apply only where compatible.

**Status:** approved target requirements (owner, 11 November 2026) for the **export file**; share links are **deferred**. Not implemented. Community scope. Requirement FR-91. Tasks DIW-765–767, and DIW-768 deferred, in the [implementation plan](../superpowers/plans/2026-11-11-run-sharing.md).

**Scope diagram:** [the two ways to share](#the-two-ways-to-share) below. The link route adds a public entry point to the [trust boundaries](../architecture/security.md), boundary B2.

## Purpose

Let the owner show someone what a run did: the steps, the result and the changes, without giving that person an account. Coding tools offer this as a private or public link to a session. Diwan needs its own answer, because it is self-hosted: a link points at the owner's own server, and the run may hold a private project's code.

## What exists today

A run is visible only to the signed-in owner. The desktop example can save a text summary of its sample run. A private sample excludes the transcript and requires redaction. Other sample summaries include the transcript only when selected, and omit operator-entered lines when redaction is on. The Library example saves documents as Markdown and its run export as plain text. Sharing data from an actual run remains an approved target. The only public routes are health, sign-in and first-run owner creation ([03 §2.1](../03-architecture.md#21-api-server-appsserver)).

## The two ways to share

```mermaid
flowchart TB
  owner(["Owner"])
  dialog["Share dialog<br/>what is included, what is left out,<br/>a warning for a private project"]
  snapshot["Run snapshot<br/>built on the server from the run's events,<br/>redacted, bounded, read-only"]
  file["Export file<br/>one self-contained HTML file<br/>no scripts, no network"]
  link["Share link<br/>unguessable token, expiry, revocable"]
  route["Public read-only route<br/>serves the stored snapshot only"]
  viewer(["Anyone the owner gives it to"])
  audit[("Event log<br/>shared, opened, revoked")]

  owner --> dialog
  dialog --> snapshot
  snapshot --> file
  snapshot -.-> link
  link -.-> route
  file --> viewer
  route -.-> viewer
  dialog --> audit
  route -.-> audit

  classDef later stroke-dasharray: 5 5
  class link,route later
```

| | Export file | Share link |
|---|---|---|
| What it is | A single HTML file the owner saves and sends by any means | A URL on the owner's Diwan server |
| Who can open it | Anyone who has the file | Anyone who has the link **and can reach the server** |
| Works offline and air-gapped | Yes | No |
| New attack surface | None: no route, no listener | A public, unauthenticated route |
| Can be withdrawn | No: a sent file is out of the owner's hands | Yes: revoke or let it expire |
| Decision | **Approved** (DIW-765–767) | **Deferred** (DIW-768; [decision 1](#decisions)) |

Both are built from the same **snapshot**, so what a viewer sees is the same either way and is decided once.

Solid lines are the approved delivery; dashed lines are the deferred link.

## Why a link is not the default

- By default a Diwan server listens on loopback or a private network (`APP_HOST` defaults to `127.0.0.1`, [03 §2.1](../03-architecture.md#21-api-server-appsserver); [deployment](../architecture/deployment.md)). A "public" link would work only for people on that network, which is not what the word promises. The dialog must say who can actually reach it.
- Every other route needs a session or a runner key. A share route is the first that serves owner data to an anonymous caller. It needs its own review, rate limits and abuse tests before it exists, and an ADR.
- Diwan's commitments are local-first and no vendor cloud. Diwan does not host shared runs anywhere else, in either edition.

## What a shared run contains

A snapshot is a copy taken at the moment of sharing. It does not update, and it is not a window into the live run.

| Included by default | Off by default, the owner may add | Never included |
|---|---|---|
| Title, key, agent, model as reported, state, start and end, duration | File diffs | Secrets, tokens, environment values |
| The Timeline: steps, commands, tool calls, questions and answers | The terminal's raw output | The run log on the machine |
| Files changed: paths and line counts | Cost and token usage | Machine names, the home folder and absolute paths outside the worktree |
| The checkpoint commit id | The initial prompt | The owner's email, devices, sessions, other runs and projects |
| | | Tool-server names and instruction file contents |

- The dialog lists exactly what will be shared, with counts ("42 steps, 7 files"), before anything is created.
- **Redaction is not a guarantee.** Run events are already scrubbed of the secrets Diwan injected ([03 §2.4](../03-architecture.md#24-runner-appsrunner)). An agent's own words can still quote code, a path or a credential it read from a file. The dialog says so plainly, and a project that is private or local-only shows a warning the owner must acknowledge.
- A snapshot is bounded: at most 2,000 Timeline entries and 5 MiB; a longer run is cut from the oldest end and says so.

## Rules

- **The owner decides, every time.** Sharing is a new action, `run.share`, with default mode **Ask** and risk **high** when diffs, terminal output or the prompt are included ([07 §4](../07-settings-and-policies.md#4-action-catalog-v1)). Until policy is wired into the server (P03), every share needs an explicit confirmation in the dialog and a recent sign-in (step-up), like other sensitive owner actions.
- **No agent can share.** `run.share` is not offered to the Assistant or to any agent tool; a model cannot propose it on the owner's behalf in the first version.
- **Everything is recorded.** `run.shared` (what was included, export or link), `run.share_opened` (link only: time and a coarse network origin, no tracking beyond that) and `run.share_revoked` are events in the log.
- **A link is narrow.** 256 bits of randomness; only its hash is stored; it expires (default 7 days, at most 30); it serves one stored snapshot and nothing else; it sets no cookie, runs no script and carries `noindex`; it is rate-limited; revoking it or deleting the run ends it at once.
- **A viewer is anonymous and read-only.** There is no comment, no reply and no path from a share to any other data.
- **Teams.** When membership exists (P14), sharing with a member is ordinary access through their role, not this feature. This feature is for people outside the installation.

## Domain and contracts

Additive; nothing existing changes meaning.

- **`RunSnapshot`**: the bounded, redacted view listed above, with `runId`, `createdAt`, `includes` (the options chosen) and `truncated`.
- **`RunShare`** (link only): `id`, `runId`, `tokenHash`, `includes`, `createdAt`, `expiresAt`, `revokedAt`, `openCount`, and the stored snapshot. One table, `run_shares`.
- **Routes:** `createRunSnapshot` (owner, step-up) returns a `RunSnapshot` for export. Link only: `createRunShare`, `listRunShares`, `revokeRunShare` (owner, step-up for create), and `getSharedRun` (**public**) at a path outside `/v1`, answering only with the stored snapshot rendered as static HTML.
- **Action:** `run.share` in the action catalog, with conditions for what is included.
- **Events:** `run.shared`, `run.share_opened`, `run.share_revoked`.

## Security

| Threat | Mitigation |
|---|---|
| A secret in the agent's own text reaches a viewer | Injected secrets are already redacted; the dialog warns that other sensitive text may remain; diffs, terminal output and the prompt are off by default; the owner previews the snapshot before it leaves |
| A link is guessed or enumerated | 256-bit token, hash stored, constant-time lookup, rate limit, identical answer for unknown, expired and revoked links |
| The public route is used to reach other data | It reads one table by token hash and returns a stored document; it shares no code path with the session routes and never queries live run state |
| Script or markup in agent text runs in a viewer's browser | The export and the link render text inertly, with a strict content security policy and no script at all |
| A link outlives its purpose | Expiry is mandatory; the Run view shows active links with Revoke |
| The link leaks through a referrer or a search engine | `Referrer-Policy: no-referrer`, `noindex`, no outbound links in the page |
| An exported file is passed on | Stated in the dialog: a file cannot be withdrawn |

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The run is still going | Sharing is allowed; the snapshot says it was taken mid-run and at what time |
| The snapshot exceeds its bounds | It is cut from the oldest end and marked truncated; nothing fails |
| Saving the export file fails | The owner sees the reason and nothing is recorded as shared |
| The server is not reachable from outside | The link dialog says who can reach it, from the server's own allowed hosts; it does not claim the link is public |
| The run is deleted | Its links stop working; exported files are unaffected |

## Acceptance evidence

- An exported file opens in a browser with no network, shows the Timeline and files, and contains no script and no request to any host.
- A fixture run with an injected secret, an absolute home path and a machine name yields a snapshot with none of them.
- The dialog lists what is included, and a private project cannot be shared without acknowledging the warning.
- Link only: an unknown, expired and revoked link give the same answer; a revoked link stops within one request; the public route cannot return anything but a stored snapshot (abuse tests); opening a link records an event.
- English and Arabic, light and dark, for the dialog and for the shared page, which follows the language it was shared in.

## Decisions

Decided by the owner on 11 November 2026.

1. **Share links.** Deferred. The export file is built; DIW-768 is not started until the owner asks for links, and then only after its ADR is accepted. The link rules above stay as the design to start from.
2. **Default contents.** The Timeline and file names are on; diffs, terminal output, the prompt and cost are off.
3. **Link lifetime, if links are built.** 7 days by default, 30 at most, never permanent.
4. **A run that is still going.** May be shared, as a snapshot marked with the time it was taken.

## Out of scope

Hosting shared runs outside the owner's server; live or updating shares; comments; sharing a project, a board or a conversation; team access, which is P14.
