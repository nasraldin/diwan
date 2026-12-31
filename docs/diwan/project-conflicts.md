# Conflict prevention and code intelligence

[Quality target](quality-regression.md) · Expand test scope on incomplete impact and compare with full runs.

[Scheduling](projects.md#scheduling) · [Workspace leases](project-worktrees.md) · [Integration](project-integration.md) · [Simulation](visuals/README.md#try-the-project-examples)

## Ten levels of overlap

Check expected scope before dispatch, compare actual changes during execution and analyze the exact integration candidate before merge. Make ordinary reservations advisory. Use exclusive fenced leases for sensitive shared resources and mutable refs. Expire stale reservations only after verifying authority and reconciling outstanding effects.

| Level | Signal and response |
|---|---|
| Repository | Same mutable ref requires serialized publication. |
| Directory | Overlapping module ownership prompts coordination. |
| File | Compare changed symbols and planned edits before serializing. |
| Symbol | Two attempts edit the same function. Split ownership or order them. |
| Line or hunk | Compare against the common ancestor and preserve both patches. |
| API contract | Pin the schema and require consumer compatibility tests. |
| Database schema | Reserve migration order and review data recovery. |
| Dependency | Reconcile lockfiles and supported version ranges. |
| Configuration | Check precedence, rollout order and environment-specific values. |
| Semantic | Verify behavior across combined changes even when textual merge succeeds. |

![Overlap triage for POS-142 and POS-143](visuals/pm-impact.svg)

Atlas and Nour both intend to edit `refresh_token()`. Assign one the shared function and the other a consumer fixture. If an API contract changes, publish a reviewed interface and run contract tests before dependent work proceeds. A schema collision requires explicit ordering and recovery evidence even when the tasks execute sequentially.

## Incremental impact analysis

```mermaid
flowchart TB
    Diff["Revision delta"] --> Parser["Tree-sitter"]
    Parser --> Symbols["Symbols and references"]
    Parser --> Imports["Imports and dependencies"]
    LSP["Language server"] --> Symbols
    Build["Build and coverage data"] --> Imports
    Symbols --> Graph["Scoped code relationships"]
    Imports --> Graph
    Graph --> Modules["Modules and repositories"]
    Graph --> Tests["Affected tests"]
    Graph --> Tasks["Related work and PRs"]
    Modules --> Report["Supervisor impact report"]
    Tests --> Report
    Tasks --> Report
```

Combine incremental Tree-sitter parsing, Language Server Protocol references where available, local index, Git history, build-system adapters, coverage mapping and authorized Neo4j relationships. Cache by scope, content hash, revision, language, parser, build configuration and dependency versions. Invalidate changed symbols and affected reverse edges. Report users of a symbol, external consumers, tests, related attempts, public contract changes, documentation and unknown regions. Bound traversal. Missing graph, generated code, dynamic dispatch or stale coverage requires conservative checks. Never waive mandatory tests from a prediction.

## Resolution policy

Choose Avoid by changing scope, Sequence by ordering tasks, Coordinate on a shared contract, Split a module, Isolate candidate solutions, Rebase on a verified base under policy, Repair in a separate task or Escalate ambiguity. Preserve both revisions and a common ancestor before repair. Never choose a whole side simply to clear conflicts.

| Class | Example | Required response |
|---|---|---|
| C0 | No overlap | Continue integration checks. |
| C1 | Formatting | Repair mechanically only when semantics are preserved. Retest. |
| C2 | Independent edits in one file | Combine and retest both changes. |
| C3 | Same function | Isolated repair agent and independent review. |
| C4 | API or dependency change | Impact analysis and integration tests. |
| C5 | Database, security or sensitive business logic | Specialist review and required human gates. |

```mermaid
flowchart TD
    Detect --> Preserve["Preserve both revisions"]
    Preserve --> Classify{"Safe repair allowed?"}
    Classify -->|Yes| Repair["Isolated repair"]
    Classify -->|No| Specialist["Specialist and policy review"]
    Specialist --> Repair
    Repair --> Test["Build and retest"]
    Test --> Evidence{"Complete evidence?"}
    Evidence -->|Yes| Review["Independent approval"]
    Review --> Queue["New integration candidate"]
    Evidence -->|No| Limit{"Budget remaining?"}
    Limit -->|Yes| Classify
    Limit -->|No| Hold["Escalate affected work"]
```

Scope expansion or changed acceptance requires renewed authorization. Account for repairs against the original mission’s retry, time and cost ceilings. Continue unrelated work.
