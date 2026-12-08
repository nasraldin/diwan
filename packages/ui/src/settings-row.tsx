import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export type TileColor = "indigo" | "green" | "orange" | "red" | "teal" | "blue" | "gray";

export interface SettingsRowProps {
  icon?: IconName;
  /** The icon tile's `tile/*` colour. Default indigo. */
  tile?: TileColor;
  label: string;
  /** Figma `Show description`: shown when given. */
  description?: ReactNode;
  /** Figma `Locked`: shows Icon/Lock after the label; `lockedLabel` names it for screen readers. */
  locked?: boolean;
  lockedLabel?: string;
  /** The trailing control, usually a `ModeMenu`. */
  control?: ReactNode;
  /** Figma `Show separator`. The last row of a `SettingsGroup` never shows it. Default true. */
  separator?: boolean;
  className?: string;
}

/** *Settings Row* (library 70:1373): icon tile, label and a trailing control. */
export function SettingsRow({
  icon,
  tile = "indigo",
  label,
  description,
  locked = false,
  lockedLabel,
  control,
  separator = true,
  className,
}: Readonly<SettingsRowProps>): React.JSX.Element {
  return (
    <div
      className={cx("dw-settings-row", className)}
      data-separator={separator ? undefined : "false"}
      data-no-icon={icon === undefined || undefined}
    >
      {icon !== undefined && (
        <span className="dw-settings-row__tile" data-tile={tile} aria-hidden="true">
          <Icon name={icon} size={16} />
        </span>
      )}
      <span className="dw-settings-row__text">
        <span className="dw-settings-row__label">
          <bdi>{label}</bdi>
          {locked && (
            <Icon
              name="Lock"
              size={14}
              className="dw-settings-row__lock"
              {...(lockedLabel === undefined
                ? {}
                : { "aria-hidden": false, role: "img", "aria-label": lockedLabel })}
            />
          )}
        </span>
        {description !== undefined && (
          <span className="dw-settings-row__description">{description}</span>
        )}
      </span>
      {control !== undefined && <span className="dw-settings-row__control">{control}</span>}
    </div>
  );
}

export interface SettingsGroupProps {
  /** Id of the heading that names the group (e.g. a `SectionHeader`'s id). */
  labelledBy?: string;
  children: ReactNode;
  className?: string;
}

/** The rounded group that holds Settings Rows (Settings Row description: group wrapper). */
export function SettingsGroup({
  labelledBy,
  children,
  className,
}: Readonly<SettingsGroupProps>): React.JSX.Element {
  return (
    <fieldset className={cx("dw-settings-group", className)} aria-labelledby={labelledBy}>
      {children}
    </fieldset>
  );
}
