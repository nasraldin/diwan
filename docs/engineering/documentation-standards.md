# Documentation standards

[ADR-0033](../adr/0033-diwan.md), its [graph amendment](../adr/0034-knowledge-graph.md), [installation decision](../adr/0035-installation-presets.md), [supervision decision](../adr/0036-supervision.md), [security decision](../adr/0037-security.md) and the [Diwan index](../diwan/README.md) govern current direction. Prior ADRs remain immutable. Older plans, screenshots and design handoffs preserve evidence only where their choices have been superseded. Keep active decisions, beta facts, open experiments and measured results distinguishable.

> **Status:** adopted 11 November 2026 (PR #49). How Diwan's documents, diagrams and tasks are organised, which one wins when two disagree, and what their statuses mean. The quality bar for a change is in [engineering standards](engineering-standards.md).

## 1. Where each kind of truth lives

Every fact has one home. Other documents link to it; they do not restate it with different words.

| Kind | Home | Answers |
|---|---|---|
| Vision and principles | [01](../01-vision-and-principles.md) | Why Diwan exists; P1–P10 |
| Product requirements | [02](../02-product-requirements.md) (FR, US), [23](../23-editions-and-commercial-boundary.md) for the edition of each feature | What the product must do, and for whom |
| Architecture decisions | [ADRs](../adr/README.md) | Why a structural choice was made, and its status |
| Architecture and domain | [03](../03-architecture.md), [04](../04-domain-model.md), [14](../14-security-and-privacy.md), and the [diagrams](../architecture/README.md) | How the system is built: components, entities, states, trust boundaries |
| Feature specifications | [05](../05-agentic-scrumban.md)–[09](../09-skills-and-plugins.md), [17](../17-first-run-and-project-lifecycle.md), [18](../18-diwan-assistant.md), [21](../21-languages-and-text.md), [22](../22-diwan-notch.md), [`platform/`](../platform/), [`screens/`](../screens/README.md) | How one feature behaves |
| Implementation plans | [`superpowers/plans/`](../superpowers/plans/) | How a feature is built, task by task |
| Tasks and status | [15](../15-roadmap-and-tasks.md) | What is planned, in what order, and what exists today |
| Engineering standards | this folder, [16](../16-conventions.md), [13](../13-tech-stack.md), [19](../19-voice-and-copy.md) | How people and agents work |
| Agent rules | [`AGENTS.md`](../../AGENTS.md), [`config/agent-policy.json`](../../config/agent-policy.json) | What an agent must and must not do |
| Operations | [`deploy/README.md`](../../deploy/README.md), [SECURITY.md](../../SECURITY.md) | How to run, back up and report |
| Names | [glossary](../glossary.md) | The one name for each concept, in English, Arabic and code |

### When two documents disagree

1. Principles P1–P10 override everything.
2. An accepted ADR overrides an area document on the decision it records.
3. A requirement (FR, US) overrides the plan and task that implement it.
4. A text specification overrides a diagram of it.
5. For **what exists today**, the source code and the [implementation snapshot](../15-roadmap-and-tasks.md#current-implementation-snapshot) override every document.

If the order does not settle it, stop and raise it ([AGENTS.md §3](../../AGENTS.md#3-how-to-work)). Never pick one silently, and never resolve a conflict by editing an accepted ADR: propose one that supersedes it.

## 2. Status

Every document says, near its top, whether it describes something built, an approved target or a proposal. Nothing planned is written as if it exists.

| Applies to | Statuses | Who moves it |
|---|---|---|
| Requirement (FR, US) | Proposed → Approved → Implemented → Verified; or Deferred, Cancelled, Superseded | The maintainer approves; evidence moves the rest |
| ADR | Proposed → Accepted → Superseded by ADR-n. *Accepted target* means the decision is made and the code is not yet built | The maintainer accepts; a new ADR supersedes |
| Specification or plan | Proposed → Approved → Implemented in part → Implemented; or Superseded | The maintainer approves; the snapshot records what is built |
| Task | The twelve statuses in [docs/15](../15-roadmap-and-tasks.md#task-status) | Evidence, in the pull request that earns it |
| Diagram element | built · partial · planned · proposed ([§4](#4-diagrams)) | The pull request that changes the code or the decision |

- **Verified** and **Done** need evidence that was actually produced: a test name, a CI run, a screenshot. Approval of a document is never evidence that its feature works.
- A document that is replaced stays in the repository, marked **Superseded** at its top with a link to its replacement. History is kept; it is not allowed to look current.
- **Needs rework** reopens anything, including a Done task or an approved plan, when evidence shows it is wrong.

## 3. Tasks

A task is ready for an agent to pick up when its definition gives all of this, directly or by link:

| Field | Where it is recorded |
|---|---|
| Key and title | [docs/15](../15-roadmap-and-tasks.md) row (`DIW-n`); platform tasks also carry a plan id (`P01`–`P44`) |
| Outcome and the requirement it serves | The row and its FR, US or ADR links |
| Specification | The area document or [`platform/`](../platform/) page the row or plan names |
| Dependencies | **Depends on** in the plan, drawn in the [dependency graph](../15-roadmap-and-tasks.md#plan-dependency-graph) |
| Affected packages and the scope diagram | **Files and ownership** in the plan; the [traceability map](../architecture/traceability.md) |
| Interfaces that are added or must stay stable | **Interfaces** in the plan |
| Security, failure and recovery cases | **Acceptance cases** and **Failure and recovery boundary** in the plan; [security](../architecture/security.md) |
| Tests and evidence | **Acceptance cases** in the plan or the acceptance criteria in the row |
| Out of scope | The plan's review unit and constraints; anything unlisted is out of scope |
| Status | The status column, with its evidence |

A task that says only "implement the backend" or "add tests" is not a task: split it until each piece is one reviewable pull request with testable criteria. A task sized **L** is split before work starts. Do not over-specify either: the plan fixes interfaces and outcomes, and leaves the implementation to the engineer.

A task is **Ready** only when every task it depends on is Done and no open decision blocks it. Tasks that share no file ownership and no unsettled contract may run in parallel; the dependency graph shows which. When two tasks need the same contract, the one that defines it goes first.

## 4. Diagrams

Diagrams are engineering documentation, kept as carefully as the text.

- **Visual explanations.** Start with the question the reader needs answered. Place an illustrated example beside the contract, then explain what changes, what stays fixed and how failure is handled. Use accessible SVG for organizational charts, timelines, scope boundaries and comparisons. For settings or numerical tradeoffs provide a local example and a static GitHub preview. Keep editable sources in the repository, link the [visual guide](../diwan/visuals/README.md) and label synthetic examples separately from beta screenshots. Illustrations use labels and captions to identify their status. Technical diagrams retain the status notation below.
- **Verification.** Check text bounds, contrast, labels independent of color, light and dark themes, keyboard use, narrow widths and Arabic reading order. Verify calculation examples and reset behavior. Keep examples free of live credentials, outbound calls, persistent changes and privileged controls.
- **Format.** [Mermaid](https://mermaid.js.org) in Markdown: it is text, it diffs, and it renders on GitHub. No image is the only source of a diagram. Another format needs a reason and tooling in the repository.
- **Notation.** The [C4 model](https://c4model.com) for structure (context, containers, components), sequence diagrams for interactions, state diagrams for lifecycles, entity–relationship diagrams for stored data, flowcharts for processes, trust boundaries and dependency graphs. C4 levels are drawn as Mermaid flowcharts, because GitHub renders them reliably and Mermaid's own C4 diagrams are still experimental.
- **Where.** A diagram of one feature lives in that feature's document. A diagram that spans features lives in [`docs/architecture/`](../architecture/README.md), whose index lists every diagram wherever it lives. A diagram is drawn once and linked, never copied.
- **Status.** Each element is **built**, **partial** or **planned**; planned elements use dashed lines. A diagram that depends on an open decision is marked **proposed** and names the decision.
- **Header.** Each diagram page states its level, its sources (documents and code paths), and the tasks and requirements it relates to.
- **Truth.** A diagram shows only containers, components, states and stores that the code or an approved specification defines. It never adds one to look complete, and a box named "backend" or "AI" answers no question. When the diagram and its specification disagree, the specification wins and the diagram is fixed ([§1](#when-two-documents-disagree)).
- **Size.** One question per diagram. Split a diagram that needs more than about twenty nodes.

### Keeping them true

- A pull request that changes a container, a component boundary, a table, a state or a flow updates the diagram in the same pull request. A task is not done while a diagram or specification contradicts the code ([engineering standards §9](engineering-standards.md#9-task-lifecycle)).
- `pnpm check:governance` checks that every Mermaid block starts with a known diagram type and is closed, that the architecture index lists every diagram page, that every platform specification links its diagram, that every platform task has a row in the [traceability map](../architecture/traceability.md), and that the [data diagram](../architecture/data.md) names the latest database migration. `pnpm check:mermaid` (DIW-754) then parses every block with a pinned `mermaid`. Neither check can tell whether a diagram matches the code: look at a new or changed diagram (GitHub's preview) before you push.

## 5. Writing

Plain, natural British English, with the terms in the [glossary](../glossary.md). Say what is true and how it is known; leave out filler and anything a link already says. User-facing strings follow [19](../19-voice-and-copy.md). Markdown is not reformatted by Prettier ([.prettierignore](../../.prettierignore)).
