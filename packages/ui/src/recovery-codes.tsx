import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface RecoveryCodesProps {
  /** The one-time codes, in order (ten in S12, `XXXX-XXXX`). */
  codes: readonly string[];
  /** Accessible name of the list, e.g. “Recovery codes”. */
  label: string;
  /** Figma `Download label`, e.g. “Download .txt”. */
  downloadLabel: string;
  /** Figma `Copy label`. */
  copyLabel: string;
  onDownload: () => void;
  onCopy: () => void;
  className?: string | undefined;
}

/**
 * *Recovery Codes* (82:1065): the codes in two columns, read row by row, with Download and Copy.
 * Always left to right, also in Arabic (the codes are Latin); the button labels keep their own
 * direction.
 */
export function RecoveryCodes({
  codes,
  label,
  downloadLabel,
  copyLabel,
  onDownload,
  onCopy,
  className,
}: Readonly<RecoveryCodesProps>): React.JSX.Element {
  return (
    <div className={cx("dw-recovery-codes", className)} dir="ltr">
      <ol className="dw-recovery-codes__list" aria-label={label}>
        {codes.map((code, index) => (
          <li key={`${String(index)}-${code}`} className="dw-recovery-codes__item">
            <span className="dw-recovery-codes__index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="dw-recovery-codes__code" translate="no">
              {code}
            </span>
          </li>
        ))}
      </ol>
      <div className="dw-recovery-codes__actions">
        <button type="button" className="dw-recovery-codes__download" onClick={onDownload}>
          <Icon name="Download" size={14} />
          <bdi>{downloadLabel}</bdi>
        </button>
        <button type="button" className="dw-recovery-codes__copy" onClick={onCopy}>
          <Icon name="Copy" size={14} />
          <bdi>{copyLabel}</bdi>
        </button>
      </div>
    </div>
  );
}
