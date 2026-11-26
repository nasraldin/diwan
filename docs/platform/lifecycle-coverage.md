# Coverage of the software lifecycle

**Status:** a gap analysis, written on 11 November 2026 at the owner's request. It lists what a software factory needs from the first idea to running the product, where Moca Studio already specifies it, and what was missing. The owner approved specifying all ten gaps the same day: each now has a specification (FR-97–FR-106) and tasks DIW-816–857 in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). None is built.

**Scope diagram:** [the lifecycle and where the gaps are](#the-lifecycle-and-where-the-gaps-are) below; the built and planned parts are in the [target architecture](../architecture/target-architecture.md).

**How it was made.** From the documents and source read during the foundation audit ([15](../15-roadmap-and-tasks.md)). "Specified" means a document describes it; it does not mean built. The [implementation snapshot](../15-roadmap-and-tasks.md#current-implementation-snapshot) says what is built, which is the foundation and the first run screens.

## The lifecycle and where the gaps are

```mermaid
flowchart LR
  idea["1 Idea and intake"]
  req["2 Requirements"]
  design["3 Design"]
  plan["4 Planning"]
  build["5 Build"]
  review["6 Review"]
  test["7 Test"]
  secure["8 Security and compliance"]
  release["9 Release and deploy"]
  operate["10 Operate"]
  maintain["11 Maintain"]
  learn["12 Learn"]

  idea --> req --> design --> plan --> build --> review --> test --> secure --> release --> operate --> maintain --> learn
  learn -.-> idea

  classDef gap stroke-dasharray: 5 5
  class req,design,secure,operate,maintain,learn gap
```

Dashed stages had a gap when this was written; each is now specified in the document linked in the table of gaps below. Solid stages were already specified end to end.

## Stage by stage

| Stage | What a team needs | In Moca Studio | State |
|---|---|---|---|
| **1 Idea and intake** | Capture an idea anywhere; bring in existing work | Quick capture ([FR-09](../02-product-requirements.md)); import and sync from work systems (P35–P39) | Specified |
| **2 Requirements** | Turn an idea into a specification with acceptance criteria; keep it versioned and linked to work | The Planner breaks down features (DIW-405); versioned requirements and links (P04); acceptance criteria and readiness ([05](../05-agentic-scrumban.md)) | **Gap G1**: no place to write and review a specification |
| **3 Design** | From a design file to tasks and code; check the result against the design | A design connector is one extension among many | **Gap G2** |
| **4 Planning** | Backlog, board, sprints, dependencies, capacity | Board, sprints, WIP, dependencies ([05](../05-agentic-scrumban.md), P04); the dispatcher (DIW-404) | Specified. Estimating and forecasting are not: **gap G3** |
| **5 Build** | Agents write code in isolation, with handoff, questions and limits handled | Runs, adapters, worktrees and managed environments (P07–P13), handoff, fallback (DIW-213) | Specified; the foundation is built |
| **6 Review** | Independent review, human review of a diff, change requests | Reviewer stage (DIW-406), diff and review (P06), change requests (DIW-214) | Specified |
| **7 Test** | Test plans, automated and manual runs, devices, evidence, gates | Quality engine and devices (P16–P20), evidence (P26) | Specified |
| **8 Security and compliance** | Scan code, dependencies and secrets; licences; a bill of materials; gates on findings | The quality engine names security tools as adapters; Moca Studio's own repository has scans | **Gap G4**: no specification for securing the **projects** Moca Studio builds |
| **9 Release and deploy** | Environments, immutable releases, promotion, rollback, GitOps | Delivery (P31–P34) | Specified. Release notes and change logs are not: part of **gap G7** |
| **10 Operate** | See the running product; alerts; incidents become work | Moca Studio's own observability and backup (P44) | **Gap G5**: nothing for the product once it is deployed |
| **11 Maintain** | Dependency updates, scheduled jobs, reacting to events | Drift checks and the weekly retro are fixed schedules | **Gap G6**: no schedules or triggers the owner defines |
| **12 Learn** | Documentation kept current; what went well; which agent does what best; feedback from users | Architecture study (DIW-511), project knowledge (P28–P30), retro metrics ([05 §8](../05-agentic-scrumban.md#8-metrics-shown-in-usage--retro)), activity and insights ([FR-94](activity-and-library.md)) | **Gaps G7 and G8** |

### Across every stage

| Need | In Moca Studio | State |
|---|---|---|
| Autonomy and approvals | Policy engine, presets, approvals ([07](../07-settings-and-policies.md)) | Specified; the engine is built and not yet wired |
| Teams, roles, several nodes | Collaboration and authority (P14, P15) | Specified |
| People talking to each other about the work | Activity notes on a task | **Gap G9** |
| Cost and limits | Usage, budgets, account limits ([S08](../screens/S08-usage.md), [composer](composer.md)) | Specified |
| Extending the product | [Extensions](extensions.md); the public extension API (P40) | Specified |
| Automating Moca Studio from outside | The API has a published contract; the `moca` CLI is planned; outgoing webhooks are a notification channel | **Gap G10**: no supported automation interface |
| Settings, security, data | [Settings](settings.md) | Specified |
| Help inside the product | First run; the Assistant | Covered by the Assistant; no separate need found |
| Every client | Desktop built in part; iOS, web, Android and the Notch specified | Specified |

## The gaps, in the order I recommend

Each is now one specification, linked in the first column. The "State" column of the tables above records what was found before they were written.

| | Gap | What it adds | Why this order |
|---|---|---|---|
| **G4** · [FR-97](project-security.md) | **Security of the projects Moca Studio builds** | Scans for vulnerable dependencies, leaked secrets and insecure code as quality-engine adapters; licence checks and a bill of materials for each release; findings as work items; gates on severity. Self-hosted, open-source scanners only | Agents write code fast; without this, Moca Studio ships vulnerabilities at the same speed. It builds on the quality engine and gates already planned |
| **G6** · [FR-98](automations.md) | **Schedules and triggers** | Work that starts by itself: on a schedule (weekly dependency update, nightly test run), or on an event (a new issue, a failed check, an alert). Each is a policy-checked rule with a budget, visible and stoppable | It is what makes Moca Studio a factory and not a tool you operate by hand, and G4 and G5 both need it |
| **G1** · [FR-99](specifications.md) | **Specifications** | A place to write a requirement or specification with the Assistant, review it, version it, and turn it into work items with acceptance criteria; changes to it flag the work that depends on it | Everything downstream is only as good as the specification. Moca Studio's own repository works this way already ([documentation standards](../engineering/documentation-standards.md)) |
| **G5** · [FR-100](operations.md) | **Operating the delivered product** | Read health, logs and alerts from the targets Moca Studio deploys to, through connectors; an alert becomes an incident and a work item with the release that caused it; a runbook the agents may follow under policy | Closes the loop from deploy back to work. It needs delivery (P31–P34) first |
| **G7** · [FR-101](documentation-and-release-notes.md) | **Documentation, change logs and release notes** | Documentation generated from the code and the specifications and kept current as a change-request step; a change log and release notes from the work items in a release | Small, and it uses evidence Moca Studio already holds |
| **G8** · [FR-102](agent-performance.md) | **How well agents do** | Per agent, model and kind of task: first-pass success, review rounds, rework, cost. Used to suggest the profile chain; never to change it silently | Lets the supervisor choose agents from evidence. Needs runs to report their model ([run details](run-details-and-context.md)) |
| **G9** · [FR-103](discussion.md) | **Discussion** | Comments and mentions on work items, runs and change requests between people, with notifications | Needed once there are teams (P14); not before |
| **G2** · [FR-104](design-handoff.md) | **Design handoff** | From a design file to work items with the frames attached; a visual check of the built screen against its frame as test evidence | Valuable, but it rests on a design connector and the quality engine |
| **G3** · [FR-105](forecasting.md) | **Estimating and forecasting** | Sizes learned from past work, a forecast for a sprint or a release, capacity by account limits | Needs history before it can be honest |
| **G10** · [FR-106](automation-interface.md) | **An automation interface** | A supported way to drive Moca Studio from scripts: the CLI, scoped access tokens for the API, outgoing webhooks for every event | The contract exists; this is deciding what is supported and how it is authorised |

## What I checked and found no gap in

Isolation and sandboxing; handoff between agents and providers; approvals; multi-repository projects; database work ([Database Studio](database-studio.md)); offline and air-gapped use; backup and upgrade of Moca Studio itself; Arabic and English throughout; data export.

## What this analysis is not

It does not check that a specified feature is specified **well enough to build**; the foundation audit did that for the existing plans. It does not rank the gaps against work that is already planned: [What to build next](../15-roadmap-and-tasks.md#what-to-build-next) still starts with the foundation, because none of these gaps matters until runs, policy and the board work.
