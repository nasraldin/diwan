# Discussion

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G9); not implemented. Community scope. Requirement FR-103. Tasks DIW-843–847, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The design choices below are settled. Implementation remains pending.

**Scope diagram:** [what a comment can do](#what-a-comment-can-do) below; access follows [collaboration and authority](../architecture/platform-features.md#collaboration-and-project-authority).

## Purpose

Once more than one person uses an installation, they need to talk about the work where the work is. This adds comments and mentions on work items, runs, change requests and specifications. It depends on teams (P14); for a single owner it is a place for notes.

## What exists today

| | Today |
|---|---|
| Activity notes on a task | Specified: `diwan.task.comment` for agents ([09 §5](../09-skills-and-plugins.md#5-built-in-mcp-tools-exposed-to-agents)) |
| Review comments on a code host | Ingested with change requests (DIW-214) |
| Comments and mentions between people | Not specified |

## What it adds

- **Where it lives:** a Discussion tab on the work item, beside Activity, and inline under the line for a thread on a diff.
- **Threads** on a work item, a run, a change request, a specification and an incident. A thread can be about the whole thing or a line of a diff or document. A thread is resolved by a person.
- **Mentions** of a person notify them through the existing channels and rules ([08](../08-notifications.md)).
- **Mentioning an agent** is a request to that agent profile about this item. It is treated exactly as a message typed in the composer: it goes through policy, and it starts or steers a run only if the person could have done that themselves.
- **Agents read comments as data.** A comment is context for a run; it never changes an agent's rules, and a comment from someone without the right to direct agents is not passed as a request.
- **Code host comments** on a change request appear in the same thread and replies go back, under the connector's mode ([connector sync](connector-sync-and-migration.md)). Agent replies are posted under the agent's own identity.
- **Edits and deletions** are recorded. The original of an edited comment is kept for the activity log.
- Text is Markdown, rendered inertly; attachments go through the [Library](activity-and-library.md#the-library-fr-95).

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`Thread`** on a subject (item, run, change request, specification, incident) with an optional anchor (file, line, revision).
- **`Comment`**: author (person or agent), text, time, edited, reply-to.
- **Events:** `comment.created`, `thread.resolved`; **notification events** for mentions.

## What a comment can do

```mermaid
flowchart LR
  person(["Member"])
  thread["Thread on an item,<br/>run or change request"]
  mentionp["Mention of a person"]
  mentiona["Mention of an agent"]
  notify["Notification rules"]
  policy["Policy engine<br/>as for a composer message"]
  run["Run started or steered"]
  host["Code host comments<br/>both ways"]

  person --> thread
  thread --> mentionp --> notify
  thread --> mentiona --> policy --> run
  thread <--> host
```

## Security

- Who may read and write a thread follows access to its subject.
- A mention of an agent has no more power than its author.
- Comment text is untrusted input to agents and is rendered inertly to people.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The code host is unreachable | Comments are kept and sent later; nothing is lost or duplicated |
| A mentioned person has no access | They are not notified and the author is told |
| The subject is deleted | Its threads go with it; the activity log keeps that they existed |

## Acceptance evidence

- Two members discuss a line of a diff; resolving the thread is recorded.
- A mention of an agent by someone who may not start runs starts nothing.
- A code host review comment appears in Diwan and a reply appears on the host once.
- Markup in a comment cannot run or change the page.

## Decisions from the cross-domain review

Settled for the [target design](../diwan/review-connections.md#p28). Use the same discussion model for private owner notes. Defer reactions and rich formatting.

## Out of scope

Chat rooms and direct messages. Video or voice.
