import {
  CapsuleButton,
  DiffLine,
  EmptyState,
  InlineAlert,
  KpiTile,
  ReviewComment,
  SectionHeader,
  SideSheetShell,
  Tabs,
  Tag,
  TextField,
  TimelineEvent,
  Toggle,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { useT } from "../../i18n.js";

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

function EmptyPreview({
  title,
  body,
  onReturn,
}: Readonly<{ title: string; body: string; onReturn: () => void }>): React.JSX.Element {
  const { t } = useT();
  return (
    <EmptyState
      icon="Board"
      title={title}
      body={body}
      action={<CapsuleButton onClick={onReturn}>{t("designPreview.reset")}</CapsuleButton>}
    />
  );
}

const findingIds = ["secret", "dependency", "code"] as const;
type Finding = (typeof findingIds)[number];

export function SecurityPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "finding" | "accept" | "empty">("list");
  const [finding, setFinding] = useState<Finding>("dependency");
  const [closed, setClosed] = useState<Finding[]>([]);
  const [reason, setReason] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [reopen, setReopen] = useState(true);
  const [feedback, setFeedback] = useState<"accepted" | "dismissed" | null>(null);
  const findings = findingIds.filter((item) => !closed.includes(item));
  const held = findings.some((item) => item !== "code");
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
        title={t("lifecycle.security.empty")}
        body={t("lifecycle.security.emptyLead")}
        onReturn={goList}
      />
    );
  }

  if (view === "accept") {
    return (
      <div className="dw-review-section">
        <PreviewHeading title={t("lifecycle.security.accept")} body={findingTitle}>
          <PreviewBack
            onClick={() => {
              setView("finding");
            }}
          />
        </PreviewHeading>
        <div className="dw-review-card dw-review-fields">
          <label className="dw-type-body-s-strong">
            {t("approvalPreview.reason")}
            <textarea
              rows={3}
              value={reason}
              onChange={(event) => {
                setReason(event.currentTarget.value);
              }}
            />
          </label>
          <label className="dw-select-field">
            <span className="dw-type-body-s-strong">{t("lifecycle.security.expires")}</span>
            <select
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
          </label>
          <div className="dw-review-actions">
            <Toggle label={t("lifecycle.security.reopen")} checked={reopen} onChange={setReopen} />
            <span>{t("lifecycle.security.reopen")}</span>
          </div>
          <CapsuleButton
            variant="Prominent"
            disabled={reason.trim() === ""}
            onClick={() => {
              closeFinding("accepted");
            }}
          >
            {t("lifecycle.security.accept")}
          </CapsuleButton>
        </div>
      </div>
    );
  }

  if (view === "finding") {
    return (
      <div className="dw-review-section">
        <PreviewHeading title={findingTitle} body={t(`lifecycle.security.${finding}Lead`)}>
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        <PreviewRows
          title={t("lifecycle.security.findings")}
          rows={[
            { title: t("lifecycle.security.fix"), description: <bdi>AJR-158</bdi> },
            {
              title: t("lifecycle.security.accept"),
              description: t("lifecycle.security.acceptLead"),
              end: (
                <CapsuleButton
                  onClick={() => {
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
      <PreviewHeading title={t("lifecycle.security.title")} body={t("lifecycle.security.lead")}>
        <CapsuleButton
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
      </PreviewHeading>
      {feedback && <InlineAlert tone="Info" title={t(`lifecycle.security.${feedback}`)} />}
      <PreviewRows
        title={t("lifecycle.security.gate")}
        rows={[
          {
            title: t("lifecycle.security.release"),
            description: t(held ? "lifecycle.security.heldLead" : "lifecycle.security.clearLead"),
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
        rows={["dependencies", "secrets", "source", "licences"].map((item) => ({
          id: item,
          title: t(`lifecycle.security.check.${item}`),
          end: (
            <Tag tone={item === "licences" ? "warning" : "neutral"}>
              {t(
                item === "licences" ? "lifecycle.security.notRun" : "lifecycle.security.inspected",
              )}
            </Tag>
          ),
        }))}
      />
    </div>
  );
}

const automationIds = ["weekly", "nightly", "event"] as const;
type AutomationId = (typeof automationIds)[number];

export function AutomationsPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "editor" | "empty">("list");
  const [automation, setAutomation] = useState<AutomationId>("weekly");
  const [items, setItems] = useState<readonly AutomationId[]>(automationIds);
  const [active, setActive] = useState<AutomationId[]>(["weekly", "event"]);
  const [when, setWhen] = useState("02:00");
  const [limit, setLimit] = useState("20");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [trigger, setTrigger] = useState<"schedule" | "event">("schedule");
  const [saved, setSaved] = useState(false);
  const [names, setNames] = useState<Partial<Record<AutomationId, string>>>({});
  const goList = () => {
    setView("list");
  };

  function edit(id: AutomationId): void {
    setAutomation(id);
    setTrigger(id === "event" ? "event" : "schedule");
    setName(names[id] ?? t(`lifecycle.automations.${id}`));
    setNotes(
      t(
        id === "event"
          ? "lifecycle.automations.eventCondition"
          : "lifecycle.automations.promptExample",
      ),
    );
    setView("editor");
  }

  if (view === "empty") {
    return (
      <EmptyPreview
        title={t("lifecycle.automations.empty")}
        body={t("lifecycle.automations.emptyLead")}
        onReturn={goList}
      />
    );
  }

  if (view === "editor") {
    return (
      <div className="dw-review-section">
        <PreviewHeading
          title={name || t("lifecycle.automations.new")}
          body={t("lifecycle.automations.editor")}
        >
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        <section className="dw-review-card dw-review-fields">
          <TextField
            value={name}
            label={t("lifecycle.automations.name")}
            onChange={(event) => {
              setName(event.currentTarget.value);
            }}
          />
          <label className="dw-select-field">
            <span className="dw-type-body-s-strong">{t("lifecycle.automations.trigger")}</span>
            <select
              value={trigger}
              onChange={(event) => {
                setTrigger(event.currentTarget.value === "event" ? "event" : "schedule");
              }}
            >
              <option value="schedule">{t("lifecycle.automations.schedule")}</option>
              <option value="event">{t("lifecycle.automations.eventTrigger")}</option>
            </select>
          </label>
          {trigger === "schedule" ? (
            <TextField
              type="time"
              label={t("lifecycle.automations.time")}
              value={when}
              onChange={(event) => {
                setWhen(event.currentTarget.value);
              }}
            />
          ) : (
            <p className="dw-type-body-s dw-text-secondary">
              {t("lifecycle.automations.labelled")}
            </p>
          )}
          <label className="dw-type-body-s-strong">
            {t(
              trigger === "schedule"
                ? "lifecycle.automations.prompt"
                : "lifecycle.automations.onlyIf",
            )}
            <textarea
              value={notes}
              rows={3}
              onChange={(event) => {
                setNotes(event.currentTarget.value);
              }}
            />
          </label>
          <TextField
            type="number"
            min={1}
            label={t("lifecycle.automations.limit")}
            value={limit}
            onChange={(event) => {
              setLimit(event.currentTarget.value);
            }}
          />
          <CapsuleButton
            variant="Prominent"
            disabled={name.trim() === "" || Number(limit) < 1}
            onClick={() => {
              setNames((current) => ({ ...current, [automation]: name }));
              if (!items.includes(automation)) setItems([...items, automation]);
              setSaved(true);
              goList();
            }}
          >
            {t("lifecycle.save")}
          </CapsuleButton>
        </section>
      </div>
    );
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading
        title={t("lifecycle.automations.title")}
        body={t("lifecycle.automations.lead")}
      >
        <CapsuleButton
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
        <CapsuleButton
          variant="Prominent"
          onClick={() => {
            edit("weekly");
          }}
        >
          {t("lifecycle.automations.new")}
        </CapsuleButton>
      </PreviewHeading>
      {saved && <InlineAlert tone="Info" title={t("lifecycle.saved")} />}
      <PreviewRows
        title={t("lifecycle.automations.yours")}
        rows={items.map((id) => ({
          id,
          title: names[id] ?? t(`lifecycle.automations.${id}`),
          description: t(`lifecycle.automations.${id}Lead`),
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
                label={names[id] ?? t(`lifecycle.automations.${id}`)}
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
          { title: t("lifecycle.automations.ran"), description: <bdi>AJR-160</bdi> },
          {
            title: t("lifecycle.automations.refused"),
            description: t("lifecycle.automations.refusedLead"),
          },
        ]}
      />
    </div>
  );
}

const requirements = ["1", "2", "3", "4", "5", "6"] as const;

export function SpecificationsPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "document" | "coverage" | "new" | "empty">("list");
  const [description, setDescription] = useState("");
  const [answer, setAnswer] = useState("");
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
        title={t("lifecycle.spec.empty")}
        body={t("lifecycle.spec.emptyLead")}
        onReturn={goList}
      />
    );
  }
  if (view === "new") {
    return (
      <div className="dw-review-section">
        <PreviewHeading title={t("lifecycle.spec.new")}>
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        <div className="dw-review-card dw-review-fields">
          <label className="dw-type-body-s-strong">
            {t("lifecycle.spec.describe")}
            <textarea
              rows={5}
              value={description}
              onChange={(event) => {
                setDescription(event.currentTarget.value);
              }}
            />
          </label>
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
        <PreviewHeading
          title={t("lifecycle.spec.coverage")}
          body={t("lifecycle.spec.coverageLead")}
        >
          <PreviewBack
            onClick={() => {
              openDocument(false);
            }}
          />
        </PreviewHeading>
        <PreviewRows
          title={t("lifecycle.spec.requirements")}
          rows={requirements.map((id, index) => ({
            id,
            title: (
              <>
                <bdi>FR-{id}</bdi> · {t(`lifecycle.spec.requirement${id}`)}
              </>
            ),
            end: (
              <Tag tone={index < 4 ? "success" : index === 4 ? "danger" : "neutral"}>
                {t(
                  index < 4
                    ? "lifecycle.spec.covered"
                    : index === 4
                      ? "lifecycle.spec.failing"
                      : "lifecycle.spec.noTest",
                )}
              </Tag>
            ),
          }))}
        />
      </div>
    );
  }
  if (view === "document") {
    return (
      <div className="dw-review-section">
        <PreviewHeading
          title={t(calendar ? "lifecycle.spec.calendar" : "lifecycle.spec.refunds")}
          body={t(calendar ? "lifecycle.spec.proposed" : "lifecycle.spec.approved")}
        >
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        {calendar ? (
          <div className="dw-review-card">{description || t("lifecycle.spec.calendarLead")}</div>
        ) : (
          <>
            <PreviewRows
              title={t("lifecycle.spec.requirements")}
              rows={requirements.map((id) => ({
                id,
                title: (
                  <>
                    <bdi>FR-{id}</bdi> · {t(`lifecycle.spec.requirement${id}`)}
                  </>
                ),
                ...(id === "4" && !confirmed
                  ? {
                      end: (
                        <CapsuleButton
                          onClick={() => {
                            setConfirmed(true);
                          }}
                        >
                          {t("lifecycle.spec.confirm")}
                        </CapsuleButton>
                      ),
                    }
                  : {}),
              }))}
            />
            <div className="dw-review-card dw-review-fields">
              <TextField
                label={t("lifecycle.spec.question")}
                value={answer}
                onChange={(event) => {
                  setAnswer(event.currentTarget.value);
                }}
              />
            </div>
            <CapsuleButton
              onClick={() => {
                setView("coverage");
              }}
            >
              {t("lifecycle.spec.coverage")}
            </CapsuleButton>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("lifecycle.spec.title")} body={t("lifecycle.spec.lead")}>
        <CapsuleButton
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
      </PreviewHeading>
      <PreviewRows
        title={t("inbox.filter.needsYou")}
        rows={[
          {
            title: t("lifecycle.spec.changed"),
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
            title: t("lifecycle.spec.noTest"),
            description: t("lifecycle.spec.requirement6"),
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
            description: t("lifecycle.spec.approved"),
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
            description: t("lifecycle.spec.proposed"),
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

export function OperationsPreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "incident" | "runbook" | "empty">("list");
  const [acknowledged, setAcknowledged] = useState(false);
  const [mitigated, setMitigated] = useState(false);
  const [approved, setApproved] = useState(false);
  const [checked, setChecked] = useState(false);
  const goList = () => {
    setView("list");
  };
  if (view === "empty") {
    return (
      <EmptyPreview
        title={t("lifecycle.ops.empty")}
        body={t("lifecycle.ops.emptyLead")}
        onReturn={goList}
      />
    );
  }
  if (view === "incident") {
    return (
      <div className="dw-review-section">
        <PreviewHeading
          title={t("lifecycle.ops.incident")}
          body={t(acknowledged ? "lifecycle.ops.acknowledged" : "lifecycle.ops.incidentLead")}
        >
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        <ul className="dw-preview-rows dw-review-card">
          <TimelineEvent kind="Step" title={t("lifecycle.ops.alert")} time="14:20" />
          <TimelineEvent kind="Step" title={t("lifecycle.ops.confirmed")} time="14:24" />
          {mitigated && (
            <TimelineEvent
              kind="Test"
              title={t("lifecycle.ops.mitigated")}
              time="14:31"
              showLine={false}
            />
          )}
        </ul>
        <PreviewRows
          title={t("lifecycle.ops.runbooks")}
          rows={[
            {
              title: t("lifecycle.ops.rollback"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    setView("runbook");
                  }}
                >
                  {t("common.open")}
                </CapsuleButton>
              ),
            },
            {
              title: t("lifecycle.ops.mitigate"),
              end: (
                <CapsuleButton
                  disabled={mitigated}
                  onClick={() => {
                    setMitigated(true);
                  }}
                >
                  {t("lifecycle.ops.mitigate")}
                </CapsuleButton>
              ),
            },
            {
              title: t("lifecycle.ops.acknowledge"),
              end: (
                <CapsuleButton
                  disabled={acknowledged}
                  onClick={() => {
                    setAcknowledged(true);
                  }}
                >
                  {t("lifecycle.ops.acknowledge")}
                </CapsuleButton>
              ),
            },
          ]}
        />
      </div>
    );
  }
  if (view === "runbook") {
    return (
      <div className="dw-review-section">
        <PreviewHeading title={t("lifecycle.ops.rollback")} body={t("lifecycle.ops.rollbackLead")}>
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        <PreviewRows
          title={t("lifecycle.ops.steps")}
          rows={[
            {
              title: t("lifecycle.ops.prepare"),
              end: <Tag tone="success">{t("status.done")}</Tag>,
            },
            {
              title: t("lifecycle.ops.rollback"),
              description: t("lifecycle.ops.productionApproval"),
              end: approved ? (
                <Tag tone="success">{t("status.done")}</Tag>
              ) : (
                <CapsuleButton
                  variant="Prominent"
                  onClick={() => {
                    setApproved(true);
                  }}
                >
                  {t("approvalPreview.approve")}
                </CapsuleButton>
              ),
            },
            {
              title: t("lifecycle.ops.verify"),
              end: <Tag tone="neutral">{t(approved ? "status.done" : "status.queued")}</Tag>,
            },
            {
              title: t("lifecycle.ops.report"),
              end: <Tag tone="neutral">{t(approved ? "status.done" : "status.queued")}</Tag>,
            },
          ]}
        />
        <PreviewRows
          title={t("lifecycle.ops.environments")}
          rows={[
            {
              title: t("lifecycle.ops.production"),
              description: <bdi>1.8.0 → 1.7.2</bdi>,
              end: <Tag tone="warning">{t("approvalPreview.risk")}</Tag>,
            },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("lifecycle.ops.title")} body={t("lifecycle.ops.lead")}>
        <CapsuleButton
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
      </PreviewHeading>
      <PreviewRows
        title={t("lifecycle.ops.environments")}
        rows={[
          {
            title: t("lifecycle.ops.production"),
            description: <bdi>{approved ? "1.7.2" : "1.8.0"}</bdi>,
            end: (
              <Tag tone={approved ? "success" : "danger"}>
                {t(approved ? "lifecycle.ops.healthy" : "lifecycle.ops.unhealthy")}
              </Tag>
            ),
          },
          {
            title: t("lifecycle.ops.staging"),
            description: t(checked ? "lifecycle.ops.checked" : "lifecycle.ops.stagingLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  setChecked(true);
                }}
              >
                {t("lifecycle.ops.check")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      <PreviewRows
        title={t("lifecycle.ops.incidents")}
        rows={[
          {
            title: t("lifecycle.ops.incident"),
            description: t(mitigated ? "lifecycle.ops.mitigated" : "lifecycle.ops.incidentLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  setView("incident");
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      <PreviewRows
        title={t("lifecycle.ops.runbooks")}
        rows={[
          {
            title: t("lifecycle.ops.rollback"),
            description: t("lifecycle.ops.rollbackLead"),
            end: (
              <CapsuleButton
                onClick={() => {
                  setView("runbook");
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

export function PerformancePreview(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<"list" | "suggestion" | "empty" | "rebuilding">("list");
  const [kind, setKind] = useState("bugs");
  const [decision, setDecision] = useState<"accepted" | "dismissed" | null>(null);
  const goList = () => {
    setView("list");
  };

  if (view === "empty")
    return (
      <EmptyPreview
        title={t("lifecycle.performance.empty")}
        body={t("lifecycle.performance.emptyLead")}
        onReturn={goList}
      />
    );
  if (view === "suggestion") {
    return (
      <div className="dw-review-section">
        <PreviewHeading
          title={t("lifecycle.performance.suggestion")}
          body={t("lifecycle.performance.suggestionLead")}
        >
          <PreviewBack onClick={goList} />
        </PreviewHeading>
        <PreviewRows
          title={t("lifecycle.performance.decision")}
          rows={[
            {
              title: t("lifecycle.performance.accept"),
              end: (
                <CapsuleButton
                  variant="Prominent"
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
      <PreviewHeading
        title={t("lifecycle.performance.title")}
        body={t("lifecycle.performance.lead")}
      >
        <CapsuleButton
          onClick={() => {
            setView("empty");
          }}
        >
          {t("lifecycle.emptyView")}
        </CapsuleButton>
        <CapsuleButton
          onClick={() => {
            setView(view === "rebuilding" ? "list" : "rebuilding");
          }}
        >
          {t("lifecycle.performance.rebuilding")}
        </CapsuleButton>
      </PreviewHeading>
      {view === "rebuilding" && (
        <InlineAlert
          tone="Info"
          title={t("lifecycle.performance.rebuilding")}
          body={t("lifecycle.performance.rebuildingLead")}
        />
      )}
      {decision && <InlineAlert tone="Info" title={t(`lifecycle.performance.${decision}`)} />}
      <label className="dw-select-field">
        <span className="dw-type-body-s-strong">{t("lifecycle.performance.kind")}</span>
        <select
          value={kind}
          onChange={(event) => {
            setKind(event.currentTarget.value);
          }}
        >
          <option value="bugs">{t("lifecycle.performance.bugs")}</option>
          <option value="features">{t("lifecycle.performance.features")}</option>
        </select>
      </label>
      <div className="dw-preview-metrics">
        <KpiTile
          label={t("lifecycle.performance.firstPass")}
          value={kind === "bugs" ? "78%" : "68%"}
        />
        <KpiTile label={t("lifecycle.performance.items")} value={kind === "bugs" ? "69" : "42"} />
        <KpiTile
          label={t("lifecycle.performance.duration")}
          value={kind === "bugs" ? "23m" : "38m"}
        />
      </div>
      <PreviewRows
        title={t("lifecycle.performance.agents")}
        rows={[
          {
            title: "Claude",
            description: <bdi>{kind === "bugs" ? "41" : "24"}</bdi>,
            end: <Tag tone="success">{kind === "bugs" ? "78%" : "68%"}</Tag>,
          },
          {
            title: "Codex",
            description: <bdi>{kind === "bugs" ? "28" : "18"}</bdi>,
            end: <Tag tone="neutral">{kind === "bugs" ? "64%" : "62%"}</Tag>,
          },
        ]}
      />
      {kind === "bugs" && decision === null && (
        <PreviewRows
          title={t("lifecycle.performance.decision")}
          rows={[
            {
              title: t("lifecycle.performance.suggestion"),
              description: t("lifecycle.performance.suggestionLead"),
              end: (
                <CapsuleButton
                  variant="Prominent"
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
    </div>
  );
}

const discussionTabs = ["overview", "diff", "runs", "activity", "discussion"] as const;
type DiscussionTab = (typeof discussionTabs)[number];

export function DiscussionPreview({
  showTask = false,
}: Readonly<{ showTask?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [open, setOpen] = useState(showTask);
  const [tab, setTab] = useState<DiscussionTab>(showTask ? "overview" : "discussion");
  const [comment, setComment] = useState("");
  const [resolved, setResolved] = useState(false);
  const [posts, setPosts] = useState<{ id: number; body: string }[]>([]);
  const [mentions, setMentions] = useState(false);

  function openDiscussion(next: DiscussionTab): void {
    setTab(next);
    setOpen(true);
  }

  function addComment(): void {
    const body = comment.trim();
    if (body === "") return;
    setPosts((current) => [...current, { id: Date.now(), body }]);
    setComment("");
    setMentions(false);
  }

  const thread = (
    <div className="dw-review-fields">
      <div className="dw-review-card dw-review-section">
        <ReviewComment
          author={t("approvalPreview.reviewer")}
          timestamp={t("approvalPreview.line")}
          body={t("lifecycle.discussion.question")}
          resolved={resolved}
        />
        <CapsuleButton
          onClick={() => {
            setResolved(!resolved);
          }}
        >
          {t(resolved ? "lifecycle.discussion.reopen" : "lifecycle.discussion.resolve")}
        </CapsuleButton>
        {posts.map((post) => (
          <ReviewComment
            key={post.id}
            author={t("lifecycle.discussion.you")}
            timestamp={t("lifecycle.discussion.now")}
            body={post.body}
          />
        ))}
      </div>
      <form
        className="dw-review-fields"
        onSubmit={(event) => {
          event.preventDefault();
          addComment();
        }}
      >
        <TextField
          label={t("lifecycle.discussion.reply")}
          value={comment}
          onChange={(event) => {
            setComment(event.currentTarget.value);
            setMentions(/(?:^|\s)@[^\s]*$/.test(event.currentTarget.value));
          }}
        />
        {mentions && (
          <div
            className="dw-review-actions"
            role="group"
            aria-label={t("lifecycle.discussion.mentions")}
          >
            {(["builder", "docs"] as const).map((role) => (
              <CapsuleButton
                key={role}
                onClick={() => {
                  setComment((current) =>
                    current.replace(/@[^\s]*$/, `@${t(`planPreview.role.${role}`)} `),
                  );
                  setMentions(false);
                }}
              >
                {t(`planPreview.role.${role}`)}
              </CapsuleButton>
            ))}
          </div>
        )}
        <p className="dw-type-caption dw-text-secondary">{t("lifecycle.discussion.permission")}</p>
        <CapsuleButton variant="Prominent" type="submit" disabled={comment.trim() === ""}>
          {t("lifecycle.discussion.send")}
        </CapsuleButton>
      </form>
    </div>
  );

  return (
    <div className="dw-review-section">
      <PreviewHeading
        title={t("lifecycle.discussion.title")}
        body={t("lifecycle.discussion.subject")}
      />
      <div className="dw-review-actions">
        <CapsuleButton
          variant="Prominent"
          onClick={() => {
            openDiscussion("discussion");
          }}
        >
          {t("lifecycle.discussion.openTask")}
        </CapsuleButton>
        <CapsuleButton
          onClick={() => {
            openDiscussion("diff");
          }}
        >
          {t("lifecycle.discussion.openDiff")}
        </CapsuleButton>
      </div>
      <SideSheetShell
        title={t("lifecycle.discussion.subject")}
        itemKey="AJR-147"
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        closeLabel={t("common.close")}
      >
        <div className="dw-review-section">
          <Tabs
            idPrefix="preview-discussion"
            label={t("lifecycle.discussion.title")}
            selected={tab}
            onSelect={setTab}
            items={discussionTabs.map((id) => ({ id, label: t(`lifecycle.discussion.tab.${id}`) }))}
          />
          <div
            role="tabpanel"
            className="dw-review-section"
            id={`preview-discussion-panel-${tab}`}
            aria-labelledby={`preview-discussion-tab-${tab}`}
          >
            {tab === "discussion" && thread}
            {tab === "diff" && (
              <div className="dw-review-card dw-review-section">
                <DiffLine kind="del" oldLine={127} content="return fullRefund(booking);" />
                <DiffLine
                  kind="add"
                  newLine={128}
                  content="return prorata(booking, booking.checkIn);"
                />
                {thread}
                <DiffLine kind="context" oldLine={129} newLine={129} content="}" />
              </div>
            )}
            {tab === "overview" && (
              <InlineAlert tone="Info" title={t("lifecycle.spec.requirement2")} />
            )}
            {tab === "runs" && <Tag tone="running">{t("status.running")}</Tag>}
            {tab === "activity" && (
              <ul>
                <TimelineEvent
                  kind="Step"
                  title={t("lifecycle.discussion.now")}
                  time="14:12"
                  showLine={false}
                />
              </ul>
            )}
          </div>
        </div>
      </SideSheetShell>
    </div>
  );
}
