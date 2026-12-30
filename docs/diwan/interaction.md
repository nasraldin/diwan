# Interaction Engine

[ADR-0054](../adr/0054-interaction.md) · FR-484–503 · Community design target · [Bilingual offline lab](visuals/README.md#try-the-interaction-examples)

A Posta supervisor asks QA to sign in with a test account, send a uniquely tagged message to a controlled mailbox, inspect Arabic and English rendering in both themes, then assign defects for repair and independent retest. The UI path stays mandatory for UI assertions. Use an independent recipient check for delivery. No personal cursor or mailbox is needed.

![Interaction boundaries](visuals/int-engine.svg)

## Four responsibilities

Browser Automation owns web contexts. Computer Use binds authorized application windows and input. Visual Intelligence produces scoped observations. Interaction Verification evaluates outcome evidence independently of the actor. Run locally or under central supervision. Reuse tool manifests, the policy engine, environment provisioning, effect ledger, model router, QA and storage. The logical agent, session, worker and viewer have distinct lifetimes.

## Routing order

| Priority | Method | Selection rule |
|---|---|---|
| 1 | Native API or SDK | Use an approved structured integration for the intended action |
| 2 | CLI, MCP or tool | Choose a typed operation with constrained inputs |
| 3 | DOM or accessibility | Resolve role, accessible name, state and container |
| 4 | Local visual recognition | Match an icon or template in a permitted region |
| 5 | OCR or computer vision | Extract text and spatial context from the smallest useful crop |
| 6 | Vision language model | Explain ambiguity with approved redacted input and a cost cap |

First filter on required surface, authority, data class, trust, accuracy and proof requirements. Rank remaining methods by latency, resource use, cost and verifiability. A missing method allows a new policy check. A permission denial ends that action across all methods. Do not switch tools, identities, models or devices to evade it. A timed-out write enters reconciliation before any fallback. Record method, reason and limits without private content.

```mermaid
flowchart TD
  A[Authorized goal] --> B{Required surface}
  B -->|Web| C[Browser worker]
  B -->|Desktop| D[Native worker]
  B -->|Structured| E[Existing tool]
  C --> F[Scoped observation]
  D --> F
  F -->|Ambiguous| V[Optional vision worker]
  V --> G[Check policy and target]
  F --> G
  E --> G
  G -->|Denied| H[Hold affected step]
  G -->|Allowed| I[Journal, execute and verify]
  I --> J{Verified reset}
  J -->|Eligible| K[Bounded warm pool]
  J -->|Otherwise| L[Terminate or quarantine]
```

## Technical choices

Use event-driven Rust and Tokio in Core. Negotiate capabilities over existing versioned Protobuf and Connect RPC contracts. Start Playwright in a separate worker on demand. Qualify optional Chromium CDP, WebDriver and WebDriver BiDi adapters separately. Keep debugging channels private to the authorized worker. No permanent Node.js, browser, OCR, video pipeline or vision model for an unused feature.

Use Rust image processing with OpenCV when justified, Tesseract and PaddleOCR adapters, ONNX Runtime or another qualified local inference provider. Route vision models through the existing AI architecture. Use WebRTC only for authorized live viewers. Store evidence through the Storage Engine. Project approved interaction relationships in Neo4j on demand or the lightweight Relational Graph. The operational ledger remains authoritative. Qualify licensing, platform support, accessibility fidelity, revocation and resource budgets before enabling a provider.

## Reading map

[Browser and desktop isolation](interaction-surfaces.md) · [Authority and privacy](interaction-authority.md) · [Visual intelligence and QA](interaction-vision.md) · [Verification, journal and mobility](interaction-continuity.md) · [Learning and operations](interaction-operations.md) · [Registry](interaction-registry.md) · [Benchmarks and failures](interaction-benchmarks.md)
