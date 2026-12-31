# Documentation, change logs and release notes

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G7); not implemented. Community scope. Requirement FR-101. Tasks DIW-837–839, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The design choices below are settled. Implementation remains pending.

**Scope diagram:** [from a change to release notes](#from-a-change-to-release-notes) below; the change log is built from the release in [delivery and releases](../architecture/platform-features.md#delivery-and-releases).

## Purpose

Documentation falls behind the code when updating it is a separate job. Release notes are written by hand from memory. Diwan holds what both need: which work changed which code, and what each release contains. This makes current documentation part of finishing a task, and produces the change log and release notes from the record.

## What exists today

| | Today |
|---|---|
| An architecture study that writes an overview | Specified (DIW-511) |
| Definition of Done | Specified ([05 §3](../05-agentic-scrumban.md#3-definition-of-done-dod)) |
| Releases with their contents | Specified (P34) |
| Keeping documentation current; change logs; release notes | Not specified |

## What it adds

### Documentation that stays current

- **A map from code to documents.** Each project says which documents describe which parts of the code, by path rules, and by the knowledge graph when that exists (P28).
- **A step in the flow.** When a change touches code that a document describes, the agent updates the document in the same change request, or states why no change is needed. The reviewer stage checks it.
- **A Definition of Done criterion**, on by default: documentation matches the change. It is the same rule this repository applies to itself.
- **Stale documents are listed.** A document whose code changed without it is shown, with the changes since.

### Change log

Built for each release from the work items and change requests it contains: grouped by kind (added, changed, fixed, security), each entry linking its work item. It is generated, so it is complete; it is never written from a model's recollection.

### Release notes

The Assistant drafts notes for people from the change log: what matters to a user, in the project's languages. A person edits and approves them. Every statement in the draft links to a change-log entry; a sentence with no entry behind it is not allowed in the draft.

### Rules

- Generated text is a draft until a person approves it. The change log, being a list of facts, needs no approval.
- Security fixes are listed without details that would help an attacker until the owner chooses to disclose.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **Project setting:** the documentation map (path rules).
- **`ChangeLog`** per release: entries with kind, text, work item and change request.
- **`ReleaseNotes`** per release and language: draft, approved text, approver.
- **Readiness:** a documentation criterion in the Definition of Done.

## From a change to release notes

```mermaid
flowchart LR
  change["A change touches code"]
  map["Documentation map"]
  update["Agent updates the document<br/>in the same change request"]
  review["Reviewer checks it"]
  release["Release"]
  log["Change log<br/>from work items"]
  draft["Release notes draft<br/>every statement linked"]
  person["A person edits and approves"]

  change --> map --> update --> review --> release --> log --> draft --> person
```

## Security

- Release notes go nowhere outside Diwan without a person's approval.
- Security entries follow the owner's disclosure choice.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| No documentation map | The criterion is skipped and the project is told it has none |
| The agent says no documentation change is needed | Its reason is recorded for the reviewer |
| A work item has no kind | Listed under *changed* |

## Acceptance evidence

- A change to mapped code without a documentation change fails the criterion.
- A release's change log lists every work item in it and nothing else.
- A draft sentence with no change-log entry is rejected.
- Notes are produced in English and Arabic from the same change log.

## Decisions from the cross-domain review

Settled for the [target design](../diwan/review-tools.md#p19). Publish the same reviewed manifest to the repository changelog and release record. Use added, changed, fixed, security and removed.

## Out of scope

Hosting a documentation site. Translating documentation.
