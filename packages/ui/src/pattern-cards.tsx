import { type SyntheticEvent, useId } from "react";

import { AssistantAvatar } from "./assistant-avatar.js";
import { CapsuleButton } from "./capsule-button.js";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { Tag, type TagTone } from "./primitives.js";
export interface QuestionCardProps {
  question: string;
  context?: string;
  state: "waiting" | "answered";
  answer?: string;
  draftAnswer?: string;
  onDraftChange?: (value: string) => void;
  onSubmitAnswer?: (value: string) => void;
  placeholder?: string;
  submitLabel?: string;
  answeredLabel?: string;
  className?: string;
}

/** *Question Card* (Figma `116:94`): agent question awaiting input or answered receipt. */
export function QuestionCard({
  question,
  context,
  state,
  answer,
  draftAnswer = "",
  onDraftChange,
  onSubmitAnswer,
  placeholder = "Type your answer…",
  submitLabel = "Answer",
  answeredLabel = "Answered",
  className,
}: Readonly<QuestionCardProps>): React.JSX.Element {
  const handleSubmit = (e: SyntheticEvent) => {
    e.preventDefault();
    const trimmed = draftAnswer.trim();
    if (trimmed !== "" && onSubmitAnswer) onSubmitAnswer(trimmed);
  };
  return (
    <div className={cx("dw-question-card", className)} data-state={state}>
      <div className="dw-question-card__head">
        <Icon name="Alert" size={16} />
        <h4 className="dw-question-card__title">{question}</h4>
        {state === "answered" && <Tag tone="success">{answeredLabel}</Tag>}
      </div>
      {context && <p className="dw-question-card__context">{context}</p>}
      {state === "waiting" && onSubmitAnswer && (
        <form className="dw-question-card__form" onSubmit={handleSubmit}>
          <input
            type="text"
            className="dw-question-card__input"
            value={draftAnswer}
            placeholder={placeholder}
            onChange={(e) => {
              onDraftChange?.(e.target.value);
            }}
          />
          <CapsuleButton type="submit" variant="Prominent" size="MD">
            {submitLabel}
          </CapsuleButton>
        </form>
      )}
      {state === "answered" && answer && <p className="dw-question-card__receipt">{answer}</p>}
    </div>
  );
}

export interface DeliveryRowProps {
  channel: string;
  statusLabel: string;
  statusTone?: TagTone;
  timestamp: string;
  error?: string;
  className?: string;
}

/** *Delivery Row* (Figma `116:167`): channel delivery trace for notifications. */
export function DeliveryRow({
  channel,
  statusLabel,
  statusTone = "neutral",
  timestamp,
  error,
  className,
}: Readonly<DeliveryRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-delivery-row", className)}>
      <div className="dw-delivery-row__top">
        <ChannelChip label={channel} />
        <Tag tone={statusTone}>{statusLabel}</Tag>
        <span className="dw-delivery-row__time dw-mono dw-ltr">{timestamp}</span>
      </div>
      {error && <p className="dw-delivery-row__error">{error}</p>}
    </div>
  );
}

export interface PolicyResolutionRowProps {
  state: "effective" | "inherited" | "ignored";
  scopeLabel: string;
  valueLabel: string;
  reason: string;
  className?: string;
}

/** *Policy Resolution Row* (Figma `116:250`): effective vs overridden scope trace row. */
export function PolicyResolutionRow({
  state,
  scopeLabel,
  valueLabel,
  reason,
  className,
}: Readonly<PolicyResolutionRowProps>): React.JSX.Element {
  const tone: TagTone = (
    { effective: "accent", inherited: "neutral", ignored: "warning" } as const
  )[state];
  return (
    <div className={cx("dw-policy-res-row", className)} data-state={state}>
      <Tag tone={tone}>{scopeLabel}</Tag>
      <span className="dw-policy-res-row__value">{valueLabel}</span>
      <span className="dw-policy-res-row__reason">{reason}</span>
    </div>
  );
}

export interface OverrideIndicatorProps {
  label: string;
  resetLabel?: string;
  onReset?: () => void;
  className?: string;
}

/** *Override Indicator* (Figma `88:1343`): scope override marker with optional revert action. */
export function OverrideIndicator({
  label,
  resetLabel = "Reset",
  onReset,
  className,
}: Readonly<OverrideIndicatorProps>): React.JSX.Element {
  return (
    <span className={cx("dw-override-ind", className)}>
      <span className="dw-override-ind__dot" aria-hidden="true" />
      <span>{label}</span>
      {onReset && (
        <button type="button" className="dw-override-ind__reset" onClick={onReset}>
          {resetLabel}
        </button>
      )}
    </span>
  );
}

export interface ChannelChipProps {
  label: string;
  icon?: IconName;
  className?: string;
}

/** *Channel Chip* (Figma `11:183`): delivery channel pill. */
export function ChannelChip({
  label,
  icon = "Message",
  className,
}: Readonly<ChannelChipProps>): React.JSX.Element {
  return (
    <span className={cx("dw-channel-chip", className)}>
      <Icon name={icon} size={13} />
      <span>{label}</span>
    </span>
  );
}

export interface ThreadCountProps {
  count: number;
  label: string;
  className?: string;
}

/** *Thread Count* (Figma `91:1495`): grouped notification/comment thread counter. */
export function ThreadCount({
  count,
  label,
  className,
}: Readonly<ThreadCountProps>): React.JSX.Element {
  return (
    <span className={cx("dw-thread-count", className)}>
      <Icon name="Message" size={13} />
      <span className="dw-mono dw-ltr">{count}</span>
      <span>{label}</span>
    </span>
  );
}

export interface AssistantHeaderProps {
  title: string;
  mode: "quick" | "deep" | "basic";
  modeLabels: { quick: string; deep: string; basic: string };
  providerLabel?: string;
  onModeChange?: (mode: "quick" | "deep") => void;
  className?: string;
}

/** *Assistant Header* (Figma `87:1003`): provider badge & quick/deep/basic switch. */
export function AssistantHeader({
  title,
  mode,
  modeLabels,
  providerLabel,
  onModeChange,
  className,
}: Readonly<AssistantHeaderProps>): React.JSX.Element {
  return (
    <div className={cx("dw-assistant-header", className)} data-mode={mode}>
      <AssistantAvatar size="SM" state={mode === "deep" ? "Thinking" : "Idle"} />
      <div className="dw-assistant-header__meta">
        <span className="dw-assistant-header__title">{title}</span>
        {providerLabel && <span className="dw-assistant-header__provider">{providerLabel}</span>}
      </div>
      {mode === "basic" ? (
        <Tag tone="neutral">{modeLabels.basic}</Tag>
      ) : (
        onModeChange && (
          <fieldset className="dw-assistant-header__modes">
            <legend className="dw-visually-hidden">{title}</legend>
            {(["quick", "deep"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className="dw-assistant-header__mode"
                aria-pressed={mode === m}
                data-active={mode === m ? "true" : undefined}
                onClick={() => {
                  onModeChange(m);
                }}
              >
                {modeLabels[m]}
              </button>
            ))}
          </fieldset>
        )
      )}
    </div>
  );
}

export interface ConfirmationCardProps {
  title: string;
  description: string;
  risk?: "normal" | "high";
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
}

/** *Confirmation Card* (Figma `87:1076`): assistant action confirmation card. */
export function ConfirmationCard({
  title,
  description,
  risk = "normal",
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  className,
}: Readonly<ConfirmationCardProps>): React.JSX.Element {
  return (
    <div className={cx("dw-confirm-card", className)} data-risk={risk}>
      <div className="dw-confirm-card__head">
        <Icon name={risk === "high" ? "Alert" : "Shield"} size={16} />
        <h4 className="dw-confirm-card__title">{title}</h4>
      </div>
      <p className="dw-confirm-card__desc">{description}</p>
      <div className="dw-confirm-card__actions">
        <CapsuleButton variant="Prominent" size="MD" onClick={onConfirm}>
          {confirmLabel}
        </CapsuleButton>
        <CapsuleButton variant="Glass" size="MD" onClick={onCancel}>
          {cancelLabel}
        </CapsuleButton>
      </div>
    </div>
  );
}

export interface SourceChipProps {
  kind: "task" | "run" | "usage";
  label: string;
  onClick?: () => void;
  className?: string;
}

/** *Source Chip* (Figma `87:1111`): inline citation chip on assistant replies. */
export function SourceChip({
  kind,
  label,
  onClick,
  className,
}: Readonly<SourceChipProps>): React.JSX.Element {
  const icon: IconName = ({ task: "Board", run: "Play", usage: "Usage" } as const)[kind];
  return (
    <button type="button" className={cx("dw-source-chip", className)} onClick={onClick}>
      <Icon name={icon} size={13} />
      <span className="dw-mono dw-ltr">{label}</span>
    </button>
  );
}

export interface AnsweredByProps {
  label: string;
  fallbackFrom?: string;
  className?: string;
}

/** *Answered By* (Figma `87:1134`): subtle model attribution & fallback notice line. */
export function AnsweredBy({
  label,
  fallbackFrom,
  className,
}: Readonly<AnsweredByProps>): React.JSX.Element {
  return (
    <p className={cx("dw-answered-by", className)}>
      <span>{label}</span>
      {fallbackFrom && <span className="dw-answered-by__fallback">({fallbackFrom})</span>}
    </p>
  );
}

export interface SuggestionChipProps {
  label: string;
  onClick: () => void;
  className?: string;
}

/** *Suggestion Chip* (Figma `87:1147`): clickable quick-prompt suggestion pill. */
export function SuggestionChip({
  label,
  onClick,
  className,
}: Readonly<SuggestionChipProps>): React.JSX.Element {
  return (
    <button type="button" className={cx("dw-suggestion-chip", className)} onClick={onClick}>
      <span>{label}</span>
    </button>
  );
}

export interface SetupProgressProps {
  title: string;
  completed: number;
  total: number;
  /** The line at the end, e.g. "2 of 6 · about 6 minutes left". */
  meta: string;
  className?: string;
}

/** *Setup Progress* (Figma `420:102719`): the setup title, how far it is, and a bar. */
export function SetupProgress({
  title,
  completed,
  total,
  meta,
  className,
}: Readonly<SetupProgressProps>): React.JSX.Element {
  const fraction = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;
  return (
    <div className={cx("dw-setup-progress", className)}>
      <div className="dw-setup-progress__top">
        <h2 className="dw-setup-progress__title">{title}</h2>
        <span className="dw-setup-progress__meta">{meta}</span>
      </div>
      <span className="dw-setup-progress__track" aria-hidden="true">
        <span
          className="dw-setup-progress__fill"
          style={{ inlineSize: `${String(fraction * 100)}%` }}
        />
      </span>
    </div>
  );
}

export type ChecklistItemState = "pending" | "active" | "done" | "locked";

export interface ChecklistItemProps {
  /** The number the active badge shows. */
  step: number;
  title: string;
  /** What the step is for or, once done, what it holds. */
  description?: string;
  state: ChecklistItemState;
  /** Open: the body shows below the header. */
  expanded?: boolean;
  /** Opens and closes the body; a locked item never opens. */
  onToggle?: (() => void) | undefined;
  /** "Change" once done, "Skip" on an optional step. */
  action?: { label: string; onClick: () => void } | undefined;
  /** Locked: the "Why?" pill and what its tooltip explains. */
  why?: { label: string; reason: string } | undefined;
  /** The inline form, shown while expanded. */
  children?: React.ReactNode | undefined;
  className?: string;
}

/**
 * *Checklist Item* (Figma `87:1319`): one setup step. The badge gives the state (the step number
 * while active, a clock while pending, a lock, a tick), the header opens the inline form, and a
 * locked step says what it waits for.
 */
export function ChecklistItem({
  step,
  title,
  description,
  state,
  expanded = false,
  onToggle,
  action,
  why,
  children,
  className,
}: Readonly<ChecklistItemProps>): React.JSX.Element {
  const id = useId();
  const locked = state === "locked";
  const open = expanded && !locked && children !== undefined;
  const icon: IconName = (
    { done: "Check", locked: "Lock", active: "Clock", pending: "Clock" } as const
  )[state];
  const header = (
    <>
      <span className="dw-checklist-item__badge" aria-hidden="true">
        {state === "active" ? (
          <span className="dw-ltr">{step}</span>
        ) : (
          <Icon name={icon} size={14} />
        )}
      </span>
      <span className="dw-checklist-item__text">
        <span className="dw-checklist-item__title">{title}</span>
        {description && <span className="dw-checklist-item__desc">{description}</span>}
      </span>
    </>
  );
  return (
    <div
      className={cx("dw-checklist-item", className)}
      data-state={state}
      data-expanded={open ? "true" : undefined}
    >
      <div className="dw-checklist-item__head">
        {onToggle !== undefined && !locked ? (
          <button
            type="button"
            className="dw-checklist-item__toggle"
            aria-expanded={open}
            aria-controls={open ? `${id}-body` : undefined}
            onClick={onToggle}
          >
            {header}
          </button>
        ) : (
          <span className="dw-checklist-item__toggle">{header}</span>
        )}
        {locked && why !== undefined && (
          <span className="dw-checklist-item__why">
            <button
              type="button"
              className="dw-checklist-item__pill"
              aria-describedby={`${id}-why`}
            >
              {why.label}
            </button>
            <span role="tooltip" id={`${id}-why`} className="dw-checklist-item__tooltip">
              {why.reason}
            </span>
          </span>
        )}
        {!locked && action !== undefined && (
          <button
            type="button"
            className={state === "done" ? "dw-checklist-item__pill" : "dw-checklist-item__skip"}
            onClick={action.onClick}
          >
            {action.label}
          </button>
        )}
        <span className="dw-checklist-item__chevron" aria-hidden="true">
          <Icon
            name={open ? "Chevron Down" : "Chevron Right"}
            size={14}
            className={open ? undefined : "dw-rtl-flip"}
          />
        </span>
      </div>
      {open && (
        <div className="dw-checklist-item__content" id={`${id}-body`}>
          {children}
        </div>
      )}
    </div>
  );
}

export interface ProvisioningStepProps {
  label: string;
  state: "pending" | "running" | "done" | "failed" | "skipped";
  detail?: string;
  className?: string;
}

/** *Provisioning Step* (Figma `87:1402`): repository setup/cloning step row. */
export function ProvisioningStep({
  label,
  state,
  detail,
  className,
}: Readonly<ProvisioningStepProps>): React.JSX.Element {
  const icon: IconName = (
    {
      done: "Check",
      failed: "Close",
      running: "Activity",
      pending: "Clock",
      skipped: "Clock",
    } as const
  )[state];
  return (
    <div className={cx("dw-prov-step", className)} data-state={state}>
      <span className="dw-prov-step__icon">
        <Icon name={icon} size={14} />
      </span>
      <span className="dw-prov-step__label">{label}</span>
      {detail && <span className="dw-prov-step__detail dw-mono dw-ltr">{detail}</span>}
    </div>
  );
}

export interface HealthPillProps {
  label: string;
  tone: "healthy" | "degraded" | "offline";
  className?: string;
}

/** *Health Pill* (Figma `87:1486`): runtime health pill. */
export function HealthPill({
  label,
  tone,
  className,
}: Readonly<HealthPillProps>): React.JSX.Element {
  return (
    <span className={cx("dw-health-pill", className)} data-tone={tone}>
      <span className="dw-health-pill__dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export interface HelpCardProps {
  title: string;
  body: string;
  icon?: IconName;
  badge?: string;
  metric?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/** *Help Card* (Figma `87:1503`): a short explanation on an accent tint, with an optional link. */
export function HelpCard({
  title,
  body,
  icon = "Question",
  badge,
  metric,
  actionLabel,
  onAction,
  className,
}: Readonly<HelpCardProps>): React.JSX.Element {
  return (
    <div className={cx("dw-help-card", className)}>
      <Icon name={icon} size={18} />
      <div className="dw-help-card__head">
        <h4 className="dw-help-card__title">{title}</h4>
        {badge && <Tag tone="accent">{badge}</Tag>}
        {metric && <span className="dw-help-card__metric dw-mono dw-ltr">{metric}</span>}
      </div>
      <p className="dw-help-card__body">{body}</p>
      {actionLabel && onAction && (
        <button type="button" className="dw-help-card__action" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface RepoRowProps {
  name: string;
  remoteUrl: string;
  defaultBranch?: string;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
}

/** *Repo Row* (Figma `87:1546`): connectable repository option row. */
export function RepoRow({
  name,
  remoteUrl,
  defaultBranch,
  selected = false,
  onSelect,
  className,
}: Readonly<RepoRowProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-repo-row", className)}
      aria-pressed={selected}
      data-selected={selected ? "true" : undefined}
      onClick={onSelect}
    >
      <Icon name="Branch" size={16} />
      <div className="dw-repo-row__body">
        <span className="dw-repo-row__name">{name}</span>
        <span className="dw-repo-row__url dw-mono dw-ltr">{remoteUrl}</span>
      </div>
      {defaultBranch && (
        <Tag tone="neutral" mono>
          {defaultBranch}
        </Tag>
      )}
    </button>
  );
}

export interface TemplateTileProps {
  title: string;
  description: string;
  icon?: IconName;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
}

/** *Template Tile* (Figma `87:1575`): project starter template card. */
export function TemplateTile({
  title,
  description,
  icon = "Package",
  selected = false,
  onSelect,
  className,
}: Readonly<TemplateTileProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-template-tile", className)}
      aria-pressed={selected}
      data-selected={selected ? "true" : undefined}
      onClick={onSelect}
    >
      <Icon name={icon} size={18} />
      <span className="dw-template-tile__title">{title}</span>
      <span className="dw-template-tile__desc">{description}</span>
    </button>
  );
}

export interface ProjectCardProps {
  name: string;
  projectKey?: string;
  pathOrRepo: string;
  health?: { label: string; tone: "healthy" | "degraded" | "offline" };
  activeRunsCount?: number;
  onOpen?: () => void;
  className?: string;
}

/** *Project Card* (Figma `87:1461`): workspace project summary card. */
export function ProjectCard({
  name,
  projectKey,
  pathOrRepo,
  health,
  activeRunsCount,
  onOpen,
  className,
}: Readonly<ProjectCardProps>): React.JSX.Element {
  return (
    <div className={cx("dw-project-card", className)}>
      <div className="dw-project-card__head">
        <h4 className="dw-project-card__name">{name}</h4>
        {projectKey && (
          <Tag tone="neutral" mono>
            {projectKey}
          </Tag>
        )}
        <span className="dw-project-card__spacer" />
        {health && <HealthPill label={health.label} tone={health.tone} />}
      </div>
      <p className="dw-project-card__path dw-mono dw-ltr">{pathOrRepo}</p>
      <div className="dw-project-card__foot">
        {activeRunsCount !== undefined && (
          <span className="dw-project-card__runs dw-mono dw-ltr">{activeRunsCount}</span>
        )}
        {onOpen && (
          <CapsuleButton variant="Glass" size="MD" onClick={onOpen}>
            <Icon name="Arrow Right" size={14} />
          </CapsuleButton>
        )}
      </div>
    </div>
  );
}
