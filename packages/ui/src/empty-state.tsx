import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  body: string;
  /** The one action that teaches what to do next (U10). */
  action?: ReactNode;
  className?: string;
}

/** *Empty State*: a teaching empty state. */
export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: Readonly<EmptyStateProps>): React.JSX.Element {
  return (
    <div className={cx("dw-empty-state", className)}>
      <span className="dw-empty-state__tile" aria-hidden="true">
        <Icon name={icon} size={28} />
      </span>
      <p className="dw-empty-state__title">{title}</p>
      <p className="dw-empty-state__body">{body}</p>
      {action}
    </div>
  );
}
