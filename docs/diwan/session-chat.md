# Conversation history and context

[Project target](project-integration.md) · Preserve revisions and require fresh combined evidence before integration.

[Sessions](sessions.md) · [Memory](memory.md) · [Storage](storage.md) · [Context exercise](visuals/README.md#try-the-session-examples)

## Typed content blocks

A committed message revision has an ordered array of typed blocks. Carry a stable block ID, version, size, locale, accessibility fallback and an inline bounded value or scoped reference. Validate types, sizes and permissions before rendering. Escape untrusted text. Show a safe placeholder for an unsupported version. Keep the original authorized reference for later clients.

| Block family | Types and behavior |
|---|---|
| Text | Plain text, Markdown and code blocks. Parse only changed regions. |
| Structured | Forms, tables, charts and Mermaid diagrams. Provide keyboard and text alternatives. |
| Media | Images, audio, video and files. Load scoped previews before fetching originals. |
| Execution | Git diffs, terminal output and tool calls. Pin revisions and display evidence without executing it. |
| Workflow | Approval requests, task cards, agent activity and cost reports. Resolve current status on open. |
| Extensions | Artifacts and interactive widgets use the [workspace contracts](ui-packages.md). |

A supervisor proposes five agents over 21 days for $300. Show $14.29 per day and $60 per agent as arithmetic averages. Editing any field invalidates a prior confirmation. Validate the submitted revision, operation ID, budget and authority again. A replayed card is inert. Only the trusted host can confirm an effect. New executable behavior follows [extension review](skills.md).

## Immutable branching and time travel

![Shared prefix with independent branches](visuals/ses-branches.svg)

Fork by storing the parent branch, exact revision and upper sequence with a new head. Copy on write. Keep head updates conditional on the expected revision and preserve a competing edit as a separate branch. Bound ancestry walks with validated indexes and snapshots. Preserve authorized shared ancestors while referenced. Enforce deletion, redaction and holds across derived references. Never copy an entire transcript just to fork.

| Operation | Rule |
|---|---|
| Fork | Create a head at the selected revision. |
| Edit & Branch | Write a revision and keep the old path intact. |
| Regenerate | Save a sibling answer with model, inputs and cost. |
| Compare | Align by common ancestor, evidence, quality and spend. |
| Merge Knowledge | Review selected claims, conflicts, sources and audience before release. |
| Extract Task | Create a linked task with explicit owner and scope. |
| Extract Decision | Record the accepted decision and supersession links separately. |
| Restore Context | Rebuild an authorized working set at the chosen point. |
| Archive Branch | Release active resources and preserve retained history. |
| Replay | Present recorded events without issuing commands or reversing deployments. |

Bind divergent code experiments to separate Git worktrees and isolated environments. Check permission and storage budgets before creating them. Review actual file changes and deployment effects separately from history merges.

## Eight context levels

![From retained history to a bounded prompt](visuals/ses-context.svg)

| Level | Input |
|---|---|
| L0 | Mandatory instructions, active policy and tool boundaries |
| L1 | Current task and recent messages |
| L2 | Execution progress, file revisions and open artifacts |
| L3 | Current conversation summary |
| L4 | Earlier phases and milestone summaries |
| L5 | Approved project knowledge |
| L6 | Authorized semantic and historical retrieval |
| L7 | Full retained archive available on demand |

Use incremental background summaries with covered sequence ranges, source IDs, revisions and provenance. Keep accepted decisions independently. Retrieve by branch, relevance, recency and permission. Keep external content marked as data. Recheck permission before disclosure. A pin improves priority within scope. An exclusion removes the source and its derivatives. Invalidate summaries, caches and indexes on withdrawal. Rebuild from permitted originals or mark unavailable. Ordinary chat opens without starting Neo4j.

| Example | Rules | Chat | Code and state | Summaries | Retrieval | Reply |
|---|---:|---:|---:|---:|---:|---:|
| Chat | 10% | 35% | 10% | 20% | 10% | 15% |
| Coding | 10% | 20% | 30% | 15% | 10% | 15% |
| Research | 10% | 15% | 10% | 20% | 30% | 15% |

These are starting shares for the lab. On model change, retokenize against actual provider limits, reserve mandatory instructions, tool schemas and response space, then allocate flexible shares under cost and privacy constraints. Trim optional sources first. If required inputs cannot fit, stop that request and offer a compatible model or narrower task. Persist a context manifest of permitted references and coverage. Never assume a provider’s private state can move between models.
