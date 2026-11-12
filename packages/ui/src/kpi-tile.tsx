import type { ReactNode } from "react";

import { cx } from "./cx.js";

export interface KpiTileProps {
  label: string;
  /** The figure, written left to right (Mono/XL): `$18.40`, `41.2M`. */
  value: string;
  /** One line under the figure: what it is made of, or how sure it is. */
  caption?: ReactNode;
  /** Figma caption colour: Secondary by default; Warning when the figure needs a caution. */
  captionTone?: "Secondary" | "Warning";
  className?: string;
}

/** *KPI Tile*: one headline figure with its label and caption (S08). */
export function KpiTile({
  label,
  value,
  caption,
  captionTone = "Secondary",
  className,
}: Readonly<KpiTileProps>): React.JSX.Element {
  return (
    <div className={cx("dw-kpi-tile", className)}>
      <span className="dw-kpi-tile__label">{label}</span>
      <bdi className="dw-kpi-tile__value" dir="ltr">
        {value}
      </bdi>
      {caption !== undefined && (
        <span className="dw-kpi-tile__caption" data-tone={captionTone.toLowerCase()}>
          {caption}
        </span>
      )}
    </div>
  );
}
