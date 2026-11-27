# An automation interface: command line, tokens and webhooks

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G10); not implemented. Community scope. Requirement FR-106. Tasks DIW-854–857, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

> **Accepted target, 22 November 2026:** [ADR-0023](../adr/0023-headless-node.md) decides that the command line covers every API method, checked by the build, instead of the subset described here ([node service](node-service.md#command-line)).

**Scope diagram:** [how a script reaches Moca Studio](#how-a-script-reaches-moca-studio) below; access tokens are a new credential on boundary B2 of the [trust boundaries](../architecture/security.md).

## Purpose

People will want to drive Moca Studio from scripts and connect it to other systems. Moca Studio has a published API contract, a planned command-line tool and one outgoing webhook used as a notification channel. None of that is a supported way to automate. This decides what is supported and how it is authorised.

## What exists today

| | Today |
|---|---|
| API contract | **Built**: every route is declared once and published as OpenAPI ([03 §2.1](../03-architecture.md#21-api-server-appsserver)) |
| Authentication | **Built** for people: sessions per device. Nothing for scripts |
| `diwan` command line | A scaffold; `moca config` is specified (DIW-407) |
| Outgoing webhooks | One, as a notification channel ([08](../08-notifications.md)) |

## What it adds

### Access tokens

- A person creates a token for a script, with a name, the **scopes** it needs and an expiry (at most one year; default 90 days).
- Scopes map to the action catalog: a token can do a named subset of what its creator can, never more, and never credential or policy changes.
- Created with a recent sign-in, shown once, stored only as a hash, listed with when each was last used, revocable at once.
- A request with a token is checked by policy as its creator, and recorded as the token.

### Command line

`diwan` signs in with a token or a device session and covers the daily work: status, runs (start, watch, pause, stop), work items, approvals, and settings (`moca config`, DIW-407). Its output is readable by people and, with a flag, by scripts. It adds no capability the API lacks.

### Outgoing webhooks

- The owner registers an address and the events it wants. Each delivery is signed so the receiver can verify it, and carries the event's id so the receiver can ignore a repeat.
- Deliveries retry with increasing gaps for a day, then stop and are listed as failed. A delivery log shows each attempt.
- Addresses on private networks are refused unless the owner allows that host, so a webhook cannot be used to reach inside the network.
- Payloads use the published event contracts and contain no secret.

### Compatibility

The `/v1` API and event contracts follow a written rule: additions are allowed; a removal or a change of meaning needs a new version and a notice period. A contract test fails a change that breaks it.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`AccessToken`**: name, scopes, creator, expiry, last used, hash. One table.
- **Routes:** create, list and revoke tokens (step-up for create); the auth check accepts a token where a route allows it.
- **`WebhookEndpoint`** and **`WebhookDelivery`**.
- **A decision record** for token authentication beside sessions, proposed in DIW-854 before code ([ADR-0014](../adr/0014-owner-account-and-device-sessions.md) covers sessions only).

## How a script reaches Moca Studio

```mermaid
flowchart LR
  script["Script or CLI"]
  token["Access token<br/>scopes, expiry"]
  api["API server<br/>same routes, same contracts"]
  policy["Policy engine<br/>as the token's creator,<br/>within its scopes"]
  log[("Event log<br/>recorded as the token")]
  hooks["Outgoing webhooks<br/>signed, retried, logged"]
  other["Other systems"]

  script --> token --> api --> policy --> log
  log --> hooks --> other
```

## Security

- Tokens are hashed, scoped, expiring and never able to change credentials, policy or other tokens.
- A token cannot unlock an idle-locked session or satisfy step-up.
- Webhook targets are checked against private ranges on every attempt, after name resolution.
- Every token request is recorded with the token's id; a revoked token fails on its next request.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| A token is expired or revoked | 401 with a code that says which |
| A scope is missing | 403 naming the scope |
| A webhook receiver is down | Retries, then listed as failed; events are not lost from the log |
| A receiver is slow | The delivery times out and retries; it never blocks Moca Studio |

## Acceptance evidence

- A token with the run scope can start a run and cannot change a setting.
- A token cannot create another token or change policy, whatever its scopes.
- A revoked token is refused on the next request.
- A webhook to a private address is refused; an allowed one is delivered once per event id and can be verified by its signature.
- A change that removes a field from a `/v1` response fails the compatibility test.

## Open decisions

1. **Token lifetime.** Proposed: 90 days by default, one year at most, no permanent tokens.
2. **Which CLI commands first.** Proposed: status, runs and approvals.
3. **Notice period for a breaking change.** Proposed: two minor releases.

## Out of scope

An SDK in other languages (the OpenAPI document lets others generate one). Incoming webhooks (they are connectors and [automation](automations.md) triggers).
