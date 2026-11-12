import type { ReactNode } from "react";

import { cx } from "./cx.js";

export interface KeyValueRowProps {
  label: string;
  value: ReactNode;
  /** Figma `Kind=Number`: a fixed left-to-right monospace value (keys, hashes, costs). */
  mono?: boolean;
  className?: string;
}

/** *Key Value Row*: one row of a description list (S04 Run details). */
export function KeyValueRow({
  label,
  value,
  mono = false,
  className,
}: Readonly<KeyValueRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-key-value-row", className)}>
      <dt className="dw-key-value-row__key">{label}</dt>
      <dd className="dw-key-value-row__value">{mono ? <bdi dir="ltr">{value}</bdi> : value}</dd>
    </div>
  );
}
