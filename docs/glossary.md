# Glossary · المصطلحات

[Workflow automation](diwan/workflow-scheduling.md) · An occurrence is a logical scheduled start independent of retries.

[Interaction Engine](diwan/interaction-continuity.md) · An interaction receipt binds an observed outcome to a logical operation.

[Infrastructure Engine](diwan/infrastructure-intelligence.md) · An error budget tracks permitted unreliability within a defined window.

[Delivery Engine](diwan/devops.md) · A rollout controls exposure to a deployed release.

[Quality Engine](diwan/quality-regression.md) · Test execution levels are independent of isolation and verification levels.

[Execution environments](diwan/environment-operations.md) · An environment profile controls reuse and placement preferences independently of security.

[Project architecture](diwan/project-integration.md) · A change set coordinates repository-specific changes. An integration candidate pins a base and ordered heads for combined tests.

[Session architecture](diwan/sessions.md) · A session preserves interaction identity. An attachment connects a device. A run can have several fenced attempts.

[Workspace architecture](diwan/ui-operations.md) · A style defines presentation. A scene restores a set of window arrangements. Neither grants authority.

[Identity architecture](diwan/identity-sharing.md) · An agent binding is a revocable, scoped relationship that advertises authorized capabilities without transferring the underlying agent. A membership belongs to one organization on a verified server.

[Recovery architecture](diwan/recovery-profiles.md) · RPO limits the potential loss window for a declared failure. RTO measures disruption through verified essential service.

[Distribution architecture](diwan/distribution-updates.md) · Update authority means the sole controller permitted to replace an installed component. A slot holds one executable revision independently of project data.

[Reliability architecture](diwan/observability.md) · Liveness means responsive. Readiness means eligible to accept work. Progress requires evidence specific to the current phase.

[Communication architecture](diwan/network-recovery.md) · A receipt records an outcome. A lease grants time-limited execution authority. A cursor records durable progress within a feed.

[Extension architecture](diwan/extensions.md) · Use the fourteen contribution definitions consistently.

[Balanced routing](diwan/ai-routing.md) · Default model selection policy. Local Only restricts every route independently. [Accepted cost](diwan/ai-economics.md) includes failed work in the numerator.

[Adaptive Sync](diwan/synchronization.md) · Team synchronization default controlling permitted cached content. [Storage tier](diwan/data-lifecycle.md) · Placement of retained data independent of runtime residency.

[Performance profile](diwan/resources.md#six-live-profiles) · Live resource policy, initially Adaptive. An installation preset chooses components. A security profile governs permitted execution. An automation mode governs delegation.

One concept, one name, in both languages. How to write the sentences around these terms: [19 · Voice & UI copy](19-voice-and-copy.md). UI strings, docs, code identifiers and notifications must use these terms. If a new concept appears, add it here first, then add its key to `packages/i18n` (`glossary.<code identifier>`); a test checks that every term here has a key with the same English and Arabic.

## Structure

| Concept | English (UI) | Arabic (UI) | Code identifier | Meaning |
|---|---|---|---|---|
| Workspace | Workspace | مساحة العمل | `workspace` | Top-level grouping (Work, Home) with its own defaults |
| Project | Project | المشروع | `project` | One product/codebase; links its repository, agents, gates, budget |
| Repository | Repository | المستودع | `repo` | A Git repository linked to a project |
| Board | Board | اللوحة | `board` | Agentic Scrumban board of a project |
| Work item | Work item | عنصر عمل | `workItem` | Epic, Story, Task or Bug |
| Epic | Epic | ملحمة | `epic` | Large outcome made of stories |
| Story | Story | قصة | `story` | User-facing slice of an epic |
| Task | Task | مهمة | `task` | Smallest unit an agent executes |
| Bug | Bug | خلل | `bug` | Defect, treated as a task |
| Acceptance criteria | Acceptance criteria | معايير القبول | `acceptanceCriteria` | Checklist that defines done for an item |
| Dependency | Depends on / Blocks | يعتمد على / يحجب | `dependency` | Ordering between items |
| Owner | Owner | المالك | `owner` | The initial installation account; currently the only account supported by the server. Planned team membership does not make every user an Owner |
| Device | Device | جهاز متصل | `device` | A phone, Mac or browser the owner signs in on; can be revoked. Plural: الأجهزة المتصلة. Not a Machine |
| Session | Session | جلسة | `session` | One signed-in period on one device |
| Passkey | Passkey | مفتاح المرور | `passkey` | Touch ID / Face ID credential |
| Recovery code | Recovery code | رمز الاسترداد | `recoveryCode` | One of 10 single-use codes |
| Two-step code | Two-step code | رمز التحقق بخطوتين | `twoStepCode` | 6-digit code from an authenticator app |
| Idle lock | Idle lock | القفل عند الخمول | `idleLock` | Session locks after minutes without use; unlock with the passkey |
| Setup code | Setup code | رمز الإعداد | `setupCode` | One-time code a new server prints for first-owner creation |
| Setup checklist | Setup | الإعداد | `setupChecklist` | Resumable workspace setup items C1–C6 |
| Machine | Machine | الجهاز | `runner` | A computer that runs agents (UI says machine; code says runner). Not a Device |
| Home folder | Runner folder | مجلد المشغّل | `homeFolder` | `~/Diwan` on each machine |
| Main clone | Main copy | النسخة الرئيسية | `mainClone` | `~/Diwan/<Workspace>/<project>` — yours; agents never write here |
| Sandbox | Sandbox | بيئة معزولة | `worktree` | Enforced execution boundary under [ADR-0037](adr/0037-security.md). Legacy worktree key retained for compatibility. A Git worktree alone separates changes only |
| Code host | Code host | مستضيف الكود | `codeHost` | GitHub, GitLab or Local only |
| Change request | Change request (PR / MR) | طلب تغيير | `changeRequest` | Pull request (GitHub) or merge request (GitLab) |
| Provisioning | Setting up | تجهيز المشروع | `provisioning` | Steps P1–P11 that create/configure a project |
| Drift | Settings changed | تغيّر في الإعدادات | `drift` | Host settings no longer match what Diwan configured |

## Agents & execution

| Concept | English | Arabic | Code | Meaning |
|---|---|---|---|---|
| Agent | Agent | الوكيل | `agent` | Persistent identity with a versioned profile, skills and scoped memory |
| Role | Role | الدور | `role` | Planner, Builder, Reviewer, Security, Architect, QA, Docs, Manager, Assistant |
| Provider | Provider | المزوّد | `provider` | Vendor/tool: Claude, Codex, Gemini, opencode… |
| Provider account | Account | الحساب | `providerAccount` | One subscription or API key of a provider |
| Run | Run | التشغيل | `run` | Logical execution by one agent on one task, possibly across attempts. Beta runs map to attempts. |
| Runner | Runner | المشغّل | `runner` | Daemon on a machine that executes runs |
| Adapter | Adapter | المحوّل | `adapter` | Runner plugin that drives one agent CLI/SDK |
| MCP server | MCP server | خادم أدوات الوكيل | `mcpServer` | The node offering each API method as a tool an agent can call |
| Handoff | Handoff | التسليم | `handoff` | Passing a task between agents via `HANDOFF.md` + checkpoint |
| Checkpoint | Checkpoint | نقطة حفظ | `checkpoint` | Commit + handoff note left by a run |
| Fallback chain | Fallback | البديل | `fallbackChain` | Ordered providers to try when one is unavailable |
| Dispatcher | Dispatcher | الموزّع | `dispatcher` | Deterministic code that assigns tasks |
| Planner | Planner | المخطِّط | `planner` | LLM agent that breaks down and re-plans work |
| Usage | Usage | الاستهلاك | `usage` | Tokens and cost |
| Assistant | Assistant | المساعد | `assistant` | The built-in agent you talk to |
| Ask the assistant | Ask the assistant | اسأل المساعد | `askAssistant` | Entry point to the Assistant (⌘J) |
| Notch | Notch | الشريط | `notch` | Optional top-edge Mac activity surface for the Assistant and agent work |
| Notch character | Notch character | شخصية الشريط | `notchCharacter` | The face shown in the notch and at startup: Robot, Smiling robot, Monkey, Donkey, Omar, Mariam or Talin |
| Notch style | Notch style | نمط الشريط | `notchStyle` | How the notch sits on the display: attached to the top edge, or floating below it |
| Basic mode | Basic mode | الوضع الأساسي | `basicMode` | Assistant without any model (deterministic commands) |
| Answered by | Answered by | أجاب | `answeredBy` | Provider/model that produced an answer |
| Credits | Credits | الرصيد | `credits` | Remaining quota (exact for API, estimated for plans) |
| Cooling | Cooling down | في فترة التبريد | `cooling` | Provider account rate-limited until a reset time |

## Control

| Concept | English | Arabic | Code | Meaning |
|---|---|---|---|---|
| Policy | Policy | السياسة | `policy` | Rule mapping an action (+ conditions) to a mode |
| Action | Action | الإجراء | `action` | Catalogued thing an agent/system can do (`git.merge`) |
| Autonomy mode | Mode | الوضع | `mode` | Off / Ask / Notify / Auto |
| Off | Off | إيقاف | `off` | Never allowed |
| Ask | Ask | اسأل | `ask` | Needs your approval |
| Notify | Notify | أبلغ | `notify` | Runs, then tells you |
| Auto | Auto | تلقائي | `auto` | Runs silently |
| Scope | Scope | النطاق | `scope` | Global, Workspace, Project, Agent, Task |
| Lock | Locked | مقفل | `locked` | Higher scope value that lower scopes cannot override |
| Gate | Gate | بوابة | `gate` | Point in the workflow that requires a decision |
| Approval | Approval | الموافقة | `approval` | Request for a human decision on an Ask action |
| Approve | Approve | موافقة | `approve` | |
| Deny | Deny | رفض | `deny` | |
| Always allow here | Always allow here | السماح دائمًا هنا | `allowAlways` | Approve and create a scoped Auto rule |
| Preset | Preset | إعداد مسبق | `preset` | Supervised, Balanced, Autopilot |
| Supervised | Supervised | تحت الإشراف | `supervised` | Preset: agents ask before almost everything |
| Balanced | Balanced | متوازن | `balanced` | Preset: work and open change requests alone, ask to merge |
| Autopilot | Autopilot | الطيار الآلي | `autopilot` | Preset: most freedom; protected actions stay locked |
| Away mode | Away mode | وضع الغياب | `awayMode` | Routing profile while away |
| Kill switch | Pause all | إيقاف الكل | `pauseAll` | Global/workspace/project/provider pause |
| Audit log | Activity | السجل | `audit` | Every change and decision |

## Statuses (UI labels — must match the Status Badge component)

| Status | English | Arabic | Colour token |
|---|---|---|---|
| Running | Running | قيد التشغيل | `status/running` |
| Needs you | Needs you | بانتظارك | `status/needs-you` |
| In review | In review | قيد المراجعة | `status/review` |
| Done | Done | مكتمل | `status/done` |
| Failed | Failed | فشل | `status/failed` |
| Queued | Queued | في الانتظار | `status/idle` |
| Paused | Paused | متوقف مؤقتًا | `status/idle` |

## Navigation (top-level views)

| English | Arabic | Icon |
|---|---|---|
| Home | الرئيسية | Home |
| Board | اللوحة | Board |
| Agents | الوكلاء | Agent |
| Usage | الاستهلاك | Usage |
| Settings | الإعدادات | Settings |
| Inbox / Notifications | الوارد / الإشعارات | Bell |

## Notification severities

| English | Arabic | Meaning |
|---|---|---|
| Critical | حرج | Always delivered, ignores quiet hours |
| Needs you | بانتظارك | Approvals and questions |
| Update | تحديث | PRs, completions, handoffs |
| Info | معلومة | Digest-worthy |


## Lifecycle screens

Planned terms: these screens are not built, so the terms are not in the text catalogs yet. The task that builds each screen adds its keys and moves its row into a checked table (the tables headed *Term (EN)* and *Arabic* are tested against the catalogs by `packages/i18n/src/glossary.test.ts`).

| Planned term | Planned Arabic | Meaning |
|---|---|---|
| Operations | العمليات | The project tab for health, incidents and runbooks. Never «التشغيل», which is a run |
| Specifications | المواصفات | The project tab for what the project must do |
| Security | الأمان | The project tab for findings, the release gate and checks |
| Automations | الأتمتة | The Agents tab for work that starts by itself |
| Performance | الأداء | The Agents tab for counted figures by agent and model |
| Terminal | الطرفية | The docked panel with the owner's shell |

## Guided flows

| Term (EN) | Arabic | Meaning |
|---|---|---|
| Flow | مسار | A guided sequence of steps (first run, setup checklist, new project) |
| Step | خطوة | One question or decision in a flow |
| Layout | التخطيط | How a flow is shown: *Conversation* (محادثة) or *Step by step* (خطوة بخطوة) |
| Panel | لوحة | A rich control opened by a step (e.g. Agent freedom) beside the chat or as the page |
| So far | حتى الآن | The rail summarising answers given in the current flow |

## Edition and planning terminology

Diwan Community (نسخة ديوان المجتمعية, CE) is the complete Apache-2.0 edition. Diwan Enterprise (نسخة ديوان للمؤسسات, EE) adds commercial organisation-wide governance and support. These product names are not current UI catalog keys; add any new UI terms and their keys together when their screens are implemented.

Use “user” for a person, “device” for a signed-in client and “runner” for the execution service. The planned node and project-authority concepts are defined in [collaboration](platform/collaboration-and-authority.md); their contract identifiers and UI catalog terms are not decided yet. Do not reuse `Runner`, `Owner` or `AgentProfile` to mean them.

## Approved platform planning terms

These planned concepts become catalog/API identifiers only with their implementation tasks; they do not rename existing `Owner`, `Device`, `Runner`, `RunState` or `AutonomyMode` contracts.

- **Node / عقدة:** an independently operating Diwan installation.
- **Project authority / الجهة المنسّقة للمشروع:** the designated installation accepting shared project changes.
- **Execution environment / بيئة التنفيذ:** managed isolated runtime for coding/build/test work.
- **Deployment target / وجهة النشر:** infrastructure or distribution destination bound to a delivery stage.
- **Evidence / دليل التحقّق:** revision-bound proof of a criterion, not an agent claim.
- **Automation preset / إعداد مسبق للأتمتة:** Supervised, Balanced (default) and Autopilot map to Off/Ask/Notify/Auto under [ADR-0036](adr/0036-supervision.md).
- **Graph snapshot / لقطة الرسم البياني:** source-revision/extraction-bound knowledge with coverage and provenance.
- **Sync authority / الجهة المعتمدة للمزامنة:** explicit record/field ownership across connected systems.
- **Component / مكوّن:** anything the node manages: a core service, a module, a runner, the Notch.
- **Module / وحدة:** a component someone installs to extend the platform. A plugin (a bundle of agent content) is one kind of module.
- **System / النظام:** the area of the interface that holds Processes, Resources, Licences and Modules.
- **Processes / العمليات:** every program the platform started, with its state and what it belongs to. Not Activity, which is the event feed.
- **Resources / الموارد:** the memory, processor, disk and concurrency each component may use.
- **Licences / التراخيص:** licences the user owns for components the platform runs.
- **Member roles / أدوار الأعضاء:** accepted in [ADR-0032](adr/0032-member-roles.md) on 22 November 2026: Owner / المالك, Admin / مشرف, Member / عضو, Viewer / مشاهد. Owner is the existing `Owner` term above; the other three get catalog keys with the task that builds membership.

Review final UI labels in both languages with the relevant screen; code identifiers are assigned by contract tasks, not inferred from translated prose.
