import {
  AcceptanceCriterion,
  CapsuleButton,
  DiffFileRow,
  DiffLine,
  InlineAlert,
  KeyValueRow,
  ModalShell,
  ReviewComment,
  SectionHeader,
  SettingsGroup,
  SideSheetShell,
  Tabs,
  Tag,
  TextArea,
  TextField,
  TimelineEvent,
} from "@diwan/ui";
import { useId, useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";

const phases = ["approval", "question", "running", "failed", "done"] as const;
type Phase = (typeof phases)[number];
const phaseTagTones = {
  approval: "warning",
  question: "warning",
  running: "running",
  failed: "danger",
  done: "success",
} as const;
const detailTabs = ["overview", "diff", "runs", "activity", "discussion"] as const;
type DetailTab = (typeof detailTabs)[number];
const taskActions = ["agent", "provider", "pause", "split", "copy", "editor", "delete"] as const;
type TaskAction = (typeof taskActions)[number];

interface DiscussionReply {
  id: string;
  body: string;
}

function replyFromDraft(draft: string): DiscussionReply | null {
  const body = draft.trim();
  if (body === "") return null;
  return { id: crypto.randomUUID(), body };
}
const evidence = [
  "refund_full_spec",
  "refund_partial_spec",
  "no_show_spec",
  "soft_delete_spec",
  "api_contract.json",
] as const;
const verified = {
  approval: [0, 1, 2, 3, 4],
  question: [0, 1, 2],
  running: [0, 1],
  failed: [0, 2, 3],
  done: [0, 1, 2, 3, 4],
} satisfies Record<Phase, number[]>;

const changes = [
  {
    path: "src/booking/refund.ts",
    additions: 84,
    deletions: 12,
    number: 126,
    before: "return fullRefund(booking);",
    after: "return proRata(booking, booking.checkIn);",
  },
  {
    path: "src/booking/cancel.ts",
    additions: 41,
    deletions: 9,
    number: 42,
    before: "await deleteBooking(booking.id);",
    after: 'await updateBooking(booking.id, { status: "cancelled" });',
  },
  {
    path: "src/api/bookings.ts",
    additions: 25,
    deletions: 10,
    number: 76,
    before: "return { amount };",
    after: "return { amount, reason };",
  },
  {
    path: "test/refund_partial_spec.ts",
    additions: 12,
    deletions: 0,
    number: 33,
    before: "",
    after: "expect(refund.amount).toEqual(40);",
  },
] as const;

export function RefundDiff({
  runThread = false,
}: Readonly<{ runThread?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [file, setFile] = useState(0);
  const [reply, setReply] = useState(runThread);
  const [threadExpanded, setThreadExpanded] = useState(!runThread);
  const [draft, setDraft] = useState("");
  const [comments, setComments] = useState<DiscussionReply[]>([]);
  const [resolved, setResolved] = useState(false);
  const change = changes[file] ?? changes[0];
  return (
    <div className="dw-review-fields">
      <div className="dw-review-actions">
        <SectionHeader label={t("taskFrames.changes")} />
        <bdi className="dw-type-caption">+162 −31</bdi>
      </div>
      <div className="dw-review-card dw-review-list">
        {changes.map(({ path, additions, deletions }, index) => (
          <DiffFileRow
            key={path}
            path={path}
            additions={additions}
            deletions={deletions}
            selected={index === file}
            onSelect={() => {
              setFile(index);
            }}
          />
        ))}
      </div>
      <div className="dw-review-card dw-review-list">
        <DiffLine kind="context" newLine={change.number} content={change.path} />
        {change.before !== "" && (
          <DiffLine kind="del" oldLine={change.number + 1} content={change.before} />
        )}
        {file === 0 && (
          <DiffLine kind="add" newLine={127} content="if (isNoShow(booking)) return zero();" />
        )}
        <div className="dw-run-diff-line">
          <DiffLine kind="add" newLine={change.number + 2} content={change.after} />
          {file === 0 && runThread && (
            <CapsuleButton
              variant="Plain"
              icon="Message"
              aria-expanded={threadExpanded}
              onClick={() => {
                setThreadExpanded(!threadExpanded);
              }}
            >
              {t(threadExpanded ? "runScenes.hideThread" : "runScenes.showThread")}
            </CapsuleButton>
          )}
        </div>
        {file === 0 && threadExpanded && (
          <div className="dw-review-fields dw-task-review">
            {runThread && (
              <ReviewComment
                author={t("lifecycle.discussion.you")}
                timestamp="14:05"
                body={t("taskFrames.thread.question")}
              />
            )}
            <ReviewComment
              author={t(runThread ? "planPreview.role.builder" : "approvalPreview.reviewer")}
              timestamp="14:07"
              body={t(runThread ? "taskFrames.thread.answer" : "taskFrames.useCheckin")}
              resolved={resolved}
              resolveLabel={t("lifecycle.discussion.resolve")}
              onResolve={() => {
                setResolved(true);
              }}
            />
            {runThread && (
              <>
                <ReviewComment
                  author={t("taskFrames.sara")}
                  timestamp="14:12"
                  body={t("lifecycle.discussion.question")}
                  resolved={resolved}
                />
                <p className="dw-type-caption dw-text-secondary">
                  {t("lifecycle.discussion.permission")}
                </p>
              </>
            )}
            {comments.map(({ id, body }) => (
              <ReviewComment
                key={id}
                author={t("lifecycle.discussion.you")}
                timestamp={t("lifecycle.discussion.now")}
                body={body}
              />
            ))}
            {reply ? (
              <form
                className="dw-review-fields"
                onSubmit={(event) => {
                  event.preventDefault();
                  const comment = replyFromDraft(draft);
                  if (comment === null) return;
                  setComments((previous) => [...previous, comment]);
                  setDraft("");
                  setReply(runThread);
                }}
              >
                <TextField
                  label={t("lifecycle.discussion.reply")}
                  helper={runThread ? t("lifecycle.discussion.permission") : undefined}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.currentTarget.value);
                  }}
                />
                <CapsuleButton type="submit" disabled={draft.trim() === ""}>
                  {t("lifecycle.discussion.send")}
                </CapsuleButton>
              </form>
            ) : (
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setReply(true);
                }}
              >
                {t("taskFrames.reply")}
              </CapsuleButton>
            )}
          </div>
        )}
        {runThread && file === 0 && threadExpanded && (
          <DiffLine kind="context" oldLine={129} newLine={129} content="}" />
        )}
      </div>
    </div>
  );
}

export function TaskDiscussion(): React.JSX.Element {
  const { t } = useT();
  const [draft, setDraft] = useState("");
  const [resolved, setResolved] = useState(false);
  const [olderResolved, setOlderResolved] = useState(true);
  const [replies, setReplies] = useState<DiscussionReply[]>([]);
  const [host, setHost] = useState(false);
  const mention = /(?:^|\s)@(\S*)$/.exec(draft);
  const names = [
    { name: t("taskFrames.sara"), allowed: true },
    { name: t("taskFrames.omar"), allowed: false },
    { name: t("planPreview.role.builder"), allowed: true },
    { name: t("approvalPreview.reviewer"), allowed: true },
  ];
  return (
    <div className="dw-review-section">
      <SectionHeader label={t("taskFrames.thread.source", { file: "cancel.ts" })} />
      <div className="dw-review-card dw-review-list">
        <ReviewComment
          author={t("lifecycle.discussion.you")}
          timestamp="14:05"
          body={t("taskFrames.thread.question")}
          resolved={resolved}
        />
        <ReviewComment
          author={t("planPreview.role.builder")}
          timestamp="14:07"
          body={t("taskFrames.thread.answer")}
          resolved={resolved}
        />
        <ReviewComment
          author={t("taskFrames.sara")}
          timestamp="14:12"
          body={t("lifecycle.discussion.question")}
          resolved={resolved}
          resolveLabel={t("lifecycle.discussion.resolve")}
          onResolve={() => {
            setResolved(true);
          }}
        />
        {resolved && (
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setResolved(false);
            }}
          >
            {t("lifecycle.discussion.reopen")}
          </CapsuleButton>
        )}
        {replies.map(({ id, body }) => (
          <ReviewComment
            key={id}
            author={t("lifecycle.discussion.you")}
            timestamp={t("lifecycle.discussion.now")}
            body={body}
          />
        ))}
      </div>
      <SectionHeader label={t("taskFrames.thread.task")} />
      <div className="dw-review-card dw-review-list">
        <ReviewComment
          author={t("lifecycle.discussion.you")}
          timestamp={t("taskFrames.yesterday")}
          body={t("taskFrames.thread.older")}
          resolved={olderResolved}
        />
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setOlderResolved(!olderResolved);
          }}
        >
          {t(olderResolved ? "lifecycle.discussion.reopen" : "lifecycle.discussion.resolve")}
        </CapsuleButton>
      </div>
      <SectionHeader label={t("taskFrames.thread.host")} />
      <div className="dw-review-card dw-review-list">
        <ReviewComment
          author="reviewer-bot"
          timestamp="13:40"
          body={t("taskFrames.thread.hostComment")}
        />
        <CapsuleButton
          aria-expanded={host}
          variant="Plain"
          onClick={() => {
            setHost(!host);
          }}
        >
          {t("common.open")}
        </CapsuleButton>
        {host && (
          <InlineAlert
            tone="Info"
            title={t("taskFrames.changeRequest")}
            body={t("designPreview.sample")}
          />
        )}
      </div>
      <form
        className="dw-review-fields"
        onSubmit={(event) => {
          event.preventDefault();
          const reply = replyFromDraft(draft);
          if (reply === null) return;
          setReplies((previous) => [...previous, reply]);
          setDraft("");
        }}
      >
        <TextField
          label={t("taskFrames.reply")}
          helper={t("lifecycle.discussion.permission")}
          value={draft}
          onChange={(event) => {
            setDraft(event.currentTarget.value);
          }}
        />
        {mention !== null && (
          <fieldset
            className="dw-review-card dw-review-list"
            aria-label={t("lifecycle.discussion.mentions")}
          >
            {names
              .filter(({ name }) => name.toLowerCase().includes((mention[1] ?? "").toLowerCase()))
              .map(({ name, allowed }) => (
                <CapsuleButton
                  key={name}
                  disabled={!allowed}
                  variant="Plain"
                  onClick={() => {
                    const start = mention.index + mention[0].indexOf("@");
                    setDraft(`${draft.slice(0, start)}@${name} `);
                  }}
                >
                  {allowed ? name : `${name} · ${t("taskFrames.noAccess")}`}
                </CapsuleButton>
              ))}
          </fieldset>
        )}
        <CapsuleButton variant="Prominent" type="submit" disabled={draft.trim() === ""}>
          {t("lifecycle.discussion.send")}
        </CapsuleButton>
      </form>
    </div>
  );
}

function TaskPhaseAlert({
  phase,
  paused,
  provider,
}: Readonly<{
  phase: Exclude<Phase, "question">;
  paused: boolean;
  provider: string;
}>): React.JSX.Element {
  const { t } = useT();
  const tones = { approval: "Warning", running: "Info", failed: "Error", done: "Info" } as const;
  const tone = tones[phase];
  if (paused) return <InlineAlert tone={tone} title={t("taskFrames.paused")} />;

  const title =
    phase === "done"
      ? t("taskFrames.banner.done", { branch: "main" })
      : t(`taskFrames.banner.${phase}`);
  const body =
    phase === "running"
      ? t("taskFrames.bannerBody.running", { provider })
      : t(`taskFrames.bannerBody.${phase}`);
  return <InlineAlert tone={tone} title={title} body={body} />;
}

export function TaskDetailSheet({
  onClose,
  standalone = false,
}: Readonly<{ onClose: () => void; standalone?: boolean }>): React.JSX.Element {
  const { t, intl } = useT();
  const prefix = useId();
  const [progress, setProgress] = useState<Phase | "paused">("approval");
  const phase = progress === "paused" ? "running" : progress;
  const paused = progress === "paused";
  const [tab, setTab] = useState<DetailTab>("overview");
  const [menu, setMenu] = useState(false);
  const [actionNote, setActionNote] = useState("");
  const [menuDialog, setMenuDialog] = useState<"agent" | "provider" | "editor">();
  const [agent, setAgent] = useState("builder");
  const [provider, setProvider] = useState("Claude");
  const [selection, setSelection] = useState("");
  const [answer, setAnswer] = useState("");
  const [retry, setRetry] = useState("");
  const [nextInstructions, setNextInstructions] = useState("");
  const fulfilled = verified[phase];
  const integer = new Intl.NumberFormat(intl);
  const action = {
    approval: tab === "diff" ? "taskFrames.changeRequest" : "taskFrames.review",
    question: "",
    running: "taskFrames.liveRun",
    paused: "run.action.resume",
    failed: "controlPlane.action.retry",
    done: "lifecycle.discussion.reopen",
  }[progress];

  function performPrimary(): void {
    switch (progress) {
      case "failed":
        setNextInstructions(retry.trim());
        setRetry("");
        setProgress("running");
        break;
      case "done":
      case "paused":
        setProgress("running");
        break;
      case "running":
        navigateWithinWorkflow("run");
        break;
      case "approval":
        navigateWithinWorkflow("approval");
        break;
      case "question":
        break;
    }
  }

  async function copyBranch(): Promise<void> {
    try {
      const copied = await desktop.dialog.copyText("agent/ajr-142");
      setActionNote(t(copied ? "taskFrames.copied" : "taskFrames.copyRefused"));
    } catch {
      setActionNote(t("taskFrames.copyRefused"));
    }
  }

  function performMenuAction(actionId: TaskAction): void {
    setMenu(false);
    switch (actionId) {
      case "copy":
        void copyBranch();
        break;
      case "split":
        navigateWithinWorkflow("plan-feature");
        break;
      case "pause":
        setProgress("paused");
        break;
      case "agent":
      case "provider":
      case "editor":
        setSelection(actionId === "agent" ? agent : provider);
        setMenuDialog(actionId);
        break;
      case "delete":
        break;
    }
  }

  function saveMenuDialog(): void {
    if (menuDialog === "agent") setAgent(selection);
    if (menuDialog === "provider") setProvider(selection);
    if (menuDialog === "editor") void copyBranch();
    setMenuDialog(undefined);
  }

  return (
    <SideSheetShell
      open
      onClose={onClose}
      itemKey="AJR-142"
      title={t("workPreview.cancel")}
      className="dw-task-sheet"
      closeLabel={t("common.close")}
      moreLabel={t("taskFrames.more")}
      onMore={() => {
        setMenu(!menu);
      }}
      openFullLabel={t("workPreview.taskDetails")}
      {...(!standalone
        ? {
            onOpenFull: () => {
              navigateWithinWorkflow("task");
            },
          }
        : {})}
    >
      <div className="dw-review-section">
        <div className="dw-review-actions dw-preview-split">
          <div className="dw-review-actions">
            <Tag tone={phaseTagTones[phase]}>
              {t(paused ? "workPreview.run.paused" : `taskFrames.phase.${phase}`)}
            </Tag>
            <Tag tone="warning">{t("taskFrames.priority")}</Tag>
            <Tag tone="neutral">{t("taskFrames.size")}</Tag>
          </div>
          {action !== "" && (
            <CapsuleButton
              variant={phase === "done" ? "Glass" : "Prominent"}
              onClick={performPrimary}
            >
              {t(action)}
            </CapsuleButton>
          )}
        </div>
        <h2 className="dw-type-title-l dw-task-title">{t("workPreview.cancel")}</h2>
        {menu && (
          <fieldset
            className="dw-review-card dw-review-list dw-task-menu"
            aria-label={t("taskFrames.more")}
          >
            {taskActions.map((id) => (
              <CapsuleButton
                key={id}
                variant="Plain"
                disabled={id === "delete"}
                onClick={() => {
                  performMenuAction(id);
                }}
              >
                {t(`taskFrames.menu.${id}`)}
              </CapsuleButton>
            ))}
          </fieldset>
        )}
        {actionNote !== "" && (
          <InlineAlert tone="Info" title={actionNote} body={t("designPreview.sample")} />
        )}
        {menuDialog !== undefined && (
          <ModalShell
            open
            size="520"
            title={t(`taskFrames.menu.${menuDialog}`)}
            closeLabel={t("common.close")}
            onOpenChange={(open) => {
              if (!open) setMenuDialog(undefined);
            }}
            secondaryAction={{
              label: t("common.cancel"),
              onClick: () => {
                setMenuDialog(undefined);
              },
            }}
            primaryAction={{
              label: t(menuDialog === "editor" ? "taskFrames.menu.copy" : "common.save"),
              onClick: saveMenuDialog,
            }}
          >
            {menuDialog === "editor" ? (
              <InlineAlert
                tone="Info"
                title={t("taskFrames.editorPreview")}
                body={<bdi>agent/ajr-142</bdi>}
              />
            ) : (
              <label className="dw-select-field">
                <span>
                  {t(menuDialog === "agent" ? "taskFrames.agent" : "workPreview.provider")}
                </span>
                <select
                  value={selection}
                  onChange={(event) => {
                    setSelection(event.currentTarget.value);
                  }}
                >
                  {(menuDialog === "agent"
                    ? ["builder", "reviewer", "qa"]
                    : ["Claude", "Codex", "Gemini"]
                  ).map((id) => (
                    <option key={id} value={id}>
                      {menuDialog === "agent" ? t(`management.role.${id}`) : id}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </ModalShell>
        )}
        <Tabs
          idPrefix={prefix}
          label={t("workPreview.taskDetails")}
          items={detailTabs.map((id) => ({
            id,
            label: t(`lifecycle.discussion.tab.${id}`),
            ...(id === "runs" || id === "discussion"
              ? { count: integer.format(id === "runs" ? 4 : 2) }
              : {}),
          }))}
          selected={tab}
          onSelect={setTab}
        />
        <div
          className="dw-review-section"
          role="tabpanel"
          id={`${prefix}-panel-${tab}`}
          aria-labelledby={`${prefix}-tab-${tab}`}
        >
          {tab === "overview" && (
            <>
              {phase === "question" ? (
                <form
                  className="dw-review-card dw-review-fields dw-task-question"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (answer.trim() === "") return;
                    setNextInstructions(answer.trim());
                    setAnswer("");
                    setProgress("running");
                  }}
                >
                  <Tag tone="warning">{t("planPreview.role.builder")}</Tag>
                  <p>{t("taskFrames.question")}</p>
                  <TextField
                    label={t("taskFrames.answer")}
                    placeholder={t("taskFrames.answerPlaceholder")}
                    value={answer}
                    onChange={(event) => {
                      setAnswer(event.currentTarget.value);
                    }}
                  />
                  <CapsuleButton type="submit" variant="Prominent" disabled={answer.trim() === ""}>
                    {t("taskFrames.sendAnswer")}
                  </CapsuleButton>
                </form>
              ) : (
                <TaskPhaseAlert phase={phase} paused={paused} provider={provider} />
              )}
              {phase === "failed" && (
                <TextArea
                  label={t("taskFrames.retryNote")}
                  placeholder={t("taskFrames.retryHint")}
                  helper={t("taskFrames.retryHelp")}
                  rows={3}
                  value={retry}
                  onChange={(event) => {
                    setRetry(event.currentTarget.value);
                  }}
                />
              )}
              {phase === "running" && nextInstructions !== "" && (
                <InlineAlert
                  tone="Info"
                  title={t("taskFrames.nextInstructions")}
                  body={<bdi>{nextInstructions}</bdi>}
                />
              )}
              <p className="dw-review-paragraph">{t("taskFrames.description")}</p>
              <div className="dw-review-list">
                <div className="dw-review-actions">
                  <h3 className="dw-type-body-m-strong dw-task-title">
                    {t("planPreview.criteria")}
                  </h3>
                  <span className="dw-type-caption">
                    {t("taskFrames.met", { done: fulfilled.length })}
                  </span>
                </div>
                {evidence.map((file, index) => (
                  <div key={file} className="dw-task-criterion">
                    <AcceptanceCriterion
                      label={t(`taskFrames.criterion.item${String(index + 1)}`)}
                      state={fulfilled.includes(index) ? "met" : "pending"}
                    />
                    <Tag
                      tone={fulfilled.includes(index) ? "success" : "neutral"}
                      mono={fulfilled.includes(index)}
                    >
                      {fulfilled.includes(index) ? file : t("taskFrames.notYet")}
                    </Tag>
                  </div>
                ))}
              </div>
              <h3 className="dw-type-body-m-strong dw-task-title">{t("taskFrames.details")}</h3>
              <SettingsGroup>
                <KeyValueRow
                  label={t("taskFrames.agent")}
                  value={
                    <>
                      {t(`management.role.${agent}`)} · <bdi>{provider}</bdi>
                    </>
                  }
                />
                <KeyValueRow label={t("taskFrames.branch")} value={<bdi>agent/ajr-142</bdi>} />
                <KeyValueRow label={t("taskFrames.change")} value={<bdi>#48</bdi>} />
                <KeyValueRow
                  label={t("taskFrames.dependencies")}
                  value={<bdi>AJR-139 → AJR-142 → AJR-153</bdi>}
                />
                <KeyValueRow label={t("planPreview.labels")} value={t("taskFrames.refundLabels")} />
                <KeyValueRow
                  label={t("taskFrames.usage")}
                  value={t("taskFrames.usageValue", { cost: "$1.84" })}
                />
              </SettingsGroup>
            </>
          )}
          {tab === "diff" && <RefundDiff />}
          {tab === "runs" && (
            <div className="dw-review-card dw-review-list">
              {(
                [
                  ["planner", "4", "$0.12"],
                  ["builder", "31", "$0.94"],
                  ["builder", "18", "$0.62"],
                  ["reviewer", "6", "$0.16"],
                ] as const
              ).map(([role, minutes, cost]) => (
                <CapsuleButton
                  key={minutes}
                  variant="Plain"
                  onClick={() => {
                    navigateWithinWorkflow("run");
                  }}
                >
                  <Tag tone="success">{t("workPreview.column.done")}</Tag>
                  {t(`taskFrames.role.${role}`)} · Claude ·{" "}
                  <bdi>
                    {minutes} · {cost}
                  </bdi>
                </CapsuleButton>
              ))}
              <p className="dw-type-caption dw-task-review">{t("taskFrames.runListHelp")}</p>
            </div>
          )}
          {tab === "activity" && (
            <ul className="dw-preview-rows dw-review-card">
              <TimelineEvent kind="Step" title={t("taskFrames.activity.plan")} time="13:20" />
              <TimelineEvent kind="Step" title={t("taskFrames.activity.assign")} time="13:24" />
              <TimelineEvent kind="Tool" title={t("taskFrames.activity.change")} time="13:58" />
              <TimelineEvent kind="Test" title={t("taskFrames.activity.evidence")} time="14:31" />
              <TimelineEvent
                kind="Step"
                title={t("taskFrames.activity.approval")}
                time="14:33"
                showLine={false}
              />
            </ul>
          )}
          {tab === "discussion" && <TaskDiscussion />}
        </div>
        {standalone && (
          <label className="dw-select-field">
            <span>{t("languagesPreview.scenario")}</span>
            <select
              value={phase}
              onChange={(event) => {
                const next = phases.find((value) => value === event.currentTarget.value);
                if (next !== undefined) {
                  setProgress(next);
                  setActionNote("");
                  setNextInstructions("");
                  setTab("overview");
                }
              }}
            >
              {phases.map((id) => (
                <option key={id} value={id}>
                  {t(`taskFrames.phase.${id}`)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </SideSheetShell>
  );
}
