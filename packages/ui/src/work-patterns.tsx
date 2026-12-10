import { CapsuleButton } from "./capsule-button.js";
import { cx } from "./cx.js";
import { Avatar, type AvatarProvider } from "./avatar.js";
import { Icon } from "./icon.js";
import { Checkbox } from "./checkbox.js";
import { Tag, type TagTone } from "./primitives.js";
import type { TaskCardState } from "./product-cards.js";
import type { ActionMode } from "./mode-menu.js";

export interface ColumnHeaderProps {
  title: string;
  count?: number;
  capacity?: number;
  state?: "normal" | "wip-exceeded" | "awaiting-you";
  wipLabel?: string;
  onCollapse?: () => void;
  collapseLabel?: string;
  className?: string;
}

/** *Column Header* (Figma `85:940`): Kanban board column heading with count & state highlight. */
export function ColumnHeader({
  title,
  count,
  capacity,
  state = "normal",
  wipLabel,
  onCollapse,
  collapseLabel = "Collapse column",
  className,
}: Readonly<ColumnHeaderProps>): React.JSX.Element {
  return (
    <div className={cx("dw-col-header", className)} data-state={state}>
      <span className="dw-col-header__dot" aria-hidden="true" />
      <span className="dw-col-header__title">{title}</span>
      {count !== undefined && (
        <span className="dw-col-header__count dw-mono dw-ltr">
          {count}
          {capacity !== undefined ? `/${String(capacity)}` : ""}
        </span>
      )}
      {wipLabel && state === "wip-exceeded" && <Tag tone="danger">{wipLabel}</Tag>}
      <span className="dw-col-header__spacer" />
      {onCollapse && (
        <button
          type="button"
          className="dw-col-header__collapse"
          aria-label={collapseLabel}
          onClick={onCollapse}
        >
          <Icon name="Sidebar" size={14} />
        </button>
      )}
    </div>
  );
}

export interface ColumnRailProps {
  title: string;
  count?: number;
  dropTarget?: boolean;
  onExpand: () => void;
  className?: string;
}

/** *Column Rail* (Figma `403:4865`): 44 px collapsed Kanban column strip. */
export function ColumnRail({
  title,
  count,
  dropTarget = false,
  onExpand,
  className,
}: Readonly<ColumnRailProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-col-rail", className)}
      data-drop-target={dropTarget ? "true" : undefined}
      onClick={onExpand}
      aria-label={title}
    >
      {count !== undefined && <span className="dw-col-rail__count dw-mono dw-ltr">{count}</span>}
      <span className="dw-col-rail__title">{title}</span>
    </button>
  );
}

export interface DispatcherStripProps {
  summary: string;
  details?: string;
  count?: number;
  expanded?: boolean;
  onToggle?: () => void;
  toggleLabel?: string;
  className?: string;
}

/** *Dispatcher Strip* (Figma `85:991`): inline active/queued dispatcher bar above Board. */
export function DispatcherStrip({
  summary,
  details,
  count,
  expanded = false,
  onToggle,
  toggleLabel,
  className,
}: Readonly<DispatcherStripProps>): React.JSX.Element {
  return (
    <div className={cx("dw-dispatcher", className)} data-expanded={expanded ? "true" : "false"}>
      <Icon name="Zap" size={14} />
      <span className="dw-dispatcher__summary">{summary}</span>
      {count !== undefined && <Tag mono>{String(count)}</Tag>}
      {expanded && details && <span className="dw-dispatcher__details">{details}</span>}
      {onToggle && (
        <button
          type="button"
          className="dw-dispatcher__toggle"
          aria-expanded={expanded}
          aria-label={toggleLabel}
          onClick={onToggle}
        >
          <Icon name={expanded ? "Collapse" : "Chevron Down"} size={14} />
        </button>
      )}
    </div>
  );
}

export interface DiffFileRowProps {
  path: string;
  additions: number;
  deletions: number;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
}

/** *Diff File Row* (Figma `86:984`): file entry in a structured change diff viewer. */
export function DiffFileRow({
  path,
  additions,
  deletions,
  selected = false,
  onSelect,
  className,
}: Readonly<DiffFileRowProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-diff-file", className)}
      aria-pressed={selected}
      data-selected={selected ? "true" : undefined}
      onClick={onSelect}
    >
      <Icon name="File Code" size={14} />
      <span className="dw-diff-file__path dw-mono dw-ltr">{path}</span>
      <span className="dw-diff-file__stats dw-mono dw-ltr">
        <span className="dw-diff-file__add">+{additions}</span>
        <span className="dw-diff-file__del">−{deletions}</span>
      </span>
    </button>
  );
}

export interface DiffLineProps {
  kind: "add" | "del" | "context";
  oldLine?: number | string;
  newLine?: number | string;
  content: string;
  className?: string;
}

/** *Diff Line* (Figma `86:1006`): single unified diff line kept strictly LTR. */
export function DiffLine({
  kind,
  oldLine = "",
  newLine = "",
  content,
  className,
}: Readonly<DiffLineProps>): React.JSX.Element {
  const sigil = kind === "add" ? "+" : kind === "del" ? "−" : " ";
  return (
    <div className={cx("dw-diff-line dw-mono dw-ltr", className)} data-kind={kind} dir="ltr">
      <span className="dw-diff-line__num">{oldLine}</span>
      <span className="dw-diff-line__num">{newLine}</span>
      <span className="dw-diff-line__sigil" aria-hidden="true">
        {sigil}
      </span>
      <span className="dw-diff-line__code">{content}</span>
    </div>
  );
}

export interface ReviewCommentProps {
  author: string;
  role?: string;
  timestamp: string;
  body: string;
  resolved?: boolean;
  resolveLabel?: string;
  onResolve?: () => void;
  className?: string;
}

/** *Review Comment* (Figma `86:1031`): anchored inline review comment block. */
export function ReviewComment({
  author,
  role,
  timestamp,
  body,
  resolved = false,
  resolveLabel = "Resolve",
  onResolve,
  className,
}: Readonly<ReviewCommentProps>): React.JSX.Element {
  return (
    <div
      className={cx("dw-review-comment", className)}
      data-resolved={resolved ? "true" : undefined}
    >
      <div className="dw-review-comment__head">
        <span className="dw-review-comment__author">{author}</span>
        {role && <Tag tone="review">{role}</Tag>}
        <span className="dw-review-comment__time dw-mono dw-ltr">{timestamp}</span>
        {onResolve && !resolved && (
          <CapsuleButton variant="Plain" size="MD" onClick={onResolve}>
            {resolveLabel}
          </CapsuleButton>
        )}
      </div>
      <p className="dw-review-comment__body">{body}</p>
    </div>
  );
}

export interface AcceptanceCriterionProps {
  label: string;
  state: "pending" | "running" | "met" | "unmet";
  note?: string;
  className?: string;
}

/** *Acceptance Criterion* (Figma `86:1111`): task verification criterion row. */
export function AcceptanceCriterion({
  label,
  state,
  note,
  className,
}: Readonly<AcceptanceCriterionProps>): React.JSX.Element {
  const icon =
    state === "met"
      ? "Check"
      : state === "unmet"
        ? "Close"
        : state === "running"
          ? "Activity"
          : "Clock";
  return (
    <div className={cx("dw-criterion", className)} data-state={state}>
      <span className="dw-criterion__icon">
        <Icon name={icon} size={14} />
      </span>
      <div className="dw-criterion__body">
        <span className="dw-criterion__label">{label}</span>
        {note && <span className="dw-criterion__note">{note}</span>}
      </div>
    </div>
  );
}

export interface EvidenceRowProps {
  title: string;
  kind: string;
  timestamp?: string;
  status?: string;
  onOpen?: () => void;
  className?: string;
}

/** *Evidence Row* (Figma `86:1156`): attached test, benchmark, or command evidence row. */
export function EvidenceRow({
  title,
  kind,
  timestamp,
  status,
  onOpen,
  className,
}: Readonly<EvidenceRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-evidence-row", className)}>
      <Icon name="File Code" size={15} />
      <div className="dw-evidence-row__body">
        <span className="dw-evidence-row__title">{title}</span>
        <span className="dw-evidence-row__meta dw-mono dw-ltr">
          {kind}
          {timestamp ? ` · ${timestamp}` : ""}
        </span>
      </div>
      {status && <Tag tone="neutral">{status}</Tag>}
      {onOpen && (
        <button type="button" className="dw-evidence-row__open" onClick={onOpen} aria-label={title}>
          <Icon name="Chevron Right" size={14} />
        </button>
      )}
    </div>
  );
}

export interface PolicyLineProps {
  label: string;
  mode: ActionMode;
  scope?: string;
  className?: string;
}

/** *Policy Line* (Figma `86:1169`): concise inline policy rule summary. */
export function PolicyLine({
  label,
  mode,
  scope,
  className,
}: Readonly<PolicyLineProps>): React.JSX.Element {
  const tone: TagTone =
    mode === "Auto"
      ? "success"
      : mode === "Ask"
        ? "warning"
        : mode === "Off"
          ? "danger"
          : "neutral";
  return (
    <div className={cx("dw-policy-line", className)}>
      <span className="dw-policy-line__label">{label}</span>
      {scope && <Tag tone="neutral">{scope}</Tag>}
      <Tag tone={tone}>{mode}</Tag>
    </div>
  );
}

export interface ChainRowProps {
  order: number;
  provider: AvatarProvider;
  accountName: string;
  model?: string;
  dragging?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove?: () => void;
  className?: string;
}

/** *Chain Row* (Figma `86:1336`): ordered fallback provider entry. */
export function ChainRow({
  order,
  provider,
  accountName,
  model,
  dragging = false,
  onMoveUp,
  onMoveDown,
  onRemove,
  className,
}: Readonly<ChainRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-chain-row", className)} data-dragging={dragging ? "true" : undefined}>
      <span className="dw-chain-row__order dw-mono dw-ltr">{order}</span>
      <Avatar provider={provider} size="SM" />
      <div className="dw-chain-row__info">
        <span className="dw-chain-row__name">{accountName}</span>
        {model && <span className="dw-chain-row__model dw-mono dw-ltr">{model}</span>}
      </div>
      <div className="dw-chain-row__actions">
        {onMoveUp && (
          <button
            type="button"
            className="dw-chain-row__btn"
            onClick={onMoveUp}
            aria-label="Move up"
          >
            <Icon name="Arrow Up" size={14} />
          </button>
        )}
        {onMoveDown && (
          <button
            type="button"
            className="dw-chain-row__btn"
            onClick={onMoveDown}
            aria-label="Move down"
          >
            <Icon name="Arrow Down" size={14} />
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            className="dw-chain-row__btn"
            onClick={onRemove}
            aria-label="Remove"
          >
            <Icon name="Close" size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export interface GraphNodeProps {
  taskKey: string;
  title: string;
  state: TaskCardState;
  stateLabel: string;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

/** *Graph Node* (Figma `86:1194`): dependency DAG task node card. */
export function GraphNode({
  taskKey,
  title,
  state,
  stateLabel,
  selected = false,
  onClick,
  className,
}: Readonly<GraphNodeProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-graph-node", className)}
      data-state={state}
      data-selected={selected ? "true" : undefined}
      onClick={onClick}
    >
      <div className="dw-graph-node__top">
        <span className="dw-graph-node__key dw-mono dw-ltr">{taskKey}</span>
        <Tag
          tone={
            state === "done"
              ? "success"
              : state === "failed"
                ? "danger"
                : state === "running"
                  ? "running"
                  : "neutral"
          }
        >
          {stateLabel}
        </Tag>
      </div>
      <span className="dw-graph-node__title">{title}</span>
    </button>
  );
}

export interface ProposedTaskRowProps {
  taskKey?: string;
  title: string;
  description?: string;
  agentRole?: string;
  selected?: boolean;
  onToggle?: (checked: boolean) => void;
  className?: string;
}

/** *Proposed Task Row* (Figma `86:1287`): reviewable plan proposal row. */
export function ProposedTaskRow({
  taskKey,
  title,
  description,
  agentRole,
  selected = true,
  onToggle,
  className,
}: Readonly<ProposedTaskRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-proposed-task", className)}>
      {onToggle && <Checkbox checked={selected} onChange={onToggle} label={title} />}
      <div className="dw-proposed-task__body">
        <div className="dw-proposed-task__head">
          {taskKey && <span className="dw-proposed-task__key dw-mono dw-ltr">{taskKey}</span>}
          <span className="dw-proposed-task__title">{title}</span>
          {agentRole && <Tag tone="accent">{agentRole}</Tag>}
        </div>
        {description && <p className="dw-proposed-task__desc">{description}</p>}
      </div>
    </div>
  );
}
