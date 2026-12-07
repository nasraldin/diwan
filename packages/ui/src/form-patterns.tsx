import { CapsuleButton } from "./capsule-button.js";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface SecretFieldProps {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  revealed?: boolean;
  onToggleReveal?: () => void;
  readOnly?: boolean;
  placeholder?: string;
  storageHint?: string;
  error?: string;
  revealLabel?: string;
  hideLabel?: string;
  className?: string;
}

/** *Secret Field* (Figma `116:307`): credential input/display with reveal toggle & storage note. */
export function SecretField({
  label,
  value,
  onChange,
  revealed = false,
  onToggleReveal,
  readOnly = false,
  placeholder,
  storageHint,
  error,
  revealLabel = "Show",
  hideLabel = "Hide",
  className,
}: Readonly<SecretFieldProps>): React.JSX.Element {
  return (
    <div className={cx("dw-secret-field", className)} data-error={error ? "true" : undefined}>
      <label className="dw-secret-field__label">{label}</label>
      <div className="dw-secret-field__row">
        <input
          type={revealed ? "text" : "password"}
          className="dw-secret-field__input dw-mono dw-ltr"
          dir="ltr"
          value={value}
          readOnly={readOnly}
          placeholder={placeholder}
          onChange={(e) => {
            onChange?.(e.target.value);
          }}
        />
        {onToggleReveal && (
          <CapsuleButton variant="Glass" size="MD" onClick={onToggleReveal}>
            {revealed ? hideLabel : revealLabel}
          </CapsuleButton>
        )}
      </div>
      {error && <p className="dw-secret-field__error">{error}</p>}
      {!error && storageHint && <p className="dw-secret-field__hint">{storageHint}</p>}
    </div>
  );
}

export interface DateRangeProps {
  start: string;
  end: string;
  onChange: (next: { start: string; end: string }) => void;
  startLabel?: string;
  endLabel?: string;
  disabled?: boolean;
  className?: string;
}

/** *Date Range* (Figma `82:956`): paired chronological LTR date bounds. */
export function DateRange({
  start,
  end,
  onChange,
  startLabel = "From",
  endLabel = "To",
  disabled = false,
  className,
}: Readonly<DateRangeProps>): React.JSX.Element {
  return (
    <div className={cx("dw-date-range dw-ltr", className)} dir="ltr">
      <label className="dw-date-range__part">
        <span className="dw-date-range__label">{startLabel}</span>
        <input
          type="date"
          className="dw-date-range__input dw-mono"
          value={start}
          disabled={disabled}
          onChange={(e) => {
            onChange({ start: e.target.value, end });
          }}
        />
      </label>
      <span className="dw-date-range__sep" aria-hidden="true">
        —
      </span>
      <label className="dw-date-range__part">
        <span className="dw-date-range__label">{endLabel}</span>
        <input
          type="date"
          className="dw-date-range__input dw-mono"
          value={end}
          disabled={disabled}
          onChange={(e) => {
            onChange({ start, end: e.target.value });
          }}
        />
      </label>
    </div>
  );
}

export interface PathFieldProps {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  browseLabel?: string;
  onBrowse?: () => void;
  readOnly?: boolean;
  className?: string;
}

/** *Path Field* (Figma `82:1576`): LTR filesystem/repository path input with browse action. */
export function PathField({
  label,
  value,
  onChange,
  placeholder,
  browseLabel = "Browse",
  onBrowse,
  readOnly = false,
  className,
}: Readonly<PathFieldProps>): React.JSX.Element {
  return (
    <div className={cx("dw-path-field", className)}>
      <label className="dw-path-field__label">{label}</label>
      <div className="dw-path-field__row">
        <input
          type="text"
          className="dw-path-field__input dw-mono dw-ltr"
          dir="ltr"
          value={value}
          readOnly={readOnly}
          placeholder={placeholder}
          onChange={(e) => {
            onChange?.(e.target.value);
          }}
        />
        {onBrowse && (
          <CapsuleButton variant="Glass" size="MD" icon="Folder" onClick={onBrowse}>
            {browseLabel}
          </CapsuleButton>
        )}
      </div>
    </div>
  );
}

export interface TreeRowProps {
  name: string;
  kind: "folder" | "file";
  depth?: number;
  expanded?: boolean;
  selected?: boolean;
  meta?: string;
  onClick?: () => void;
  className?: string;
}

/** *Tree Row* (Figma `82:1733`): nested repository/file browser row. */
export function TreeRow({
  name,
  kind,
  depth = 0,
  expanded = false,
  selected = false,
  meta,
  onClick,
  className,
}: Readonly<TreeRowProps>): React.JSX.Element {
  const indent = depth * 16;
  const content = (
    <>
      <span className="dw-tree-row__chevron" aria-hidden="true">
        {kind === "folder" ? (
          <Icon
            name={expanded ? "Chevron Down" : "Chevron Right"}
            size={12}
            className={expanded ? undefined : "dw-rtl-flip"}
          />
        ) : null}
      </span>
      <Icon name={kind === "folder" ? "Folder" : "File Code"} size={15} />
      <span className="dw-tree-row__name dw-mono dw-ltr">{name}</span>
      {meta && <span className="dw-tree-row__meta">{meta}</span>}
    </>
  );
  const shared = {
    className: cx("dw-tree-row", className),
    "data-selected": selected ? "true" : undefined,
    style: { paddingInlineStart: `${String(12 + indent)}px` },
  };
  return onClick === undefined ? (
    <div {...shared}>{content}</div>
  ) : (
    <button type="button" {...shared} onClick={onClick}>
      {content}
    </button>
  );
}

export interface QRBlockProps {
  /** Square matrix of filled cells supplied by the pairing flow (never fabricated internally). */
  matrix: readonly (readonly boolean[])[];
  label: string;
  caption?: string;
  className?: string;
}

/** *QR Block* (Figma `82:1555`): scannable device-pairing QR frame. */
export function QRBlock({
  matrix,
  label,
  caption,
  className,
}: Readonly<QRBlockProps>): React.JSX.Element {
  const size = Math.max(1, matrix.length);
  return (
    <div className={cx("dw-qr-block", className)}>
      <svg
        className="dw-qr-block__svg"
        viewBox={`0 0 ${String(size)} ${String(size)}`}
        role="img"
        aria-label={label}
      >
        {matrix.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <rect key={`${String(r)}-${String(c)}`} x={c} y={r} width={1} height={1} />
            ) : null,
          ),
        )}
      </svg>
      {caption && <p className="dw-qr-block__caption">{caption}</p>}
    </div>
  );
}

export interface TokenCountdownProps {
  label: string;
  secondsRemaining: number;
  expiredLabel?: string;
  className?: string;
}

/** *Token Countdown* (Figma `82:1114`): enrollment/pairing token expiry countdown. */
export function TokenCountdown({
  label,
  secondsRemaining,
  expiredLabel = "Expired",
  className,
}: Readonly<TokenCountdownProps>): React.JSX.Element {
  const clamped = Math.max(0, Math.floor(secondsRemaining));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return (
    <div
      className={cx("dw-token-countdown", className)}
      data-expired={clamped === 0 ? "true" : undefined}
    >
      <Icon name="Clock" size={14} />
      <span className="dw-token-countdown__label">{label}</span>
      <span className="dw-token-countdown__value dw-mono dw-ltr">
        {clamped === 0 ? expiredLabel : `${mins}:${secs}`}
      </span>
    </div>
  );
}
