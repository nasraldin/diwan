# Registry ownership audit

[P52](review-integration.md#p52) · [Catalogue](registries.md) · Baseline at ADR-0061

Expand the four compact families in catalogue order and the 18 individual registry tables. Compare trimmed, case-insensitive labels. The 1,056 unique IDs have 972 distinct labels. Of these, 69 recur and account for 84 additional occurrences. Matching text identifies review candidates only. Different labels can still represent the same authority.

The domain named by each family maintains its unique descriptors under the [registration contract](registries.md#registration-contract). For shared concepts use the disposition below. Writers resolve by scoped object and revision, never by label. The matrix documents intended ownership. Verifying actual single-writer behavior requires the G3 and G4 fixtures.

## Record writers

| Record | Writer |
|---|---|
| Task | Project core |
| Dependency | Project core |
| Plan | Project core |
| Approval | Project core |
| Execution lease | Scheduler |
| Assignment | Scheduler |
| Checkpoint | Runtime |
| Attempt | Runtime |

These are write boundaries within the core. Dependency here means task edges. Environment owns package dependencies. The supervisor submits proposals. Each writer compares the expected revision in the same transaction as its journal and outbox. Only one edit of revision N can commit. Runtime creates and settles attempts and commits verified checkpoints under the current scheduler lease. An expired epoch fences late writes, including settlement. Runners submit evidence. Readers and projections never acquire write authority.

## Shared views

| Shared label | View IDs | Authority and distinction |
|---|---|---|
| acceptance criteria | PM-09, S32 | Project owns criteria revision. Supervisor pins the accepted set. |
| access policy | IAM-22, M19 | Policy owns effective access. Memory narrows retrieval to matching records. |
| artifact | CD-21, DS-15 | Object manager owns bytes and digest. Delivery binds the digest to a release. |
| artifact integrity | DIST-39, SEC50 | Security owns integrity rules. Distribution supplies verification receipts. |
| authorization decision | IAM-23, SEC18 | Policy issues one decision for the scoped action. Identity exposes the receipt. |
| backpressure policy | NET-47, SES-24 | Network bounds transport queues. Session bounds rendering independently. Apply the lower available capacity. |
| build provenance | CD-23, DIST-40 | Build service attests inputs once. Distribution verifies the same provenance at install. |
| checkpoint | A26, S43 | [Checkpoint](#record-writers) |
| component dependency | DIST-15, UI-17 | Distribution resolves package dependencies. UI validates layout component references separately. |
| conflict resolution | DS-28, M27, PM-42 | Storage detects concurrent versions. Project and memory resolve their own semantic conflicts. |
| connection | AI-03, CD-09, NET-07 | Network owns channels. Delivery owns deployment bindings. AI owns provider configuration. Share no credentials by name. |
| context budget | AI-20, SES-38 | AI computes the admissible input. Session may request a smaller window. |
| context compression | AI-22, M17 | AI owns packing. Memory records source summaries with revision and access. |
| credential reference | A40, SEC20 | Vault owns secret versions. Agent retains an opaque reference. |
| data classification | DS-19, SEC37 | Data policy owns classification. Storage persists its assignment. |
| data ownership | DS-05, SEC38 | Domain owner declares ownership. Security checks it. Storage preserves it on migration. |
| data residency | M23, SEC42 | Policy restricts allowed regions. Memory enforces placement on all indexes. |
| dependency | ENV-16, PM-19, S11 | [Dependency](#record-writers) |
| dependency cache | ENV-23, PM-34 | Environment owns cached artifacts. Project records required lockfile digests. |
| deployment strategy | CD-33, DIST-33 | Distribution rolls out Diwan. Delivery rolls out project artifacts. Bind separate targets. |
| encryption policy | DR-19, SEC39 | Security owns minimum protection. Recovery pins the permitted backup key reference. |
| environment binding | CD-04, QA-18 | Delivery owns the target binding. QA records the isolated verification binding separately. |
| environment profile | CD-06, ENV-03 | Environment owns execution profiles. Delivery defines promotion constraints on top. |
| environment template | CD-03, ENV-04, PM-33, SEC29 | Environment owns provisioning templates. Project and delivery pin versions. Security restricts isolation. |
| environment type | CD-02, ENV-01 | Environment defines execution class. Delivery defines stage class. |
| error budget | INF-45, OBS-24 | Reliability computes burn from one SLO. Infrastructure reads it for intervention. |
| event schema | DS-31, WF-20 | Domain producer owns schema. Storage records versions and workflows pin compatible inputs. |
| event stream | DS-32, NET-20 | Storage owns sequence and retention. Network delivers resumable envelopes. |
| evidence | QA-22, S33 | Independent verifier seals evidence. Supervisor records a scoped reference. |
| execution lease | A42, NET-29, S44 | [Execution lease](#record-writers) |
| extension permission | EXT-31, SEC51 | Policy resolves actual rights. Extension declares requested rights only. |
| health check | CD-37, OBS-19 | Observability owns probe result. Delivery evaluates release-specific thresholds. |
| idempotency | DS-34, NET-27 | Command authority owns durable effect key. Transport carries it unchanged. |
| incident | OBS-31, SEC56 | Reliability owns outage state. Security owns restricted investigation. Link by incident reference. |
| intervention | S30, SES-35 | Supervisor serializes decision changes. Session records input control separately. |
| legal hold | DR-24, DS-24 | Retention authority owns hold. Backup must consult it before expiration. |
| mcp server | A22, EXT-13 | Extension catalog owns MCP definition. Agent advertises eligible binding. |
| message type | NET-13, SES-10 | Transport owns wire framing. Session owns conversational semantics. Map through the versioned adapter. |
| migration | DS-04, M33 | Storage owns schema migration. Memory owns projection rebuild. Never infer one from the other. |
| milestone | PM-05, S09 | Project owns milestone revision. Supervisor schedules against it. |
| model pricing | A17, AI-25 | AI catalog versions rates. Ledger pins the charge rate. Agent shows a projection. |
| network profile | NET-12, SEC31 | Security bounds allowed routes. Transport negotiates a permitted connection. |
| optimization recommendation | AI-48, INF-47 | Infrastructure proposes capacity changes. AI proposes model choices. Neither can authorize spend. |
| performance regression | OBS-10, RM-46 | Resource tests own baseline deltas. Observability links live symptoms to the tested revision. |
| permission | IAM-21, SEC14 | Policy defines rights. Identity maps membership to policy bindings. |
| provisioning job | ENV-20, IAM-45 | Identity provisions accounts. Environment provisions execution capacity. Use distinct grants. |
| quality gate | PM-43, QA-43, S31 | QA owns gate verdict. Project and supervisor consume the same evidence. |
| quarantine | OBS-41, QA-41, SEC54 | QA quarantines unreliable checks. Reliability isolates failing services. Security blocks untrusted packages. Each release requires its own owner. |
| rate limit | AI-32, NET-40 | Transport enforces connection limits. AI enforces account quotas. Both must admit. |
| recovery plan | CD-40, WF-35 | Delivery owns deployment reversal. Workflow coordinates compensation for completed steps. |
| recovery playbook | OBS-37, S28 | Reliability versions procedures. Supervisor invokes an authorized revision. |
| recovery strategy | A29, INT-36 | Interaction handles surface loss. Runtime handles attempt recovery. Reconcile effects before either retries. |
| redaction policy | INT-28, SEC40 | Security owns redaction rules. Interaction applies them before capture leaves the device. |
| regression | QA-32, S36 | QA records regression evidence. Supervisor replans against it. |
| release | CD-25, DIST-19, PM-06 | Project owns intent. Delivery owns promoted artifact. Distribution owns Diwan package channel. |
| release channel | CD-28, DIST-20 | Keep product update and project deployment cohorts independent. |
| replication policy | DR-16, DS-30 | Storage owns operational replicas. Recovery owns independent backup copies. |
| retention policy | DR-23, DS-20, M22, SEC41 | Retention authority resolves holds and policy. Storage, backup and memory apply the same effective decision. |
| retry policy | AI-34, NET-25, QA-39, S27, WF-31 | Supervisor owns total retry budget. Workflow, AI, QA and transport spend bounded sublimits. Reconcile ambiguous effects first. |
| reviewer | QA-26, S34 | QA verifies independence. Supervisor assigns eligible reviewers. |
| role | IAM-19, SEC13 | Identity owns role assignments. Policy resolves their permissions. |
| service level indicator | INF-43, OBS-22 | Observability defines measurement. Infrastructure provides samples. |
| service level objective | INF-44, OBS-23 | Reliability owns objective version. Infrastructure evaluates operating risk against it. |
| skill | A20, EXT-19 | Extension catalog owns skill revision. Agent advertises eligible activation. |
| snapshot | A27, DS-35 | Storage owns consistent data cut. Runtime pins a state snapshot and related artifacts. |
| storage adapter | DR-14, M12 | Storage implements adapter operations. Recovery validates independent restore support. |
| storage tier | DR-15, DS-21 | Storage places active data. Recovery chooses permitted backup class. |
| task | PM-08, S13 | [Task](#record-writers) |
| verification result | DR-26, INT-41, QA-24 | QA certifies acceptance. Interaction supplies observed evidence. Recovery certifies restore. Never substitute verdicts. |
