# AI engine and provider contracts

[Session target](session-chat.md) · Resolve scoped evidence and retokenize permitted context on model change.

[Identity target](../diwan/identity-sharing.md) · Keep owner, scoped binding and execution identity distinct. Sharing never transfers ownership.

[ADR-0040](../adr/0040-ai-routing.md) · FR-204–207 · [Visual guide](visuals/README.md#try-the-ai-examples)

![Rust engine and authorized execution paths](visuals/ai-engine.svg)

## Identity and placement

| Entity | Example | Lifecycle and authority |
|---|---|---|
| Agent | Youssef, backend engineer AG-00482 | Diwan owns role, approved skills, experience and scoped memory |
| Provider | OpenAI | Supplies inference under current service terms |
| Model | Specific version or resolved revision | Capabilities, price, region, limits and retirement |
| Runtime | Codex CLI | Manages process, tools, events and native session |
| Connection | Nasr’s authorized endpoint | Binds billing principal, permitted purpose and entitlement |
| Credential | Broker reference | Owner-scoped secret, expiry, rotation and revocation |
| Execution node | Nasr’s MacBook | Device consent, isolation, resources and locality |
| Routing policy | Balanced | Versioned selection rules and immutable hard constraints |

Record each binding per attempt. A model change retains agent, task, logical run, decisions, budget, files, progress and prior attempts. Reassignment records a successor under its own identity and run. Provider-private hidden state is never assumed portable. Recheck access after every transition. See [runtime](runtime.md) and [transfer](transfer.md).

## Access and entitlement

Verify provider terms, account plan, version, region, user, purpose, automation, hosting, data handling and billing principal at enrollment and before dispatch. Store evidence, last verification and expiry. Unknown required entitlement fails closed. Sharing an agent grants only scoped work. Ahmed may offer frontend capability to Posta while keeping personal sign-in on his device. Never export OAuth material, pool personal subscriptions, rotate accounts to evade limits or turn a personal session into a shared API.

| Method | Authorized use |
|---|---|
| Official CLI session | Owner authenticates inside the official tool. Require explicit permission for that deployment and automation. |
| Personal API key | Bill the owner for authorized personal requests |
| Organization API key | Restrict to allowed projects, members and budgets |
| Service account | Prefer scoped non-human identities for approved central automation |
| Enterprise integration | Enforce administrator, workspace and user restrictions |
| Local model | Verify artifact license and local processing boundary |
| Self-hosted inference | Check operator, geography, retention and endpoint access |
| Approved gateway | Verify downstream provider and destination. A proxy cannot relax data policy. |

[Codex authentication](https://developers.openai.com/codex/auth) distinguishes ChatGPT sign-in, API billing and eligible enterprise automation. Prefer API credentials for programmatic CI. For [Claude Code](https://code.claude.com/docs/en/legal-and-compliance) preserve the published binary, built-in authentication options, direct user authentication and billing. Verify applicable commercial terms before hosting. Never offer subscription login or quota as an inference backend for Diwan. Use permitted API or cloud credentials for [Agent SDK](https://platform.claude.com/docs/en/agent-sdk/overview) integrations unless separately approved. These links are review inputs. Recheck before enabling any route.

## Adapter targets

| Family | Candidate paths requiring qualification |
|---|---|
| OpenAI, Anthropic, Google | Direct API and separately qualified Codex, Claude Code and Gemini CLI |
| Azure OpenAI, Amazon Bedrock, Google Vertex AI | Cloud-specific identity, deployment ID, region and model mapping |
| Mistral, DeepSeek | Direct API where approved |
| OpenRouter | Approved gateway with downstream routing restrictions |
| Ollama, llama.cpp | Local API with verified placement |
| MLX | Apple Silicon runtime adapter |
| vLLM | Approved self-hosted GPU server |
| Custom | Explicit endpoint contract, version and isolation tests |

The [beta adapters](https://github.com/nasraldin/diwan/tree/a52fee2f/node/internal/adapters) include Claude Code and Codex. Qualification of every listed path is separate. An inference adapter produces responses. A coding-agent runtime also manages tools, approval boundaries, interruption, session lifecycle and checkpoints.

## Typed provider contract

Expose cancellable Rust operations with deadlines, operation IDs, scoped connection handles, versioned request and response types, trace references and redacted errors. No raw secrets in requests or diagnostics.

| Operation | Return or invariant |
|---|---|
| `discover_models` | Paged descriptors and versions. Mark manual entries as owner-supplied. |
| `probe_capabilities` | Per-feature evidence, restrictions, freshness and supported combinations |
| `estimate_tokens` | Destination tokenizer revision, input breakdown, bounds and confidence |
| `estimate_cost` | Currency, rate version, expected and maximum exposure, missing rates |
| `execute` | Validated response, tool proposals, completion reason and usage receipt |
| `stream` | Ordered typed deltas, sequence, terminal state and recovery watermark |
| `cancel` | Accepted, already complete, unsupported or uncertain disposition |
| `inspect_usage` | Delta or cumulative counters, billing ID and provenance |
| `inspect_limits` | Scope, window, reset, units and certainty |
| `health_check` | Endpoint status, latency, timestamps and next probe |

Distinguish Unsupported, Unknown, stale evidence, transient faults, authentication, exhaustion, policy denial, invalid schema and uncertain dispatch. Release processes, buffers, subscriptions and reservations on every terminal path subject to outstanding liability. External calls still require [tool authorization](data-trust.md). A runtime without required controls is ineligible.

## Capability evidence

Record context and output limits, tokenizer, tools and parallel calls, structured output, vision, audio, embeddings, reasoning controls, prompt caching, streaming, batch processing, cancellation and native resume. Track price, throughput, time to first token, success, errors, quota, region, retention, authentication, last check, resolved version and announced end of support. Evaluate coding, architecture, review, tool accuracy, Arabic, latency and cost by task class.

Every field carries source, timestamp, scope and confidence. Declared comes from documentation, Probed from an authorized fixture, Observed from execution, Estimated from a labeled model, Unknown from missing evidence and Stale from expired evidence. Never convert missing data into a pass. Track aliases separately from immutable revisions. Requalify drift, quarantine incompatible changes and compare upgrades before deliberate rollout. If an old revision disappears, pause Fixed and disclose affected routes.
