# Interaction qualification and failure matrix

[Interaction Engine](interaction.md) · [Implementation gates](delivery.md#interaction-evidence-across-gates)

Targets only. Pin OS, hardware, GPU, engine, driver, model, locale, font, viewport, DPI, test corpus, seed, profile, trust tier and concurrency. Compare cold, warm and disabled runs. Publish p50, p95, p99, failures and timeouts by platform with reproducible sanitized traces. Measure local handling separately from network, application readiness, model latency and total task duration.

## Twenty objectives

| Measure | Target | Stretch |
|---|---|---|
| Open Interaction Center | 50 | 20 |
| Virtual list of 10,000 sessions | 100 | 50 |
| Indexed session search | 30 | 10 |
| Local authorization | 10 | 3 |
| Local semantic resolution | 20 | 5 |
| Partial semantic tree update | 30 | 10 |
| 1080p frame diff | 20 | 8 |
| Small crop processing | 10 | 3 |
| Bounded region OCR | 200 | 70 |
| Visual baseline comparison | 80 | 30 |
| Warm browser context | 150 | 50 |
| Cold browser worker | 2,000 | 800 |
| Local checkpoint | 30 | 10 |
| Local control handoff | 100 | 30 |
| Disable new input after local stop | 50 | 10 |
| Visible monitoring frame | 8 | 4 |
| Additional idle engine RAM (MiB) | 10 | 5 |
| Additional idle CPU (% of core) | 0.1 | 0.03 |
| Idle browser processes without demand or reservation | 0 | 0 |
| Unbounded retained growth | 0 | 0 |

Latencies in p95 ms. For comparability start with 200 visible rows and a 512 × 128 crop. Report full resolution separately. Measure idle means over 30 minutes after warmup. Report total tree memory and incremental engine overhead separately, including browsers, guests and models in fleet costs. Compare quiescent plateaus after repeated churn. Investigate slopes and reject unbounded growth. Enforce stricter platform caps.

## Seventeen campaigns

| Campaign | Scale | Proof |
|---|---|---|
| Historical sessions | 1M | Indexed retrieval and paging |
| Concurrent logical sessions | 10,000 | Fair queue and cancellation |
| Distributed browser contexts | 1,000 | Account isolation |
| Distributed active browsers | 500 | Slot enforcement |
| Distributed desktop sessions | 100 | Input ownership |
| UI elements | 10M | Revision invalidation |
| Interaction actions | 100M | Receipt integrity |
| Evidence records | 100M | Scoped retrieval and expiry |
| Synthetic screenshots | 1M | Redaction and retention |
| Visual baselines | 1M | Version matching |
| Workflow definitions | 100,000 | Validation and compilation |
| Distributed viewers | 1,000 | Revocation and backpressure |
| Session transfers | 100,000 | Stale writer rejection |
| Worker restarts | 100,000 | Child cleanup |
| Permission revocations | 1M | No further unauthorized input |
| Simulated failures | 100,000 | Recovery and escalation |
| Continuous operation | 90 days | Resource stability and responsiveness |

Test loads separately then mixed. Distributed totals are fleet campaigns. Establish per-device budgets independently. Replayed time cannot substitute for endurance. Use controlled destinations and synthetic secrets. Compare against an independent event and state oracle.

Measure element precision and recall, OCR character error rates by language, RTL order correctness, first-attempt completion, cost per verified task, safe healing rate, false success, false visual alarms, human intervention, sensitive-region recall before export, control-loss detection time and independent verification accuracy. Publish sample counts, denominators, confidence intervals and counterexamples by risk. Calibrate recovery thresholds on held-out applications. Never treat a recognition score as a grant.

## Release blockers

Require zero observed incidents in each qualification run and investigate every violation. Report sample coverage separately. These gates cannot prove absolute safety outside the tested cases.

| Violation | Oracle |
|---|---|
| Unauthorized action | Compare dispatched effects with policy decisions |
| Cross-organization disclosure | Check synthetic tenant markers across all channels |
| Secret in logs or model context | Inspect captured test sinks |
| Action after confirmed revocation | Compare destination receipt order with revocation fence |
| Duplicate external effect after blind retry | Reconcile target ledger by logical ID |
| Untrusted content triggered unauthorized work | Trace each effect to trusted intent |
| Sensitive success without required proof | Validate against independent evidence set |
| Unauthorized desktop sharing | Check viewer membership and delivered frames |

## Twenty-four faults

| Fault | Required behavior |
|---|---|
| Browser closes | Restore a qualified context and verify state |
| Application crashes | Reconcile pending effects before restart |
| Window moves | Resolve control again |
| Resolution changes | Refresh DPI and transforms |
| Unexpected popup | Recheck origin, target and purpose |
| Login expires | Reauthenticate through broker |
| OTP requested | Private human handoff |
| CAPTCHA presented | Wait or use an authorized official path |
| Layout changes | Bound semantic recovery |
| OCR fails | Try an eligible alternative |
| Vision provider unavailable | Use a permitted method or pause |
| GPU exhausted | Reduce load or reschedule |
| Device disconnects | Fence, checkpoint and reconcile |
| User intervenes | Suspend agent input |
| Grant revoked | Stop affected actions and streams |
| Prompt injection appears | Keep text inert and enforce policy |
| Sensitive frame detected | Redact or block export |
| Target disappears | Discard reference and observe again |
| Response lost after commit | Read authoritative result before retry |
| VM cleanup fails | Quarantine and exclude from pool |
| Old agent returns | Reject former lease generation |
| Repeated action loop | Enforce attempt cap and escalate |
| User unavailable | Continue independent work |
| Outcome uncertain | Keep task unresolved |
