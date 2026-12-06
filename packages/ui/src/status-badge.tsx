import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export type Status =
  | "Running"
  | "Needs you"
  | "In review"
  | "Done"
  | "Failed"
  | "Queued"
  | "Paused"
  | "Active"
  | "Cooling"
  | "Exhausted"
  | "Disabled"
  | "Online"
  | "Offline"
  | "Skipped"
  | "Locked";

/** Each status's icon and colour family, as in the library (docs/12 §2: never a new colour). */
const LOOK: Record<Status, { icon: IconName; tone: string }> = {
  Running: { icon: "Play", tone: "running" },
  "Needs you": { icon: "Alert", tone: "warning" },
  "In review": { icon: "Eye", tone: "review" },
  Done: { icon: "Check", tone: "success" },
  Failed: { icon: "Close", tone: "danger" },
  Queued: { icon: "Clock", tone: "neutral" },
  Paused: { icon: "Pause", tone: "neutral" },
  Active: { icon: "Check", tone: "success" },
  Cooling: { icon: "Clock", tone: "warning" },
  Exhausted: { icon: "Ban", tone: "danger" },
  Disabled: { icon: "Ban", tone: "muted" },
  Online: { icon: "Check", tone: "success" },
  Offline: { icon: "Globe", tone: "neutral" },
  Skipped: { icon: "Arrow Right", tone: "muted" },
  Locked: { icon: "Lock", tone: "muted" },
};

export interface StatusBadgeProps {
  status: Status;
  /** The status's name in the UI language (`status.*` in @diwan/i18n). */
  label: string;
  className?: string;
}

/** *Status Badge*: one of the fixed statuses, same colour and icon on every surface. */
export function StatusBadge({
  status,
  label,
  className,
}: Readonly<StatusBadgeProps>): React.JSX.Element {
  const look = LOOK[status];
  return (
    <span className={cx("dw-status-badge", className)} data-tone={look.tone}>
      <Icon name={look.icon} size={12} />
      <span>{label}</span>
    </span>
  );
}
