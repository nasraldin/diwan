import { type KeyboardEventHandler, type ReactNode, useRef, useState } from "react";

import { AgentChip } from "./agent-chip.js";
import { Avatar, type AvatarProvider } from "./avatar.js";
import { CapsuleButton } from "./capsule-button.js";
import { cx } from "./cx.js";
import { GlassIconButton } from "./glass-icon-button.js";
import { horizontalTabIndex } from "./horizontal-tab-index.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { Divider, Tag, type TagTone } from "./primitives.js";
import { Progress } from "./progress.js";
import { TextArea } from "./text-field.js";

export type TaskCardState =
  | "running"
  | "needs-you"
  | "in-review"
  | "queued"
  | "done"
  | "failed"
  | "blocked"
  | "not-ready"
  | "handoff";

export interface TaskCardProps {
  taskKey: string;
  title: string;
  state: TaskCardState;
  stateLabel: string;
  agentName?: string;
  agentRole?: string;
  agentProvider?: AvatarProvider;
  progress?: number;
  tags?: readonly string[];
  question?: string;
  onAnswer?: () => void;
  answerLabel?: string;
  meta?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * *Task Card* (library 10:186): board & workspace card showing key, title, status,
 * active agent and inline question when Needs you.
 */
export function TaskCard({
  taskKey,
  title,
  state,
  stateLabel,
  agentName,
  agentRole,
  agentProvider = "Claude",
  progress,
  tags,
  question,
  onAnswer,
  answerLabel,
  meta,
  onClick,
  className,
}: Readonly<TaskCardProps>): React.JSX.Element {
  return (
    <article className={cx("dw-task-card", className)} data-state={state}>
      <div className="dw-task-card__top">
        <span className="dw-task-card__dot" data-state={state} aria-hidden="true" />
        <span className="dw-task-card__key dw-mono dw-ltr">{taskKey}</span>
        <span className="dw-task-card__spacer" />
        <Tag tone={stateTone(state)}>{stateLabel}</Tag>
      </div>
      <h4 className="dw-task-card__title">
        {onClick === undefined ? (
          title
        ) : (
          <button type="button" className="dw-card-open" onClick={onClick}>
            {title}
          </button>
        )}
      </h4>
      {progress !== undefined && <Progress value={progress} />}
      {question && (
        <div className="dw-task-card__question">
          <p>{question}</p>
          {onAnswer && answerLabel && (
            <CapsuleButton variant="Glass" size="MD" onClick={onAnswer}>
              {answerLabel}
            </CapsuleButton>
          )}
        </div>
      )}
      <div className="dw-task-card__foot">
        {agentName && (
          <AgentChip
            provider={agentProvider}
            agentName={agentName}
            {...(agentRole !== undefined ? { role: agentRole } : {})}
          />
        )}
        {tags?.map((t) => (
          <Tag key={t} tone="neutral">
            {t}
          </Tag>
        ))}
        {meta && <span className="dw-task-card__meta dw-mono dw-ltr">{meta}</span>}
      </div>
    </article>
  );
}

function stateTone(state: TaskCardState): TagTone {
  switch (state) {
    case "running":
      return "running";
    case "needs-you":
      return "warning";
    case "in-review":
    case "handoff":
      return "review";
    case "done":
      return "success";
    case "failed":
    case "blocked":
      return "danger";
    case "queued":
    case "not-ready":
    default:
      return "neutral";
  }
}

export interface TaskCardCompactProps {
  taskKey: string;
  title: string;
  state: "running" | "needs-you" | "done" | "failed";
  provider?: AvatarProvider;
  onClick?: () => void;
  className?: string;
}

/** *Task Card Compact* (library 91:1329): 42 px row used in Home lists & DigestCard. */
export function TaskCardCompact({
  taskKey,
  title,
  state,
  provider = "Claude",
  onClick,
  className,
}: Readonly<TaskCardCompactProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-task-compact", className)}
      data-state={state}
      onClick={onClick}
    >
      <span className="dw-task-card__dot" data-state={state} aria-hidden="true" />
      <span className="dw-task-card__key dw-mono dw-ltr">{taskKey}</span>
      <span className="dw-task-compact__title">{title}</span>
      <Avatar provider={provider} size="SM" />
    </button>
  );
}

export interface ApprovalCardProps {
  title: string;
  reason: string;
  evidence?: string;
  /** Structured evidence and policy context shown between the header and the actions. */
  children?: React.ReactNode;
  status: "pending" | "decided" | "expired";
  statusLabel: string;
  highRisk?: boolean;
  statusTone?: TagTone;
  approveOnceLabel?: string;
  alwaysAllowLabel?: string;
  denyLabel?: string;
  denySubmitLabel?: string;
  onApproveOnce?: () => void;
  onAlwaysAllow?: () => void;
  onDeny?: (note?: string) => void;
  denyPlaceholder?: string;
  denyNoteRequired?: boolean;
  multilineDenyNote?: boolean;
  initiallyDenying?: boolean;
  cancelDenyLabel?: string;
  className?: string;
}

/**
 * *Approval Card* (library 15:874): standardized Ask decision surface showing what,
 * why it needs you, mono evidence and three consistent choices.
 */
export function ApprovalCard({
  title,
  reason,
  evidence,
  children,
  status,
  statusLabel,
  highRisk,
  statusTone,
  approveOnceLabel = "Approve once",
  alwaysAllowLabel = "Always allow here",
  denyLabel = "Deny",
  denySubmitLabel = denyLabel,
  onApproveOnce,
  onAlwaysAllow,
  onDeny,
  denyPlaceholder = "Reason (optional)",
  denyNoteRequired = false,
  multilineDenyNote = false,
  initiallyDenying = false,
  cancelDenyLabel,
  className,
}: Readonly<ApprovalCardProps>): React.JSX.Element {
  const [denyMode, setDenyMode] = useState(initiallyDenying);
  const [note, setNote] = useState("");
  const pendingTone = highRisk ? "danger" : "warning";
  const completedTone = status === "decided" ? "success" : "neutral";
  const tone = status === "pending" ? pendingTone : completedTone;

  return (
    <article className={cx("dw-approval-card", className)} data-status={status}>
      <div className="dw-approval-card__head">
        <span className="dw-approval-card__icon" aria-hidden="true">
          <Icon name="Shield" size={18} />
        </span>
        <div className="dw-approval-card__titles">
          <h4 className="dw-approval-card__title">{title}</h4>
          <p className="dw-approval-card__reason">{reason}</p>
        </div>
        <Tag tone={statusTone ?? tone}>{statusLabel}</Tag>
      </div>
      {evidence && <pre className="dw-approval-card__evidence dw-mono dw-ltr">{evidence}</pre>}
      {children}
      {status === "pending" && (
        <>
          {denyMode && onDeny && (
            <div className="dw-approval-card__deny-row">
              {multilineDenyNote ? (
                <TextArea
                  label={denyPlaceholder}
                  rows={2}
                  value={note}
                  placeholder={denyPlaceholder}
                  required={denyNoteRequired}
                  dir="auto"
                  onChange={(event) => {
                    setNote(event.currentTarget.value);
                  }}
                />
              ) : (
                <input
                  type="text"
                  className="dw-approval-card__note"
                  value={note}
                  placeholder={denyPlaceholder}
                  aria-label={denyPlaceholder}
                  required={denyNoteRequired}
                  dir="auto"
                  onChange={(e) => {
                    setNote(e.currentTarget.value);
                  }}
                />
              )}
            </div>
          )}
          <div className="dw-approval-card__actions" data-denying={denyMode || undefined}>
            {denyMode && cancelDenyLabel && (
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setDenyMode(false);
                }}
              >
                {cancelDenyLabel}
              </CapsuleButton>
            )}
            {onDeny && (
              <CapsuleButton
                variant={denyMode ? "Prominent" : "Plain"}
                size="MD"
                disabled={denyMode && denyNoteRequired && note.trim() === ""}
                onClick={() => {
                  if (!denyMode) {
                    setDenyMode(true);
                  } else {
                    onDeny(note.trim() || undefined);
                  }
                }}
              >
                {denyMode ? denySubmitLabel : denyLabel}
              </CapsuleButton>
            )}
            {!denyMode && onAlwaysAllow && (
              <CapsuleButton variant="Glass" size="MD" onClick={onAlwaysAllow}>
                {alwaysAllowLabel}
              </CapsuleButton>
            )}
            {!denyMode && onApproveOnce && (
              <CapsuleButton variant="Prominent" size="MD" onClick={onApproveOnce}>
                {approveOnceLabel}
              </CapsuleButton>
            )}
          </div>
        </>
      )}
    </article>
  );
}

export interface NotificationItemProps {
  severity: "critical" | "needs-you" | "update" | "info";
  title: string;
  body: string;
  timestamp: string;
  read?: boolean;
  onSelect?: () => void;
  onArchive?: () => void;
  archiveLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
  onActionKeyDown?: KeyboardEventHandler<HTMLButtonElement> | undefined;
  className?: string;
}

/** *Notification Item* (library 11:122): inbox notification card with unread state & severity cue. */
export function NotificationItem({
  severity,
  title,
  body,
  timestamp,
  read = false,
  onSelect,
  onArchive,
  archiveLabel = "Archive",
  actionLabel,
  onAction,
  onActionKeyDown,
  className,
}: Readonly<NotificationItemProps>): React.JSX.Element {
  return (
    <article
      className={cx("dw-notification-item", className)}
      data-severity={severity}
      data-read={read ? "true" : "false"}
    >
      <span className="dw-notification-item__dot" aria-hidden="true" />
      <div className="dw-notification-item__body">
        <div className="dw-notification-item__head">
          <h4 className="dw-notification-item__title">
            {onSelect === undefined ? (
              title
            ) : (
              <button type="button" className="dw-card-open" onClick={onSelect}>
                {title}
              </button>
            )}
          </h4>
          <span className="dw-notification-item__time dw-mono dw-ltr">{timestamp}</span>
        </div>
        <p className="dw-notification-item__desc">{body}</p>
        {(actionLabel ?? onArchive) && (
          <div className="dw-notification-item__actions">
            {onAction && actionLabel && (
              <CapsuleButton
                variant="Glass"
                size="MD"
                onClick={onAction}
                onKeyDown={onActionKeyDown}
              >
                {actionLabel}
              </CapsuleButton>
            )}
            {onArchive && (
              <GlassIconButton icon="Archive" size="SM" label={archiveLabel} onClick={onArchive} />
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export interface DigestCardProps {
  summary: string;
  byline?: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
  className?: string;
}

/** *Digest Card* (library 737:10504): Home summary card ("Since you last looked"). */
export function DigestCard({
  summary,
  byline,
  actionLabel,
  onAction,
  children,
  className,
}: Readonly<DigestCardProps>): React.JSX.Element {
  return (
    <section className={cx("dw-digest-card", className)}>
      <div className="dw-digest-card__head">
        <div className="dw-digest-card__copy">
          <p className="dw-digest-card__summary">{summary}</p>
          {byline && <p className="dw-digest-card__byline">{byline}</p>}
        </div>
        {onAction && actionLabel && (
          <CapsuleButton variant="Glass" size="MD" onClick={onAction}>
            {actionLabel}
          </CapsuleButton>
        )}
      </div>
      {children && <div className="dw-digest-card__rows">{children}</div>}
    </section>
  );
}

export interface LibraryItemProps {
  name: string;
  details: string;
  previewUrl?: string;
  icon?: IconName;
  favourite?: boolean;
  onOpen?: () => void;
  onMore?: () => void;
  moreLabel?: string;
  className?: string;
}

/** *Library Item* (library 332:42575): 266 px artifact card in the Library grid. */
export function LibraryItem({
  name,
  details,
  previewUrl,
  icon = "File Code",
  favourite = false,
  onOpen,
  onMore,
  moreLabel = "More",
  className,
}: Readonly<LibraryItemProps>): React.JSX.Element {
  return (
    <article className={cx("dw-library-item", className)}>
      {onOpen && (
        <button
          className="dw-library-item__open"
          type="button"
          aria-label={name}
          onClick={onOpen}
        />
      )}
      <div className="dw-library-item__preview">
        {previewUrl ? (
          <img src={previewUrl} alt="" className="dw-library-item__img" />
        ) : (
          <Icon name={icon} size={28} />
        )}
        {favourite && (
          <span className="dw-library-item__fav" aria-hidden="true">
            <Icon name="Star" size={16} />
          </span>
        )}
        {onMore && (
          <GlassIconButton
            icon="More"
            size="SM"
            label={moreLabel}
            className="dw-library-item__more"
            onClick={(e) => {
              e.stopPropagation();
              onMore();
            }}
          />
        )}
      </div>
      <div className="dw-library-item__text">
        <p className="dw-library-item__name">{name}</p>
        <p className="dw-library-item__details">{details}</p>
      </div>
    </article>
  );
}

export interface DisclosureRowProps {
  label: string;
  summary?: string;
  defaultOpen?: boolean;
  grouped?: boolean;
  children: ReactNode;
  className?: string;
}

/** *Disclosure Row* (library 116:47): accessible native `<details>` expandable row. */
export function DisclosureRow({
  label,
  summary,
  defaultOpen = false,
  grouped = false,
  children,
  className,
}: Readonly<DisclosureRowProps>): React.JSX.Element {
  return (
    <details
      className={cx("dw-disclosure", className)}
      open={defaultOpen}
      data-grouped={grouped ? "true" : undefined}
    >
      <summary className="dw-disclosure__summary">
        <span className="dw-disclosure__chevron" aria-hidden="true">
          <Icon name="Chevron Right" size={16} className="dw-rtl-flip" />
        </span>
        <span className="dw-disclosure__label">{label}</span>
        {summary && <span className="dw-disclosure__meta">{summary}</span>}
      </summary>
      <div className="dw-disclosure__content">{children}</div>
    </details>
  );
}

export interface AttachmentChipProps {
  kind: "task" | "file" | "screenshot";
  label: string;
  onRemove?: () => void;
  removeLabel?: string;
  onClick?: () => void;
  className?: string;
}

/** *Attachment Chip* (library 116:137): compact Task / File / Screenshot attachment chip. */
export function AttachmentChip({
  kind,
  label,
  onRemove,
  removeLabel = "Remove",
  onClick,
  className,
}: Readonly<AttachmentChipProps>): React.JSX.Element {
  const icon: IconName = ({ task: "Board", screenshot: "Eye", file: "File Code" } as const)[kind];
  return (
    <span className={cx("dw-attachment-chip", className)}>
      <button type="button" className="dw-attachment-chip__main" onClick={onClick}>
        <Icon name={icon} size={14} />
        <span className={kind === "task" ? "dw-mono dw-ltr" : undefined}>{label}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          className="dw-attachment-chip__remove"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <Icon name="Close" size={12} />
        </button>
      )}
    </span>
  );
}

export interface DeviceSessionRowProps {
  name: string;
  detail: string;
  kind?: "desktop" | "mobile" | "web";
  current?: boolean;
  currentLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/** *Device Session Row* (library 116:156): active device row in Security & Keys / Devices. */
export function DeviceSessionRow({
  name,
  detail,
  kind = "desktop",
  current = false,
  currentLabel = "This device",
  actionLabel,
  onAction,
  className,
}: Readonly<DeviceSessionRowProps>): React.JSX.Element {
  const icon: IconName = ({ mobile: "Phone", web: "Globe", desktop: "Laptop" } as const)[kind];
  return (
    <div className={cx("dw-session-row", className)}>
      <span className="dw-session-row__icon" aria-hidden="true">
        <Icon name={icon} size={18} />
      </span>
      <div className="dw-session-row__text">
        <div className="dw-session-row__head">
          <span className="dw-session-row__name">{name}</span>
          {current && <Tag tone="success">{currentLabel}</Tag>}
        </div>
        <p className="dw-session-row__detail">{detail}</p>
      </div>
      {onAction && actionLabel && (
        <CapsuleButton variant="Glass" size="MD" onClick={onAction}>
          {actionLabel}
        </CapsuleButton>
      )}
    </div>
  );
}

export interface RegistryItemProps {
  kind: "skill" | "pack" | "connector";
  name: string;
  description: string;
  meta?: string;
  enabled?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/** *Registry Item* (library 116:208): skill, language pack or connector card row. */
export function RegistryItem({
  kind,
  name,
  description,
  meta,
  enabled,
  actionLabel,
  onAction,
  className,
}: Readonly<RegistryItemProps>): React.JSX.Element {
  const icon: IconName = ({ connector: "Webhook", pack: "Globe", skill: "Flask" } as const)[kind];
  return (
    <div className={cx("dw-registry-item", className)}>
      <span className="dw-registry-item__icon" aria-hidden="true">
        <Icon name={icon} size={18} />
      </span>
      <div className="dw-registry-item__text">
        <div className="dw-registry-item__head">
          <span className="dw-registry-item__name">{name}</span>
          {enabled !== undefined && (
            <Tag tone={enabled ? "success" : "neutral"}>{enabled ? "On" : "Off"}</Tag>
          )}
        </div>
        <p className="dw-registry-item__desc">{description}</p>
        {meta && <p className="dw-registry-item__meta dw-mono dw-ltr">{meta}</p>}
      </div>
      {onAction && actionLabel && (
        <CapsuleButton variant="Glass" size="MD" onClick={onAction}>
          {actionLabel}
        </CapsuleButton>
      )}
    </div>
  );
}

export interface BudgetMeterProps {
  title: string;
  consumedAndLimit: string;
  percent: number;
  policyLabel?: string;
  remainingLabel?: string;
  remainingValue?: string;
  className?: string;
}

/** *Budget Meter* (library 116:225): project or workspace spending & limit progress meter. */
export function BudgetMeter({
  title,
  consumedAndLimit,
  percent,
  policyLabel,
  remainingLabel,
  remainingValue,
  className,
}: Readonly<BudgetMeterProps>): React.JSX.Element {
  return (
    <section className={cx("dw-budget-meter", className)}>
      <div className="dw-budget-meter__top">
        <span className="dw-budget-meter__title">{title}</span>
        {policyLabel && (
          <span className="dw-budget-meter__policy dw-mono dw-ltr">{policyLabel}</span>
        )}
      </div>
      <div className="dw-budget-meter__amounts">
        <span className="dw-mono dw-ltr">{consumedAndLimit}</span>
        {remainingLabel && remainingValue && (
          <span className="dw-budget-meter__remaining">
            {remainingLabel}:{" "}
            <bdi dir="ltr" className="dw-mono">
              {remainingValue}
            </bdi>
          </span>
        )}
      </div>
      <Progress value={percent} />
    </section>
  );
}

export interface LabelledMeterProps {
  label: string;
  value: string;
  percent: number;
  className?: string;
}

/** *Labelled Meter* (library 966:4400): System Processes / Resources usage bar. */
export function LabelledMeter({
  label,
  value,
  percent,
  className,
}: Readonly<LabelledMeterProps>): React.JSX.Element {
  return (
    <div className={cx("dw-labelled-meter", className)}>
      <div className="dw-labelled-meter__row">
        <span className="dw-labelled-meter__label">{label}</span>
        <span className="dw-labelled-meter__value dw-mono dw-ltr">{value}</span>
      </div>
      <Progress value={percent} />
    </div>
  );
}

export interface LicenceCardProps {
  name: string;
  edition: string;
  status: string;
  statusTone?: TagTone;
  ends?: string | undefined;
  unlocks: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

/** *Licence Card* (library 966:4445): Enterprise module licence card under System › Licences. */
export function LicenceCard({
  name,
  edition,
  status,
  statusTone = "success",
  ends,
  unlocks,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: Readonly<LicenceCardProps>): React.JSX.Element {
  return (
    <article className={cx("dw-licence-card", className)}>
      <div className="dw-licence-card__top">
        <Icon name="Shield" size={18} />
        <h4 className="dw-licence-card__name">{name}</h4>
        <Tag tone="neutral">{edition}</Tag>
        <span className="dw-task-card__spacer" />
        <Tag tone={statusTone}>{status}</Tag>
      </div>
      {ends !== undefined && <p className="dw-licence-card__line">{ends}</p>}
      <p className="dw-licence-card__line">{unlocks}</p>
      {(primaryActionLabel ?? secondaryActionLabel) && (
        <div className="dw-licence-card__actions">
          {primaryActionLabel && onPrimaryAction && (
            <CapsuleButton variant="Glass" size="MD" onClick={onPrimaryAction}>
              {primaryActionLabel}
            </CapsuleButton>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <CapsuleButton variant="Plain" size="MD" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </CapsuleButton>
          )}
        </div>
      )}
    </article>
  );
}

export interface ScopeLevelItem {
  readonly id: string;
  readonly label: string;
}

export interface ScopeSwitcherProps {
  scopes: readonly ScopeLevelItem[];
  activeId: string;
  label?: string;
  onSelect: (id: string) => void;
  className?: string;
}

/** *Scope Switcher* (library 88:1286): Global ▸ Workspace ▸ Project ▸ Agent policy hierarchy. */
export function ScopeSwitcher({
  scopes,
  activeId,
  label,
  onSelect,
  className,
}: Readonly<ScopeSwitcherProps>): React.JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown: KeyboardEventHandler<HTMLButtonElement> = (event) => {
    const tablist = list.current;
    if (tablist === null) return;
    const current = scopes.findIndex(({ id }) => id === activeId);
    const direction = getComputedStyle(tablist).direction;
    const next = horizontalTabIndex(event.key, current, scopes.length, direction);
    if (next === undefined) return;
    const target = scopes[next];
    if (target === undefined) return;
    event.preventDefault();
    onSelect(target.id);
    tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div
      ref={list}
      className={cx("dw-scope-switcher", className)}
      role="tablist"
      aria-label={label}
    >
      {scopes.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={activeId === s.id}
          tabIndex={activeId === s.id ? 0 : -1}
          onKeyDown={onKeyDown}
          className="dw-scope-switcher__item"
          onClick={() => {
            onSelect(s.id);
          }}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

export interface RuleRowProps {
  ruleName: string;
  detail: string;
  matches: boolean;
  matchLabel: string;
  onReset?: () => void;
  resetLabel?: string;
  className?: string;
}

/** *Rule Row* (library 88:1430): policy rule resolution trace row. */
export function RuleRow({
  ruleName,
  detail,
  matches,
  matchLabel,
  onReset,
  resetLabel,
  className,
}: Readonly<RuleRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-rule-row", className)} data-matches={matches ? "true" : undefined}>
      <div className="dw-rule-row__main">
        <span className="dw-rule-row__name dw-mono dw-ltr">{ruleName}</span>
        <Tag tone={matches ? "success" : "neutral"}>{matchLabel}</Tag>
      </div>
      <div className="dw-rule-row__foot">
        <span className="dw-rule-row__detail">{detail}</span>
        {onReset && resetLabel && (
          <button type="button" className="dw-rule-row__reset" onClick={onReset}>
            {resetLabel}
          </button>
        )}
      </div>
      <Divider />
    </div>
  );
}
