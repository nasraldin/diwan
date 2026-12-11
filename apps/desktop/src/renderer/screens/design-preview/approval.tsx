import {
  ApprovalCard,
  CapsuleButton,
  DiffFileRow,
  DiffLine,
  Icon,
  InlineAlert,
  ModalShell,
  ReviewComment,
  Tag,
  TextField,
  Toast,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { HomePreview } from "./dashboard.js";

type ReviewState = "pending" | "approved" | "denied" | "rule" | "decided" | "expired";

const files = [
  {
    path: "src/booking/refund.ts",
    additions: 84,
    deletions: 12,
    oldLine: "return fullRefund(booking);",
    newLine: "return prorata(booking, booking.checkIn);",
  },
  {
    path: "src/booking/cancel.ts",
    additions: 41,
    deletions: 9,
    oldLine: 'return "pending";',
    newLine: 'return "cancelled";',
  },
  {
    path: "src/api/bookings.ts",
    additions: 25,
    deletions: 10,
    oldLine: "return booking;",
    newLine: "return { ...booking, refund };",
  },
  {
    path: "db/migrations/0042_cancelled.sql",
    additions: 18,
    deletions: 0,
    oldLine: "",
    newLine: "ALTER TABLE bookings ADD COLUMN cancelled_at timestamptz;",
  },
  {
    path: "test/refund_partial_spec.ts",
    additions: 12,
    deletions: 1,
    oldLine: "expect(amount).toBe(0);",
    newLine: "expect(amount).toBe(expectedRefund);",
  },
  {
    path: "docs/refunds.md",
    additions: 4,
    deletions: 0,
    oldLine: "",
    newLine: "Partial cancellations use the check-in date.",
  },
] as const;

const evidence = [
  { icon: "Check", key: "approvalPreview.ci" },
  { icon: "Check", key: "approvalPreview.reviewEvidence" },
  { icon: "Check", key: "approvalPreview.criteria" },
  { icon: "File Code", key: "approvalPreview.diff" },
  { icon: "Usage", key: "approvalPreview.cost" },
] as const;

export function ApprovalPreview({
  denyInitially = false,
}: Readonly<{ denyInitially?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<ReviewState>("pending");
  const [open, setOpen] = useState(true);
  const [reviewCount, setReviewCount] = useState(0);
  const [denyOnOpen, setDenyOnOpen] = useState(denyInitially);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [toast, setToast] = useState(false);
  const [selected, setSelected] = useState(0);
  const [ruleScope, setRuleScope] = useState("project");
  const [maxLines, setMaxLines] = useState("50");
  const [labels, setLabels] = useState("docs");
  const file = files[selected] ?? files[0];
  const pending = state === "pending";
  const settledStatus = state === "expired" ? "expired" : "decided";

  function replay(next: ReviewState, deny = false): void {
    setState(next);
    setDenyOnOpen(deny);
    setReviewCount(reviewCount + 1);
    setSelected(0);
    setOpen(true);
    setToast(false);
  }

  function finish(next: ReviewState): void {
    setState(next);
    setRuleOpen(false);
    setOpen(false);
    setToast(true);
  }

  return (
    <div className="dw-review-section">
      <HomePreview
        backdrop
        reviewResolved={state !== "pending"}
        onDeny={() => {
          replay("pending", true);
        }}
        onReview={() => {
          replay("pending");
        }}
      />
      <div className="dw-review-actions">
        <CapsuleButton
          variant="Prominent"
          onClick={() => {
            replay("pending");
          }}
        >
          {t("approvalPreview.review")}
        </CapsuleButton>
        <CapsuleButton
          onClick={() => {
            replay("decided");
          }}
        >
          {t("approvalPreview.decided")}
        </CapsuleButton>
        <CapsuleButton
          onClick={() => {
            replay("expired");
          }}
        >
          {t("approvalPreview.expired")}
        </CapsuleButton>
      </div>
      {toast && (state === "approved" || state === "denied" || state === "rule") && (
        <Toast
          className="dw-approval-preview-toast"
          message={
            state === "approved"
              ? t("approvalFrames.merged", { branch: "main" })
              : t(`approvalPreview.result.${state}`)
          }
          dismissLabel={t("common.close")}
          onDismiss={() => {
            setToast(false);
          }}
        />
      )}
      <ModalShell
        open={open}
        onOpenChange={setOpen}
        title={t("approvalPreview.modalTitle")}
        closeLabel={t("common.close")}
        showHeaderDivider
        size="1120"
      >
        <div className="dw-approval-preview-grid">
          <ApprovalCard
            key={`${state}-${String(reviewCount)}`}
            initiallyDenying={denyOnOpen}
            title={t("approvalPreview.subject")}
            reason={t("approvalPreview.context")}
            status={pending ? "pending" : settledStatus}
            statusLabel={t("approvalPreview.risk")}
            statusTone="danger"
            highRisk
            approveOnceLabel={t("approvalPreview.approve")}
            alwaysAllowLabel={t("approvalPreview.always")}
            denyLabel={t("approvalPreview.deny")}
            denySubmitLabel={t("approvalPreview.denySubmit")}
            denyPlaceholder={t("approvalPreview.reason")}
            cancelDenyLabel={t("common.cancel")}
            denyNoteRequired
            multilineDenyNote
            {...(pending
              ? {
                  onApproveOnce: () => {
                    finish("approved");
                  },
                  onAlwaysAllow: () => {
                    setRuleOpen(true);
                  },
                  onDeny: () => {
                    finish("denied");
                  },
                }
              : {})}
          >
            <div className="dw-review-details">
              <p className="dw-type-body-s">
                <bdi className="dw-type-mono-s" dir="ltr">
                  git.merge · main
                </bdi>
                {" · "}
                <bdi>{t("mode.ask")}</bdi> · <bdi>{t("approvalPreview.workspace")}</bdi>
              </p>
            </div>
            <ul className="dw-approval-preview-evidence">
              {evidence.map(({ icon, key }) => (
                <li key={key}>
                  <Icon name={icon} size={14} /> {t(key)}
                </li>
              ))}
            </ul>
            {state === "decided" && (
              <p className="dw-approval-review-state">
                <Icon name="Check" size={14} />
                {t("approvalPreview.decidedLead")}
              </p>
            )}
            {state === "expired" && (
              <InlineAlert tone="Info" title={t("approvalPreview.expiredLead")} />
            )}
          </ApprovalCard>
          <div className="dw-review-list">
            <div className="dw-review-actions">
              <h3 className="dw-type-body-m-strong dw-task-title">{t("approvalPreview.files")}</h3>
              <bdi className="dw-type-caption dw-text-secondary">+184 −32</bdi>
            </div>
            <div className="dw-review-card dw-review-list">
              {files.map((entry, index) => (
                <DiffFileRow
                  {...entry}
                  key={entry.path}
                  selected={selected === index}
                  onSelect={() => {
                    setSelected(index);
                  }}
                />
              ))}
            </div>
            <div className="dw-approval-preview-diff">
              <DiffLine
                kind="context"
                oldLine={126}
                newLine={126}
                content="export function refundFor(booking) {"
              />
              {file.oldLine.length > 0 && (
                <DiffLine kind="del" oldLine={127} content={file.oldLine} />
              )}
              <DiffLine kind="add" newLine={127} content={file.newLine} />
              {selected === 0 && (
                <>
                  <DiffLine
                    kind="add"
                    newLine={128}
                    content="if (isNoShow(booking)) return zero();"
                  />
                  <ReviewComment
                    author={t("approvalPreview.reviewer")}
                    timestamp={t("approvalPreview.line")}
                    body={t("approvalPreview.comment")}
                    resolved
                  />
                </>
              )}
              <DiffLine kind="context" oldLine={128} newLine={129} content="}" />
            </div>
          </div>
        </div>
      </ModalShell>
      <ModalShell
        open={ruleOpen}
        onOpenChange={setRuleOpen}
        title={t("approvalPreview.ruleTitle")}
        subtitle={t("approvalPreview.ruleLead")}
        size="568"
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setRuleOpen(false);
          },
        }}
        primaryAction={{
          label: t("approvalPreview.saveRule"),
          disabled: Number(maxLines) <= 0 || Number(maxLines) > 10000,
          onClick: () => {
            finish("rule");
          },
        }}
      >
        <div className="dw-review-fields">
          <label className="dw-select-field">
            <span className="dw-type-body-s-strong">{t("approvalPreview.scope")}</span>
            <select
              value={ruleScope}
              onChange={(event) => {
                setRuleScope(event.currentTarget.value);
              }}
            >
              <option value="project">{t("approvalPreview.project")}</option>
              <option value="workspace">{t("approvalPreview.workspace")}</option>
            </select>
          </label>
          <div className="dw-review-details">
            <div className="dw-review-actions">
              <bdi className="dw-type-mono-s">git.merge</bdi>
              <Tag tone="success">{t("mode.auto")}</Tag>
            </div>
            <TextField
              label={t("planPreview.labels")}
              dir="ltr"
              value={labels}
              onChange={(event) => {
                setLabels(event.currentTarget.value);
              }}
            />
            <TextField
              label={t("approvalPreview.maxLines")}
              type="number"
              min={1}
              max={10000}
              value={maxLines}
              onChange={(event) => {
                setMaxLines(event.currentTarget.value);
              }}
            />
          </div>
          <InlineAlert
            tone="Info"
            title={t("approvalPreview.dryRun", {
              count:
                labels.trim() === "docs"
                  ? [12, 34, 49, 75].filter((lines) => lines < Number(maxLines)).length
                  : 0,
            })}
          />
        </div>
      </ModalShell>
    </div>
  );
}
