# Specifications

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G1); not implemented. Community scope. Requirement FR-99. Tasks DIW-826–830, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

**Scope diagram:** [from an idea to verified work](#from-an-idea-to-verified-work) below; approved requirements feed the [policy and native work](../architecture/platform-features.md#policy-grants-and-native-work) flow.

## Purpose

Everything an agent builds is only as good as what it was asked to build. Today Moca Studio has work items with acceptance criteria, and a planner that breaks a feature down, but nowhere to write the feature itself, review it and keep it true. This adds specifications as first-class documents: written with the Assistant, approved by a person, versioned, and tied to the work that implements them.

## What exists today

| | Today |
|---|---|
| Work items, acceptance criteria, readiness | Specified ([05](../05-agentic-scrumban.md), P04) |
| Versioned requirements and typed links | Named in P04; no behaviour specified |
| A planner that breaks a feature into work | Specified (DIW-405) |
| A place to write, review and approve a specification | Not specified |

## What it adds

### Where a specification lives

In the project's own repository, as Markdown, in a folder the project chooses. Git is already where Moca Studio keeps the truth about code, so a specification is versioned, reviewed and branched the same way, and stays readable without Moca Studio. Moca Studio indexes it; it does not own it.

### What Moca Studio adds

- **Structure it can read.** A specification has a status, and requirements with stable ids, each with acceptance criteria. Moca Studio reads them from headings and lists by a documented convention; it does not need a special format.
- **Writing with the Assistant.** The owner describes what they want; the Assistant drafts and asks about what it does not know. An unknown is written as an open question, never as an invented requirement. The draft is a change request like any other.
- **Review and approval.** A specification is Proposed until a person approves it. Only approved requirements can become work that agents may start.
- **From specification to work.** The planner proposes work items from an approved specification; each item links the requirements it implements, and its acceptance criteria come from them. The owner accepts the proposal as today.
- **Change.** When an approved requirement changes, every work item linked to it is flagged *specification changed* and is not Ready until someone confirms it still holds. Work already done is flagged for a check, not reopened automatically.
- **Coverage.** For each requirement: the work items that implement it, the tests that verify it and their latest result. A requirement with no work, or no test, is shown as such.

### Rules

- A specification is evidence for agents, not an instruction that overrides policy.
- Statuses are the ones Moca Studio's own documents use: Proposed, Approved, Implemented, Verified, Superseded.
- Nothing is marked Implemented or Verified by a model's statement: Implemented needs merged work linked to it, Verified needs passing evidence.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`Specification`**: repository, path, revision, title, status.
- **`Requirement`**: a stable id within its specification, text, acceptance criteria, status.
- **Links:** work item implements requirement; test case verifies requirement (P16).
- **Events:** `specification.changed` with the requirement ids affected.

## From an idea to verified work

```mermaid
flowchart LR
  idea["An idea, in words"]
  draft["Draft with the Assistant<br/>unknowns become questions"]
  cr["Change request<br/>in the project's repository"]
  approved["Approved specification<br/>requirements with ids"]
  planner["Planner proposes work items"]
  work["Work items<br/>linked to requirements"]
  tests["Tests<br/>linked to requirements"]
  coverage["Coverage:<br/>requirement, work, test, result"]
  change["A requirement changes"]

  idea --> draft --> cr --> approved --> planner --> work
  approved --> tests
  work --> coverage
  tests --> coverage
  approved --> change
  change -->|"flag linked work"| work
```

## Security

- Only a person approves a specification; the Assistant and agents propose.
- Specification text is read as data when given to an agent.
- Access to a specification follows access to its repository and project.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| A specification does not follow the convention | Moca Studio lists what it could not read and indexes the rest; it never guesses a requirement |
| A requirement id is removed | Linked work is flagged; the link is kept with the last known text |
| Two requirements share an id | Both are refused until fixed |

## Acceptance evidence

- An idea becomes a draft with open questions, an approved specification, and proposed work items whose criteria match the requirements.
- Changing an approved requirement flags its work items and removes their Ready state.
- Coverage shows a requirement with no test.
- A model saying a requirement is done changes nothing without linked evidence.
- The specification is readable and complete in the repository with Moca Studio absent.

## Open decisions

1. **The convention** for ids and criteria in Markdown. Proposed: the one this repository uses (`FR-n` in a table or heading, criteria as a list).
2. **One folder or many.** Proposed: one configurable folder per project.

## Out of scope

A requirements-management database separate from the repository. Formal modelling languages.
