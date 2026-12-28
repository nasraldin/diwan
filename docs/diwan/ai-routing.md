# Deterministic model routing

[Extension contract](tooling.md) · Filter discovery before loading schemas and reauthorize effects after delegation.

[ADR-0040](../adr/0040-ai-routing.md) · FR-208–210 · [Simulator](visuals/README.md#try-the-ai-examples)

## Independent defaults

Personal Balanced installation, Majlis workspace, Adaptive resources, Adaptive Sync on teams, Balanced automation, **Balanced model routing** and on-demand Neo4j in Personal Balanced remain independent. A routing mode grants neither spending nor execution authority.

| Mode | Selection |
|---|---|
| Fixed | Pin the authorized model and binding. Wait on unavailability until recovery or an explicit policy change. |
| Automatic | Select an approved policy by task class and record which one |
| Fastest | Minimize time to accepted result |
| Quality | Maximize verified quality within budget |
| Economy | Minimize expected complete cost at required quality |
| Balanced | Default weighted comparison below |
| Local First | Prefer eligible local execution. External alternatives require prior permission. |
| Privacy First | Minimize exposure among approved paths |
| Custom | Validate versioned weights, eligible routes, thresholds and tie rules |

**Local Only** applies independently to all nine modes. Keep inference, retrieval, embeddings, tool data and diagnostics within the declared local boundary. A remote endpoint or proxy is not local by name. Reject conflicting selections and explain missing local capacity. A user can narrow inherited constraints. Never override owner withdrawal or project restrictions.

## Selection procedure

```mermaid
flowchart TD
 A[Classify phase and sensitivity] --> B{Deterministic operation?}
 B -->|Yes| C[Run authorized native tool]
 B -->|No| D[Filter routes]
 D --> E{Any eligible?}
 E -->|No| F[Wait or escalate this task]
 E -->|Yes| G[Estimate lifecycle cost and rank]
 G --> H{Admission still valid?}
 H -->|No| I[Bounded refresh or wait]
 I --> D
 H -->|Yes| J[Execute and verify]
 C --> K[Record evidence]
 J --> K
```

1. Resolve the mission revision, required output, tools, language, modality, risk, data classification and dependencies. Classify routine work in Rust. Never ask a model to monitor a heartbeat.
2. Filter by grants, license, permitted purpose, region, retention, effective destination, privacy, version, tool and context fit, quality floor, reviewer independence, isolation, hardware, health, available quota and maximum financial exposure. Reject unknown mandatory evidence. Apply before sending any external inference, including summaries and retries.
3. Estimate accepted-result cost including context reconstruction, latency, likely retry, QA and rework. Rank eligible combinations only. These weights are separate from [worker ranking](runtime.md).
4. Reserve budget, shared quota and device capacity under current policy. Use idempotent holds, recheck local consent and revisions immediately before dispatch, and release unused holds on refusal. Bound reranking attempts. An empty set pauses only dependent work.
5. Log decision ID, input class, candidate and rejection codes, evidence dates, policy and price revisions, selected route, forecast, maximum, uncertainty and outcome. Explain without revealing private alternatives. Recheck acceptance independently of score.

| Balanced component | Weight | Higher means |
|---|---:|---|
| Expected execution quality | 30 | Stronger verified fit for this phase |
| Comparable historical success | 20 | Better matched outcomes at sufficient confidence |
| Cost efficiency | 15 | Lower expected cost per acceptance |
| Speed | 15 | Lower end-to-end delay including queue |
| Reliability | 10 | Fewer attributable faults |
| Context transfer efficiency | 5 | Less verified reconstruction work |
| Available quota | 5 | More authorized headroom |

Normalize to 0–100 against versioned task-class anchors, invert cost and delay, then sum score × weight / 100. Validate nonnegative weights summing to 100. Use conservative declared priors for optional unknowns, label confidence and avoid double-counting quality evidence. Break ties by lower exposure, lower transfer cost then stable route ID. Keep the current eligible route on marginal gains within a configured switching threshold. The lab uses illustrative alternate weights and synthetic scores.

## Phase routing

![Nine phases of a Posta feature](visuals/ai-phases.svg)

Use native authorized Git status, diff statistics, memory readings, task state, heartbeat, test execution, ESLint, schema validation, file comparison, price arithmetic, limit monitoring, timeout detection and known build parsers. Require a recorded justification for AI on deterministic work. Reserve reasoning for interpretation, planning, generation, ambiguous failures and repair.

Youssef can plan with a cloud model, implement through an approved CLI, generate candidate tests locally and draft documentation on an economical route. Native tools execute tests. Independent review needs a separate eligible principal and a distinct model when policy requires it. Changing models alone never supplies reviewer independence. The supervisor may propose a stricter plan but cannot loosen gates.
