import {
  CapsuleButton,
  EmptyState,
  InlineAlert,
  SectionHeader,
  Tag,
  TextArea,
  TextField,
  Toggle,
} from "@diwan/ui";
import { type Dispatch, type ReactNode, type SetStateAction, useState } from "react";

import { useT } from "../../i18n.js";
import {
  lifecyclePreviewLabels,
  navigateWithinWorkflow,
  routeToHash,
  workflowDestination,
} from "../../route.js";
import { useShell } from "../../shell/shell-context.js";
import { TaskDiscussion } from "./task-detail.js";

interface PreviewRow {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  end?: ReactNode;
}

export function PreviewRows({
  title,
  rows,
}: Readonly<{ title: string; rows: readonly PreviewRow[] }>): React.JSX.Element {
  return (
    <section className="dw-review-section">
      <SectionHeader label={title} />
      <ul className="dw-preview-rows">
        {rows.map((row, index) => (
          <li key={row.id ?? index} className="dw-preview-row">
            <div className="dw-review-heading__text">
              <p className="dw-type-body-m-strong">{row.title}</p>
              {row.description !== undefined && (
                <p className="dw-type-caption dw-text-secondary">{row.description}</p>
              )}
            </div>
            {row.end}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PreviewHeading({
  title,
  body,
  children,
}: Readonly<{ title: string; body?: string; children?: ReactNode }>): React.JSX.Element {
  return (
    <header className="dw-review-heading">
      <div className="dw-heading">
        <h1 className="dw-type-title-l">{title}</h1>
        {body !== undefined && <p className="dw-type-body-s dw-text-secondary">{body}</p>}
      </div>
      {children && <div className="dw-review-actions">{children}</div>}
    </header>
  );
}

function PreviewBack({ onClick }: Readonly<{ onClick: () => void }>): React.JSX.Element {
  const { t } = useT();
  return (
    <CapsuleButton variant="Glass" onClick={onClick}>
      {t("common.back")}
    </CapsuleButton>
  );
}

type LifecycleScreen = Exclude<keyof typeof lifecyclePreviewLabels, "discussion">;
const projectLinks = [
  ["board", "nav.board"],
  ["board-list", "workPreview.list"],
  ["specifications", lifecyclePreviewLabels.specifications],
  ["security", lifecyclePreviewLabels.security],
  ["operations", lifecyclePreviewLabels.operations],
] as const;
const agentLinks = [
  ["agent-live", "management.agents.live"],
  ["agent-profiles", "management.agents.profiles"],
  ["agent-accounts", "management.agents.accounts"],
  ["agent-runners", "management.agents.runners"],
  ["automations", "management.agents.automations"],
  ["performance", "management.agents.performance"],
] as const;

function LifecycleHeading({
  screen,
  title,
  body,
  children,
}: Readonly<{
  screen: LifecycleScreen;
  title: string;
  body?: string;
  children?: ReactNode;
}>): React.JSX.Element {
  const { t } = useT();
  const agents = screen === "automations" || screen === "performance";
  return (
    <div className="dw-lifecycle-heading">
      <PreviewHeading title={title} {...(body === undefined ? {} : { body })}>
        {children}
      </PreviewHeading>
      <nav
        className="dw-lifecycle-nav"
        aria-label={t(agents ? "nav.agents" : "management.profile.project")}
      >
        {(agents ? agentLinks : projectLinks).map(([id, key]) => (
          <a
            className="dw-tab"
            key={id}
            href={routeToHash(workflowDestination(id))}
            aria-current={id === screen ? "page" : undefined}
          >
            {t(key)}
          </a>
        ))}
      </nav>
    </div>
  );
}

function EmptyPreview({
  screen,
  lead,
  title,
  body,
  action,
  onReturn,
}: Readonly<{
  screen: LifecycleScreen;
  lead: string;
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
  onReturn: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-review-section">
      <LifecycleHeading screen={screen} title={t(lifecyclePreviewLabels[screen])} body={lead} />
      <div className="dw-lifecycle-empty">
        <EmptyState
          icon="Inbox"
          title={title}
          body={body}
          {...(action === undefined
            ? {}
            : {
                action: (
                  <CapsuleButton variant="Prominent" onClick={action.onClick}>
                    {action.label}
                  </CapsuleButton>
                ),
              })}
        />
      </div>
      <CapsuleButton variant="Plain" onClick={onReturn}>
        {t("designPreview.reset")}
      </CapsuleButton>
    </div>
  );
}

const findingIds = ["secret", "dependency", "code"] as const;
type Finding = (typeof findingIds)[number];

const findingData = {
  secret: { file: "config/dev.ts", revision: "a3f9c21", scanner: "secret scanner", detail: null },
  dependency: {
    file: "package.json",
    revision: "a3f9c21",
    scanner: "dependency scanner 2.3.1",
    detail: "lodash 4.17.20",
  },
  code: {
    file: "apps/api/refunds.ts:88",
    revision: "a3f9c21",
    scanner: "code scanner",
    detail: null,
  },
} as const;

export function SecurityPreview(): React.JSX.Element {
  const { t } = useT();
  const { ownerName } = useShell();
  const [view, setView] = useState<"list" | "finding" | "accept" | "empty">("list");
  const [finding, setFinding] = useState<Finding>("dependency");
  const [closed, setClosed] = useState<readonly Finding[]>([]);
  const [reason, setReason] = useState("");
  const [editingReason, setEditingReason] = useState(false);
  const [expiry, setExpiry] = useState("90");
  const [reopen, setReopen] = useState(true);
  const [licences, setLicences] = useState(false);
  const [feedback, setFeedback] = useState<"accepted" | "dismissed" | null>(null);
  const findings = findingIds.filter((item) => !closed.includes(item));
  const high = findings.some((item) => item !== "code");
  const held = high || !licences;
  let releaseDetail: string;
  if (high) releaseDetail = t("lifecycle.security.heldLead");
  else if (licences) releaseDetail = t("lifecycle.security.clearLead");
  else releaseDetail = t("lifecycleFrames.security.licencesLead");
  const evidence = findingData[finding];
  const findingTitle = t(`lifecycle.security.${finding}`);
  const goList = () => {
    setView("list");
  };

  function closeFinding(result: NonNullable<typeof feedback>): void {
    setClosed((current) => [...current, finding]);
    setFeedback(result);
    setReason("");
    goList();
  }

  if (view === "empty") {
    return (
      <EmptyPreview
        screen="security"
        lead={t("lifecycle.security.lead")}
        title={t("lifecycleFrames.security.empty")}
        body={t("lifecycleFrames.security.emptyLead")}
        action={{
          label: t("lifecycleFrames.security.setup"),
          onClick: () => {
            setLicences(true);
            goList();
          },
        }}
        onReturn={goList}
      />
    );
  }

  if (view === "accept") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading
          screen="security"
          title={t("lifecycleFrames.security.acceptTitle", { finding: findingTitle })}
        >
          <PreviewBack
            onClick={() => {
              setView("finding");
            }}
          />
        </LifecycleHeading>
        <PreviewRows
          title={t("lifecycleFrames.security.reasonGroup")}
          rows={[
            {
              title: t("approvalPreview.reason"),
              description: editingReason ? undefined : reason,
              end: (
                <CapsuleButton
                  onClick={() => {
                    setEditingReason(!editingReason);
                  }}
                >
                  {t("wizard.review.edit")}
                </CapsuleButton>
              ),
            },
            { title: t("lifecycleFrames.security.acceptedBy"), end: <bdi>{ownerName}</bdi> },
          ]}
        />
        {editingReason && (
          <TextArea
            label={t("approvalPreview.reason")}
            rows={3}
            value={reason}
            onChange={(event) => {
              setReason(event.currentTarget.value);
            }}
          />
        )}
        <PreviewRows
          title={t("lifecycleFrames.security.until")}
          rows={[
            {
              title: t("lifecycle.security.expires"),
              description: t("lifecycleFrames.security.expiresLead"),
              end: (
                <select
                  aria-label={t("lifecycle.security.expires")}
                  value={expiry}
                  onChange={(event) => {
                    setExpiry(event.currentTarget.value);
                  }}
                >
                  {[30, 60, 90].map((days) => (
                    <option key={days} value={days}>
                      {t("lifecycle.security.days", { days })}
                    </option>
                  ))}
                </select>
              ),
            },
            {
              title: t("lifecycleFrames.security.reopen"),
              end: (
                <Toggle
                  label={t("lifecycleFrames.security.reopen")}
                  checked={reopen}
                  onChange={setReopen}
                />
              ),
            },
          ]}
        />
        <PreviewRows
          title={t("lifecycleFrames.security.decide")}
          rows={[
            {
              title: t("lifecycle.security.accept"),
              description: t("lifecycleFrames.security.acceptLead"),
              end: (
                <CapsuleButton
                  disabled={!reason.trim()}
                  onClick={() => {
                    closeFinding("accepted");
                  }}
                >
                  {t("lifecycle.security.acceptAction")}
                </CapsuleButton>
              ),
            },
          ]}
        />
      </div>
    );
  }

  if (view === "finding") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading
          screen="security"
          title={findingTitle}
          body={t(`lifecycle.security.${finding}Lead`)}
        >
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        <PreviewRows
          title={t("lifecycleFrames.security.evidence")}
          rows={[
            {
              title: t("lifecycleFrames.security.kind"),
              end: t(`lifecycleFrames.security.kind.${finding}`),
            },
            {
              title: t("lifecycleFrames.security.location"),
              description: (
                <bdi dir="ltr">
                  {evidence.file}
                  {evidence.detail && ` · ${evidence.detail}`}
                </bdi>
              ),
            },
            {
              title: t("lifecycleFrames.security.revision"),
              end: <bdi dir="ltr">{evidence.revision}</bdi>,
            },
            {
              title: t("lifecycleFrames.security.scanner"),
              description: t("lifecycleFrames.security.scanToday"),
              end: <bdi dir="ltr">{evidence.scanner}</bdi>,
            },
            {
              title: t("lifecycleFrames.security.remediation"),
              description: t(`lifecycleFrames.security.fix.${finding}`),
            },
          ]}
        />
        <PreviewRows
          title={t("workPreview.tasks")}
          rows={[
            {
              title: t("lifecycle.security.fix"),
              description: <bdi>AJR-158</bdi>,
              end: (
                <CapsuleButton
                  onClick={() => {
                    navigateWithinWorkflow("task");
                  }}
                >
                  {t("common.open")}
                </CapsuleButton>
              ),
            },
            {
              title: t("lifecycleFrames.security.closure"),
              description: t("lifecycleFrames.security.closureLead"),
            },
          ]}
        />
        <PreviewRows
          title={t("lifecycleFrames.security.decide")}
          rows={[
            {
              title: t("lifecycle.security.accept"),
              description: t("lifecycle.security.acceptLead"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    setReason(
                      finding === "code" ? t("lifecycleFrames.security.exampleReason") : "",
                    );
                    setEditingReason(finding !== "code");
                    setView("accept");
                  }}
                >
                  {t("lifecycle.security.acceptAction")}
                </CapsuleButton>
              ),
            },
            {
              title: t("lifecycle.security.falsePositive"),
              description: t("lifecycle.security.falsePositiveLead"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    closeFinding("dismissed");
                  }}
                >
                  {t("lifecycle.dismiss")}
                </CapsuleButton>
              ),
            },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="dw-review-section">
      <LifecycleHeading
        screen="security"
        title={t("lifecycle.security.title")}
        body={t("lifecycle.security.lead")}
      />
      {feedback && <InlineAlert tone="Info" title={t(`lifecycle.security.${feedback}`)} />}
      <PreviewRows
        title={t("lifecycle.security.gate")}
        rows={[
          {
            title: t("lifecycle.security.release"),
            description: releaseDetail,
            end: (
              <Tag tone={held ? "warning" : "success"}>
                {t(held ? "lifecycle.security.held" : "lifecycle.security.clear")}
              </Tag>
            ),
          },
        ]}
      />
      {findings.length > 0 && (
        <PreviewRows
          title={t("lifecycle.security.findings")}
          rows={findings.map((item) => ({
            id: item,
            title: t(`lifecycle.security.${item}`),
            description: t(`lifecycle.security.${item}Lead`),
            end: (
              <CapsuleButton
                onClick={() => {
                  setFinding(item);
                  setView("finding");
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          }))}
        />
      )}
      <PreviewRows
        title={t("lifecycle.security.checks")}
        rows={[
          ...(["dependencies", "secrets", "source"] as const).map((item) => ({
            id: item,
            title: t(`lifecycle.security.check.${item}`),
            description: t(`lifecycleFrames.security.check.${item}`),
          })),
          {
            id: "licences",
            title: t("lifecycle.security.check.licences"),
            description: t(
              licences ? "lifecycle.security.inspected" : "lifecycleFrames.security.licencesLead",
            ),
            end: licences ? undefined : (
              <CapsuleButton
                onClick={() => {
                  setLicences(true);
                }}
              >
                {t("lifecycleFrames.security.setup")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      <CapsuleButton
        variant="Plain"
        onClick={() => {
          setView("empty");
        }}
      >
        {t("lifecycle.emptyView")}
      </CapsuleButton>
    </div>
  );
}

const automationIds = ["weekly", "event", "nightly"] as const;
type AutomationId = (typeof automationIds)[number];

interface AutomationDraft {
  readonly name: string;
  readonly trigger: string;
  readonly schedule: string;
  readonly time: string;
  readonly timezone: string;
  readonly missed: string;
  readonly event: string;
  readonly action: string;
  readonly target: string;
  readonly notes: string;
  readonly budget: string;
  readonly limit: string;
}

const automationDefaults: AutomationDraft = {
  name: "",
  trigger: "schedule",
  schedule: "weekly",
  time: "09:00",
  timezone: "Europe/London",
  missed: "once",
  event: "labelled",
  action: "run",
  target: "builder",
  notes: "",
  budget: "20",
  limit: "1",
};

function automationSeed(
  source: string | undefined,
  t: ReturnType<typeof useT>["t"],
): AutomationDraft {
  if (source === undefined) return automationDefaults;
  const name = t(`lifecycle.automations.${source}`);
  if (source === "event") {
    return {
      ...automationDefaults,
      name,
      trigger: "event",
      action: "task",
      target: "bug",
      limit: "20",
      notes: t("lifecycle.automations.eventCondition"),
    };
  }
  const scheduled = {
    ...automationDefaults,
    name,
    notes: t("lifecycle.automations.promptExample"),
  };
  if (source === "nightly") return { ...scheduled, time: "02:00", schedule: "nightly" };
  return scheduled;
}

function ChoiceSelect({
  label,
  value,
  choices,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  choices: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}>): React.JSX.Element {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(event.currentTarget.value);
      }}
    >
      {choices.map(([id, text]) => (
        <option value={id} key={id}>
          {text}
        </option>
      ))}
    </select>
  );
}

function canSaveAutomation(draft: AutomationDraft): boolean {
  const limit = Number(draft.limit);
  if (!draft.name.trim() || !Number.isSafeInteger(limit) || limit < 1) return false;
  if (draft.trigger === "event") return true;
  const budget = Number(draft.budget);
  return Number.isFinite(budget) && budget >= 1 && draft.time !== "";
}

function AutomationEditor({
  draft,
  setDraft,
  onBack,
  onSave,
}: Readonly<{
  draft: AutomationDraft;
  setDraft: Dispatch<SetStateAction<AutomationDraft>>;
  onBack: () => void;
  onSave: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const label = (key: string) => t(`lifecycleFrames.automation.${key}`);
  const isEvent = draft.trigger === "event";
  const startsRun = draft.action === "run";
  const select = (
    field: keyof AutomationDraft,
    title: string,
    choices: readonly (readonly [string, string])[],
  ) => (
    <ChoiceSelect
      label={title}
      value={draft[field]}
      choices={choices}
      onChange={(value) => {
        setDraft((current) => ({ ...current, [field]: value }));
      }}
    />
  );
  const text = (field: keyof AutomationDraft, title: string, type = "text") => (
    <TextField
      type={type}
      label={title}
      value={draft[field]}
      onChange={(event) => {
        const value = event.currentTarget.value;
        setDraft((current) => ({ ...current, [field]: value }));
      }}
    />
  );
  return (
    <div className="dw-review-section dw-lifecycle-editor">
      <LifecycleHeading
        screen="automations"
        title={draft.name || t("lifecycle.automations.new")}
        body={t("lifecycle.automations.editor")}
      >
        <PreviewBack onClick={onBack} />
      </LifecycleHeading>
      <PreviewRows
        title={label("when")}
        rows={[
          {
            title: t("lifecycle.automations.trigger"),
            end: (
              <ChoiceSelect
                label={t("lifecycle.automations.trigger")}
                value={draft.trigger}
                choices={[
                  ["schedule", t("lifecycle.automations.schedule")],
                  ["event", t("lifecycle.automations.eventTrigger")],
                ]}
                onChange={(value) => {
                  setDraft((current) => ({
                    ...current,
                    trigger: value,
                    action: value === "event" ? "task" : "run",
                    target: value === "event" ? "bug" : "builder",
                    limit: value === "event" ? "20" : "1",
                  }));
                }}
              />
            ),
          },
          ...(isEvent
            ? [
                {
                  title: label("event"),
                  end: select("event", label("event"), [
                    ["labelled", t("lifecycle.automations.labelled")],
                    ["opened", label("issueOpened")],
                  ]),
                },
                { title: t("lifecycle.automations.onlyIf"), description: draft.notes },
              ]
            : [
                {
                  title: label("days"),
                  description: (
                    <bdi dir="ltr">
                      {draft.time} · {draft.timezone}
                    </bdi>
                  ),
                  end: (
                    <div className="dw-review-actions">
                      {select("schedule", label("days"), [
                        ["weekly", label("mondays")],
                        ["nightly", label("daily")],
                      ])}
                      {text("time", t("lifecycle.automations.time"), "time")}
                      {select("timezone", label("timezone"), [
                        ["Europe/London", "Europe/London"],
                        ["UTC", "UTC"],
                      ])}
                    </div>
                  ),
                },
                {
                  title: label("missed"),
                  end: select("missed", label("missed"), [
                    ["once", label("runOnce")],
                    ["skip", label("skip")],
                  ]),
                },
              ]),
        ]}
      />
      <PreviewRows
        title={label("action")}
        rows={[
          {
            title: label("action"),
            end: (
              <ChoiceSelect
                label={label("action")}
                value={draft.action}
                choices={[
                  ["run", label("startRun")],
                  ["task", label("createWork")],
                ]}
                onChange={(value) => {
                  setDraft((current) => ({
                    ...current,
                    action: value,
                    target: value === "run" ? "builder" : "bug",
                  }));
                }}
              />
            ),
          },
          startsRun
            ? {
                title: label("agent"),
                end: select("target", label("agent"), [
                  ["builder", t("planPreview.role.builder")],
                  ["reviewer", t("management.role.reviewer")],
                ]),
              }
            : {
                title: label("type"),
                end: select("target", label("type"), [
                  ["bug", label("bug")],
                  ["task", label("task")],
                ]),
              },
          ...(isEvent
            ? [
                {
                  title: label("duplicate"),
                  description: label("duplicateLead"),
                  end: label("skip"),
                },
              ]
            : []),
        ]}
      />
      <div className="dw-review-card dw-review-fields">
        {text("name", t("lifecycle.automations.name"))}
        <TextArea
          label={t(isEvent ? "lifecycle.automations.onlyIf" : "lifecycle.automations.prompt")}
          value={draft.notes}
          rows={2}
          onChange={(event) => {
            const notes = event.currentTarget.value;
            setDraft((current) => ({ ...current, notes }));
          }}
        />
      </div>
      <PreviewRows
        title={label("limits")}
        rows={[
          ...(!isEvent
            ? [
                {
                  title: label("budget"),
                  description: label("budgetLead"),
                  end: text("budget", label("budget"), "number"),
                },
              ]
            : []),
          {
            title: label(isEvent ? "monthly" : "concurrent"),
            end: text("limit", label(isEvent ? "monthly" : "concurrent"), "number"),
          },
          { title: label("policy"), description: label("policyLead") },
        ]}
      />
      <CapsuleButton variant="Prominent" disabled={!canSaveAutomation(draft)} onClick={onSave}>
        {t("lifecycle.save")}
      </CapsuleButton>
    </div>
  );
}

export function AutomationsPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "editor" | "templates" | "empty">("list");
  const [automation, setAutomation] = useState<string>();
  const [items, setItems] = useState<Record<string, AutomationDraft>>({});
  const [active, setActive] = useState<readonly string[]>(["weekly", "event"]);
  const [draft, setDraft] = useState(automationDefaults);
  const [saved, setSaved] = useState(false);
  const keys = [...new Set([...automationIds, ...Object.keys(items)])];
  const goList = () => {
    setView("list");
  };
  const label = (key: string) => t(`lifecycleFrames.automation.${key}`);

  function edit(id: string | undefined, template?: AutomationId): void {
    const saved = id === undefined ? undefined : items[id];
    setAutomation(id);
    setDraft(saved ?? automationSeed(template ?? id, t));
    setView("editor");
  }

  function storeDraft(): void {
    const id = automation ?? `custom-${String(Object.keys(items).length + 1)}`;
    setItems((current) => ({ ...current, [id]: { ...draft, name: draft.name.trim() } }));
    if (automation === undefined) setActive((current) => [...current, id]);
    setSaved(true);
    goList();
  }

  function ruleDescription(id: string): React.ReactNode {
    const item = items[id];
    if (item === undefined) return t(`lifecycle.automations.${id}Lead`);
    if (item.trigger === "event") return item.notes;
    return (
      <bdi dir="ltr">
        {item.time} · {item.timezone}
      </bdi>
    );
  }

  if (view === "empty") {
    return (
      <EmptyPreview
        screen="automations"
        lead={t("lifecycle.automations.lead")}
        title={t("lifecycle.automations.empty")}
        body={t("lifecycle.automations.emptyLead")}
        action={{
          label: t("lifecycle.automations.new"),
          onClick: () => {
            edit(undefined);
          },
        }}
        onReturn={goList}
      />
    );
  }

  if (view === "templates") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading screen="automations" title={label("templates")}>
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        <PreviewRows
          title={label("templates")}
          rows={automationIds.map((id) => ({
            id,
            title: t(`lifecycle.automations.${id}`),
            description: t(`lifecycle.automations.${id}Lead`),
            end: (
              <CapsuleButton
                onClick={() => {
                  edit(undefined, id);
                }}
              >
                {label("useTemplate")}
              </CapsuleButton>
            ),
          }))}
        />
      </div>
    );
  }

  if (view === "editor") {
    return (
      <AutomationEditor draft={draft} setDraft={setDraft} onBack={goList} onSave={storeDraft} />
    );
  }

  return (
    <div className="dw-review-section">
      <LifecycleHeading
        screen="automations"
        title={t("lifecycle.automations.title")}
        body={t("lifecycle.automations.lead")}
      />
      {saved && <InlineAlert tone="Info" title={t("lifecycle.saved")} />}
      <PreviewRows
        title={t("lifecycle.automations.yours")}
        rows={keys.map((id) => ({
          id,
          title: items[id]?.name ?? t(`lifecycle.automations.${id}`),
          description: ruleDescription(id),
          end: (
            <div className="dw-review-actions">
              <CapsuleButton
                onClick={() => {
                  edit(id);
                }}
              >
                {t("wizard.review.edit")}
              </CapsuleButton>
              <Toggle
                label={items[id]?.name ?? t(`lifecycle.automations.${id}`)}
                checked={active.includes(id)}
                onChange={(checked) => {
                  setActive((current) =>
                    checked ? [...current, id] : current.filter((value) => value !== id),
                  );
                }}
              />
            </div>
          ),
        }))}
      />
      <PreviewRows
        title={t("lifecycle.automations.recent")}
        rows={[
          {
            title: t("lifecycle.automations.ran"),
            description: <bdi>AJR-160</bdi>,
            end: (
              <CapsuleButton
                onClick={() => {
                  navigateWithinWorkflow("run");
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
          { title: label("skipped"), description: label("duplicateLead") },
          {
            title: t("lifecycle.automations.refused"),
            description: t("lifecycle.automations.refusedLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  edit("nightly");
                }}
              >
                {t("approvalPreview.review")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      <PreviewRows
        title={t("workPreview.add")}
        rows={[
          {
            title: label("templates"),
            description: label("templatesLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  setView("templates");
                }}
              >
                {label("browse")}
              </CapsuleButton>
            ),
          },
          {
            title: t("lifecycle.automations.new"),
            description: label("newLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  edit(undefined);
                }}
              >
                {label("create")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      <CapsuleButton
        variant="Plain"
        onClick={() => {
          setView("empty");
        }}
      >
        {t("lifecycle.emptyView")}
      </CapsuleButton>
    </div>
  );
}

const requirements = [
  { id: "1", task: "AJR-142", test: "refund_full_spec", status: "covered" },
  { id: "2", task: "AJR-147", test: "refund_partial_spec", status: "failing" },
  { id: "3", task: "AJR-142", test: "no_show_spec", status: "covered" },
  { id: "4", task: "AJR-142", test: "status_spec", status: "covered" },
  { id: "5", task: "AJR-147", test: "refund_response_spec", status: "covered" },
  { id: "6", task: "AJR-151", test: null, status: "noTest" },
] as const;
const displayedRequirements = ["1", "2", "4", "6"] as const;
const requirementTones = { covered: "success", failing: "danger", noTest: "neutral" } as const;
const documentStatus = {
  "1": "lifecycleFrames.spec.verified",
  "2": "lifecycleFrames.spec.implementing",
  "4": "lifecycleFrames.spec.verified",
  "6": "lifecycle.spec.noTest",
} as const;

export function SpecificationsPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "document" | "coverage" | "new" | "empty">("list");
  const [description, setDescription] = useState("");
  const [answer, setAnswer] = useState("");
  const [showAnswer, setShowAnswer] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const goList = () => {
    setView("list");
  };
  function openDocument(isCalendar: boolean): void {
    setCalendar(isCalendar);
    setView("document");
  }

  if (view === "empty") {
    return (
      <EmptyPreview
        screen="specifications"
        lead={t("lifecycle.spec.lead")}
        title={t("lifecycle.spec.empty")}
        body={t("lifecycle.spec.emptyLead")}
        action={{
          label: t("lifecycle.spec.new"),
          onClick: () => {
            setView("new");
          },
        }}
        onReturn={goList}
      />
    );
  }
  if (view === "new") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading screen="specifications" title={t("lifecycle.spec.new")}>
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        <div className="dw-review-card dw-review-fields">
          <TextArea
            label={t("lifecycle.spec.describe")}
            rows={5}
            value={description}
            onChange={(event) => {
              setDescription(event.currentTarget.value);
            }}
          />
          <CapsuleButton
            variant="Prominent"
            disabled={description.trim() === ""}
            onClick={() => {
              openDocument(true);
            }}
          >
            {t("lifecycle.spec.reviewDraft")}
          </CapsuleButton>
        </div>
      </div>
    );
  }
  if (view === "coverage") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading
          screen="specifications"
          title={t("lifecycleFrames.spec.coverageTitle", { name: t("lifecycle.spec.refunds") })}
        >
          <PreviewBack
            onClick={() => {
              openDocument(false);
            }}
          />
        </LifecycleHeading>
        <PreviewRows
          title={t("lifecycle.spec.coverageLead")}
          rows={requirements.map(({ id, task, test, status }) => ({
            id,
            title: (
              <>
                <bdi dir="ltr">R{id}</bdi> · {t(`lifecycleFrames.spec.requirement${id}`)}
              </>
            ),
            description: (
              <>
                <bdi dir="ltr">{task}</bdi> ·{" "}
                {test === null ? (
                  t("lifecycle.spec.noTest")
                ) : (
                  <>
                    <bdi dir="ltr">{test}</bdi> · {t(`lifecycle.spec.${status}`)}
                  </>
                )}
              </>
            ),
            end: <Tag tone={requirementTones[status]}>{t(`lifecycle.spec.${status}`)}</Tag>,
          }))}
        />
      </div>
    );
  }
  if (view === "document") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading
          screen="specifications"
          title={t(calendar ? "lifecycle.spec.calendar" : "lifecycle.spec.refunds")}
          body={
            calendar
              ? t("lifecycle.spec.proposed")
              : t("lifecycleFrames.spec.documentMeta", {
                  file: "\u2066docs/specs/refunds.md\u2069",
                  revision: "\u2066a3f9c21\u2069",
                })
          }
        >
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        {calendar ? (
          <div className="dw-review-card">{description || t("lifecycle.spec.calendarLead")}</div>
        ) : (
          <>
            <PreviewRows
              title={t("lifecycle.spec.requirements")}
              rows={displayedRequirements.map((id) => ({
                id,
                title: (
                  <>
                    <bdi dir="ltr">FR-{id}</bdi> · {t(`lifecycleFrames.spec.requirement${id}`)}
                  </>
                ),
                description:
                  id === "1" || id === "2"
                    ? t(`lifecycleFrames.spec.document${id}`, {
                        task: id === "1" ? "\u2066AJR-142\u2069" : "\u2066AJR-147\u2069",
                      })
                    : t(`lifecycleFrames.spec.document${id}`),
                end:
                  id === "4" && !confirmed ? (
                    <CapsuleButton
                      onClick={() => {
                        setConfirmed(true);
                      }}
                    >
                      {t("approvalPreview.review")}
                    </CapsuleButton>
                  ) : (
                    <Tag tone={id === "6" ? "neutral" : "success"}>{t(documentStatus[id])}</Tag>
                  ),
              }))}
            />
            <PreviewRows
              title={t("lifecycleFrames.spec.questions")}
              rows={[
                {
                  title: t("lifecycle.spec.question"),
                  description: answer.trim() || t("lifecycleFrames.spec.questionsLead"),
                  end: (
                    <CapsuleButton
                      onClick={() => {
                        setShowAnswer(!showAnswer);
                      }}
                    >
                      {t("dashboardPreview.answer")}
                    </CapsuleButton>
                  ),
                },
              ]}
            />
            {showAnswer && (
              <form
                className="dw-review-card dw-review-fields"
                onSubmit={(event) => {
                  event.preventDefault();
                  setShowAnswer(false);
                }}
              >
                <TextField
                  label={t("lifecycle.spec.question")}
                  value={answer}
                  onChange={(event) => {
                    setAnswer(event.currentTarget.value);
                  }}
                />
                <CapsuleButton type="submit" variant="Prominent" disabled={!answer.trim()}>
                  {t("common.save")}
                </CapsuleButton>
              </form>
            )}
            <PreviewRows
              title={t("lifecycle.spec.coverage")}
              rows={[
                {
                  title: t("lifecycle.spec.coverage"),
                  description: t("lifecycle.spec.coverageLead"),
                  end: (
                    <CapsuleButton
                      onClick={() => {
                        setView("coverage");
                      }}
                    >
                      {t("common.open")}
                    </CapsuleButton>
                  ),
                },
              ]}
            />
          </>
        )}
      </div>
    );
  }
  return (
    <div className="dw-review-section">
      <LifecycleHeading
        screen="specifications"
        title={t("lifecycle.spec.title")}
        body={t("lifecycle.spec.lead")}
      >
        <CapsuleButton
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
      </LifecycleHeading>
      <PreviewRows
        title={t("inbox.filter.needsYou")}
        rows={[
          {
            title: t("lifecycleFrames.spec.changed", { id: "\u2066FR-4\u2069" }),
            description: t("lifecycle.spec.changedLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  openDocument(false);
                }}
              >
                {t("approvalPreview.review")}
              </CapsuleButton>
            ),
          },
          {
            title: t("lifecycleFrames.spec.missing", { id: "\u2066FR-6\u2069" }),
            description: t("lifecycleFrames.spec.requirement6"),
            end: (
              <CapsuleButton
                onClick={() => {
                  setView("coverage");
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      <PreviewRows
        title={t("lifecycle.spec.title")}
        rows={[
          {
            title: t("lifecycle.spec.refunds"),
            description: t("lifecycleFrames.spec.approvedLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  openDocument(false);
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
          {
            title: t("lifecycle.spec.calendar"),
            description: t("lifecycleFrames.spec.proposedLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  openDocument(true);
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
          {
            title: t("lifecycle.spec.new"),
            description: t("lifecycle.spec.describe"),
            end: (
              <CapsuleButton
                onClick={() => {
                  setView("new");
                }}
              >
                {t("common.continue")}
              </CapsuleButton>
            ),
          },
          {
            title: t("lifecycle.spec.unreadable"),
            description: unreadable ? (
              t("lifecycle.spec.duplicate")
            ) : (
              <bdi>docs/specs/payments.md</bdi>
            ),
            end: (
              <CapsuleButton
                onClick={() => {
                  setUnreadable(!unreadable);
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
        ]}
      />
    </div>
  );
}

function operationsAction(text: string, onClick: () => void): React.JSX.Element {
  return <CapsuleButton onClick={onClick}>{text}</CapsuleButton>;
}

function OperationsIncident({
  booking,
  mitigated,
  running,
  verified,
  onBack,
  onRollback,
  onMitigate,
}: Readonly<{
  booking: boolean;
  mitigated: boolean;
  running: boolean;
  verified: boolean;
  onBack: () => void;
  onRollback: () => void;
  onMitigate: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const label = (key: string) => t(`lifecycleFrames.ops.${key}`);
  return (
    <div className="dw-review-section">
      <LifecycleHeading
        screen="operations"
        title={booking ? label("slowBooking") : label("checkout")}
        body={booking ? label("reviewed") : t("lifecycle.ops.acknowledged")}
      >
        <PreviewBack onClick={onBack} />
      </LifecycleHeading>
      <PreviewRows
        title={label("now")}
        rows={[
          {
            title: t("lifecycle.ops.production"),
            description: booking ? label("previousRelease") : describeHealth(verified, running, t),
            end: (
              <Tag tone={mitigated || booking ? "success" : "neutral"}>
                {mitigated || booking ? label("reviewed") : t("lifecycle.ops.acknowledged")}
              </Tag>
            ),
          },
          {
            title: label("fix"),
            description: (
              <>
                <bdi dir="ltr">{booking ? "AJR-144" : "AJR-161"}</bdi> · {label("fixLead")}
              </>
            ),
            end: operationsAction(t("common.open"), () => {
              navigateWithinWorkflow("task");
            }),
          },
        ]}
      />
      <PreviewRows
        title={label("timeline")}
        rows={
          booking
            ? [{ title: label("slowBooking"), description: label("reviewed") }]
            : [
                {
                  title: (
                    <>
                      <bdi dir="ltr">14:12</bdi> · {label("promoted")}
                    </>
                  ),
                  description: label("byOwner"),
                },
                {
                  title: (
                    <>
                      <bdi dir="ltr">14:20</bdi> · {t("lifecycle.ops.alert")}
                    </>
                  ),
                  description: label("fromMonitoring"),
                },
                {
                  title: (
                    <>
                      <bdi dir="ltr">14:21</bdi> · {label("opened")}
                    </>
                  ),
                  description: label("currentRelease"),
                },
                {
                  title: (
                    <>
                      <bdi dir="ltr">14:24</bdi> · {t("lifecycle.ops.acknowledged")}
                    </>
                  ),
                  description: label("byOwner"),
                },
                ...(mitigated
                  ? [{ title: t("lifecycle.ops.mitigated"), description: label("byOwner") }]
                  : []),
              ]
        }
      />
      {!booking && (
        <PreviewRows
          title={label("act")}
          rows={[
            {
              title: label("rollbackTitle"),
              description: t("lifecycle.ops.productionApproval"),
              end: operationsAction(label("run"), onRollback),
            },
            {
              title: t("lifecycle.ops.mitigate"),
              description: label("mitigatedLead"),
              end: (
                <CapsuleButton disabled={mitigated} onClick={onMitigate}>
                  {t(mitigated ? "lifecycle.ops.mitigated" : "lifecycle.ops.mitigate")}
                </CapsuleButton>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

type RollbackStage = "approve" | "verify" | "report" | "done";

function RollbackRunbook({
  runbook,
  onBack,
  onAdvance,
}: Readonly<{
  runbook: RollbackStage;
  onBack: () => void;
  onAdvance: (next: RollbackStage) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const label = (key: string) => t(`lifecycleFrames.ops.${key}`);
  const running = runbook !== "approve";
  const verified = runbook === "report" || runbook === "done";
  const phase = (done: boolean) => (
    <Tag tone={done ? "success" : "neutral"}>{t(done ? "status.done" : "status.queued")}</Tag>
  );
  return (
    <div className="dw-review-section">
      <LifecycleHeading screen="operations" title={label("rollbackTitle")}>
        <PreviewBack onClick={onBack} />
      </LifecycleHeading>
      <PreviewRows
        title={t("lifecycle.ops.steps")}
        rows={[
          { title: label("stopDeploys"), end: phase(true) },
          {
            title: label("rollbackTitle"),
            description: t("lifecycle.ops.productionApproval"),
            end: running
              ? phase(true)
              : operationsAction(t("approvalPreview.approve"), () => {
                  onAdvance("verify");
                }),
          },
          {
            title: label("verifyWindow"),
            description: label("afterRollback"),
            end:
              runbook === "verify"
                ? operationsAction(t("lifecycle.ops.check"), () => {
                    onAdvance("report");
                  })
                : phase(verified),
          },
          {
            title: t("lifecycle.ops.mitigate"),
            description: label("afterVerification"),
            end:
              runbook === "report"
                ? operationsAction(t("lifecycle.ops.mitigate"), () => {
                    onAdvance("done");
                  })
                : phase(runbook === "done"),
          },
        ]}
      />
      <PreviewRows
        title={label("effect")}
        rows={[
          { title: label("environment"), end: t("lifecycle.ops.production") },
          { title: label("from"), end: <bdi dir="ltr">1.8.0 · a3f9c21</bdi> },
          { title: label("to"), end: <bdi dir="ltr">1.7.4 · 9be04d7</bdi> },
          { title: label("database"), description: label("databaseLead") },
        ]}
      />
    </div>
  );
}

export function OperationsPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<
    "list" | "incident" | "runbook" | "worker" | "empty" | "connect"
  >("list");
  const [booking, setBooking] = useState(false);
  const [mitigated, setMitigated] = useState(false);
  const [runbook, setRunbook] = useState<RollbackStage>("approve");
  const [checked, setChecked] = useState(false);
  const [connection, setConnection] = useState("");
  const goList = () => {
    setView("list");
  };
  const label = (key: string) => t(`lifecycleFrames.ops.${key}`);
  const running = runbook !== "approve";
  const verified = runbook === "report" || runbook === "done";
  const phase = (done: boolean) => (
    <Tag tone={done ? "success" : "neutral"}>{t(done ? "status.done" : "status.queued")}</Tag>
  );

  if (view === "empty") {
    return (
      <EmptyPreview
        screen="operations"
        lead={t("lifecycle.ops.lead")}
        title={label("empty")}
        body={t("lifecycle.ops.emptyLead")}
        action={{
          label: label("connect"),
          onClick: () => {
            setView("connect");
          },
        }}
        onReturn={goList}
      />
    );
  }

  if (view === "connect") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading screen="operations" title={label("connect")}>
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        <form
          className="dw-review-card dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            setChecked(true);
            goList();
          }}
        >
          <TextField
            type="url"
            required
            dir="ltr"
            label={label("monitorUrl")}
            value={connection}
            onChange={(event) => {
              setConnection(event.currentTarget.value);
            }}
          />
          <CapsuleButton variant="Prominent" type="submit" disabled={!connection.trim()}>
            {t("common.save")}
          </CapsuleButton>
        </form>
      </div>
    );
  }

  if (view === "incident") {
    return (
      <OperationsIncident
        booking={booking}
        mitigated={mitigated}
        running={running}
        verified={verified}
        onBack={goList}
        onRollback={() => {
          setView("runbook");
        }}
        onMitigate={() => {
          setMitigated(true);
        }}
      />
    );
  }

  if (view === "worker") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading screen="operations" title={label("worker")}>
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        <PreviewRows
          title={t("lifecycle.ops.steps")}
          rows={[
            { title: label("workerPause"), end: phase(true) },
            {
              title: label("worker"),
              end: operationsAction(t("approvalPreview.approve"), () => {
                setChecked(true);
                goList();
              }),
            },
            { title: t("lifecycle.ops.verify"), end: phase(false) },
          ]}
        />
      </div>
    );
  }

  if (view === "runbook") {
    return (
      <RollbackRunbook
        runbook={runbook}
        onBack={() => {
          setView("incident");
        }}
        onAdvance={(next) => {
          setRunbook(next);
          if (next === "done") setMitigated(true);
        }}
      />
    );
  }

  return (
    <div className="dw-review-section">
      <LifecycleHeading
        screen="operations"
        title={t("lifecycle.ops.title")}
        body={t("lifecycle.ops.lead")}
      />
      <PreviewRows
        title={t("lifecycle.ops.environments")}
        rows={[
          {
            title: t("lifecycle.ops.production"),
            description: describeHealth(verified, running, t),
            end: (
              <Tag tone={verified ? "success" : "danger"}>
                {t(verified ? "lifecycle.ops.healthy" : "lifecycle.ops.unhealthy")}
              </Tag>
            ),
          },
          {
            title: t("lifecycle.ops.staging"),
            description: t(checked ? "lifecycle.ops.checked" : "lifecycle.ops.stagingLead"),
            end: operationsAction(t("lifecycle.ops.check"), () => {
              setChecked(true);
            }),
          },
        ]}
      />
      <PreviewRows
        title={t("lifecycle.ops.incidents")}
        rows={[
          {
            title: label("checkout"),
            description: t(mitigated ? "lifecycle.ops.mitigated" : "lifecycle.ops.incidentLead"),
            end: operationsAction(t("common.open"), () => {
              setBooking(false);
              setView("incident");
            }),
          },
          {
            title: label("slowBooking"),
            description: label("reviewed"),
            end: operationsAction(t("common.open"), () => {
              setBooking(true);
              setView("incident");
            }),
          },
        ]}
      />
      <PreviewRows
        title={t("lifecycle.ops.runbooks")}
        rows={[
          {
            title: t("lifecycle.ops.rollback"),
            description: t("lifecycle.ops.rollbackLead"),
            end: operationsAction(label("run"), () => {
              setView("runbook");
            }),
          },
          {
            title: label("worker"),
            description: <bdi dir="ltr">docs/runbooks/worker.md</bdi>,
            end: operationsAction(label("run"), () => {
              setView("worker");
            }),
          },
        ]}
      />
      <CapsuleButton
        variant="Plain"
        onClick={() => {
          setView("empty");
        }}
      >
        {t("lifecycle.emptyView")}
      </CapsuleButton>
    </div>
  );
}

function describeHealth(
  verified: boolean,
  rolledBack: boolean,
  t: ReturnType<typeof useT>["t"],
): ReactNode {
  return (
    <>
      {t(verified ? "lifecycle.ops.healthy" : "lifecycle.ops.unhealthy")}
      {" · "}
      <bdi dir="ltr">{rolledBack ? "1.7.4" : "1.8.0"}</bdi>
    </>
  );
}

const performanceSamples = {
  bugs: [
    { model: "Claude · Opus", rate: "78%", count: 41, rounds: 1.3, cost: "$0.62" },
    { model: "Codex", rate: "64%", count: 28, rounds: 1.9, cost: "$0.41" },
  ],
  features: [
    { model: "Claude · Opus", rate: "68%", count: 24, rounds: 1.5, cost: "$0.77" },
    { model: "Codex", rate: "62%", count: 18, rounds: 1.8, cost: "$0.56" },
  ],
} as const;

export function PerformancePreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "suggestion" | "empty">("list");
  const [rebuilding, setRebuilding] = useState(false);
  const [kind, setKind] = useState<keyof typeof performanceSamples>("bugs");
  const [decision, setDecision] = useState<"accepted" | "dismissed" | null>(null);
  const goList = () => {
    setView("list");
  };
  const label = (key: string) => t(`lifecycleFrames.performance.${key}`);
  const evidence = performanceSamples[kind].map(({ model, rate, count, rounds, cost }) => ({
    title: (
      <>
        {t("planPreview.role.builder")} · <bdi dir="ltr">{model}</bdi>
      </>
    ),
    description: (
      <>
        {t("lifecycle.performance.firstPass")} <bdi dir="ltr">{rate}</bdi>
        {" · "}
        {t("lifecycleFrames.performance.count", { count })}
        {" · "}
        {rounds} {label("rounds")}
        {" · "}
        <bdi dir="ltr">{cost}</bdi> {label("perItem")}
      </>
    ),
  }));

  if (view === "empty") {
    return (
      <EmptyPreview
        screen="performance"
        lead={t("lifecycle.performance.lead")}
        title={label("empty")}
        body={t("lifecycle.performance.emptyLead")}
        onReturn={goList}
      />
    );
  }

  if (view === "suggestion") {
    return (
      <div className="dw-review-section">
        <LifecycleHeading
          screen="performance"
          title={t("lifecycleFrames.performance.suggestion", { model: "\u2066Claude\u2069" })}
          body={t("lifecycle.performance.decision")}
        >
          <PreviewBack onClick={goList} />
        </LifecycleHeading>
        <PreviewRows
          title={label("evidence")}
          rows={[...evidence, { title: label("limits"), description: label("limitsLead") }]}
        />
        <PreviewRows
          title={label("change")}
          rows={[
            {
              title: label("chain"),
              description: (
                <>
                  <bdi dir="ltr">Codex → Claude</bdi>
                  {" · "}
                  {label("proposed")} <bdi dir="ltr">Claude → Codex</bdi>
                </>
              ),
            },
            {
              title: label("cost"),
              description: (
                <>
                  <bdi dir="ltr">$0.21</bdi> {label("additionalCost")}
                </>
              ),
            },
          ]}
        />
        <PreviewRows
          title={t("lifecycle.performance.decision")}
          rows={[
            {
              title: t("lifecycle.performance.accept"),
              description: label("acceptLead"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    setDecision("accepted");
                    goList();
                  }}
                >
                  {t("lifecycle.performance.accept")}
                </CapsuleButton>
              ),
            },
            {
              title: t("lifecycle.dismiss"),
              description: label("dismissLead"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    setDecision("dismissed");
                    goList();
                  }}
                >
                  {t("lifecycle.dismiss")}
                </CapsuleButton>
              ),
            },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="dw-review-section">
      <LifecycleHeading
        screen="performance"
        title={t("lifecycle.performance.title")}
        body={t("lifecycle.performance.lead")}
      />
      {rebuilding && (
        <InlineAlert
          tone="Info"
          title={t("lifecycle.performance.rebuilding")}
          body={t("lifecycle.performance.rebuildingLead")}
        />
      )}
      {decision && <InlineAlert tone="Info" title={t(`lifecycle.performance.${decision}`)} />}
      <div className="dw-preview-rows">
        <label className="dw-preview-row">
          {t("lifecycle.performance.kind")}
          <select
            value={kind}
            onChange={(event) => {
              setKind(event.currentTarget.value === "features" ? "features" : "bugs");
            }}
          >
            <option value="bugs">{t("lifecycle.performance.bugs")}</option>
            <option value="features">{t("lifecycle.performance.features")}</option>
          </select>
        </label>
      </div>
      <PreviewRows
        title={t("lifecycle.performance.agents")}
        rows={[
          ...evidence,
          {
            title: (
              <>
                {t("management.role.reviewer")} · <bdi dir="ltr">Claude · Sonnet</bdi>
              </>
            ),
            description: label("insufficient"),
          },
        ]}
      />
      {kind === "bugs" && decision === null && (
        <PreviewRows
          title={t("lifecycle.performance.decision")}
          rows={[
            {
              title: t("lifecycleFrames.performance.suggestion", { model: "\u2066Claude\u2069" }),
              description: t("lifecycle.performance.suggestionLead"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    setView("suggestion");
                  }}
                >
                  {t("approvalPreview.review")}
                </CapsuleButton>
              ),
            },
          ]}
        />
      )}
      <div className="dw-review-actions">
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setRebuilding(!rebuilding);
          }}
        >
          {t("lifecycle.performance.rebuilding")}
        </CapsuleButton>
      </div>
    </div>
  );
}

export function DiscussionPreview(): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-review-section">
      <PreviewHeading
        title={t("lifecycleFrames.discussion.title", { key: "\u2066AJR-147\u2069" })}
        body={t("lifecycle.discussion.subject")}
      />
      <TaskDiscussion />
    </div>
  );
}
