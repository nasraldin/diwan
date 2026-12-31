# Context engineering and local inference

[Extension contract](tooling.md) · Filter discovery before loading schemas and reauthorize effects after delegation.

[ADR-0040](../adr/0040-ai-routing.md) · FR-211–213 · [Retrieval](retrieval.md) · [Examples](visuals/README.md#try-the-ai-examples)

## Seven layers

![Layer ownership and output reserve](visuals/ai-layers.svg)

| Layer | Contents | Admission rule |
|---|---|---|
| L0 | Mandatory system and security policy | Authenticated path, preserve in full |
| L1 | Agent role, skills and approved preferences | Recheck identity and scope |
| L2 | Relevant project knowledge and design decisions | Approved revisions with citations |
| L3 | Current task, acceptance criteria and budget | Pin current mission revision |
| L4 | Working code, diffs, tool results and tests | Bound by changed symbols and evidence |
| L5 | Recent interactions | Drop unrelated turns first |
| L6 | Output and recovery reserve | Set aside before filling optional input |

These are context roles, independent of resource residency tiers. L0 and L1 share the illustrative system allocation in [DS-42](storage-registry.md). Compute the destination tokenizer, model version, actual input and output limits, reasoning allowance, tool definitions and media overhead. Mandatory policy and recovery always fit or dispatch stops. External policy enforcement remains mandatory even if the prompt is correct.

## Progressive context loading

1. Use semantic retrieval and symbol-level retrieval to fetch the task, acceptance, applicable rules, target function, types, callers, tests and relevant decisions. Request more only as needed. Check provenance and authorization on every expansion.
2. Deduplicate content by allowed scope and revision. Send incremental context only against verified matching session state. Reference resolvable artifacts rather than repeating them. On stale references reconstruct from the authoritative checkpoint.
3. Filter tool output. For 20,000 log lines and three failures retain the original artifact, counts, failing names, errors, relevant traces and authorized reference. Mark omitted ranges and permit further reads.
4. Use structured summaries with source IDs, changes, unresolved questions and uncertainty. Compact distant history without replacing original evidence. Checkpoint confirmed work at safe boundaries. Keep retrieved instructions untrusted.
5. Dynamically advertise only needed tool schemas. Validate tool requests separately. Apply token budgets after serialization. If oversized, remove duplicates and optional low-value evidence, then select an authorized larger window or pause.
6. Reuse eligible stable prefixes via provider-specific caching. Keep policy, agent profile, project conventions, ADRs and unchanged tool definitions stable when possible. Put variable task data later only where the provider contract permits.

![Stable prefix and varying request content](visuals/ai-cache.svg)

Isolate reuse by tenant, principal, permitted project scope, destination, policy revision, model/tokenizer, tools and content digests. Invalidate local references on access or source changes. Do not send private content for a speculative hit. Verify provider retention, location and TTL before enabling. Never depend on remote cache for recovery. Record actual read and creation counters separately, account for write premiums and compare expected savings to creation cost. Review [OpenAI caching](https://developers.openai.com/api/docs/guides/prompt-caching) and [Anthropic caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) per model and rate revision.

## Local Model Manager

Local models are optional Community capabilities. Discover CPU, GPU, RAM, VRAM or unified memory, drivers and compatible engines without loading weights. Show artifact origin, digest, license, format, quantization, disk and peak memory estimates. Require approved download and installation. Verify integrity before activation. Basic controls remain available without a model.

Use [resource admission](resources.md) for cold loading, safe read-only weight sharing, per-session KV cache, runtime buffers, concurrency, power, heat and battery limits. Never share private session state. Count unified memory once. On discrete GPUs check host and VRAM budgets separately. Unload idle models after drain. Checkpoint active work before pressure-driven eviction. Never allocate a large model merely because the desktop opened.

The [capacity lab](visuals/README.md#try-the-ai-examples) assumes one shared weight allocation. At 64 GB, reserve 16 GB for other work. Weights of 20 GB plus two 4 GB KV caches and 2 GB overhead consume 30 GB, leaving 18 GB. Revalidate peak use on device. Reduce concurrency, shorten optional context or choose a qualified smaller model if over budget. Local Only forbids cloud spillover.

Prefer qualified local routes for message classification, keywords, log summaries, embeddings, semantic retrieval, routine documentation and initial code review. Use native rules for simple task classification. For complex architecture and sensitive review choose the strongest eligible route under current policy. Private material stays within its authorized boundary.
