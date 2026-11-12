import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface TimelineEventProps {
  /** Figma `Kind`: Step (blue, play), Tool (grey, terminal), Test (green, flask). */
  kind: "Step" | "Tool" | "Test";
  title: ReactNode;
  /** Formatted time, e.g. 14:02. */
  time: string;
  detail?: ReactNode;
  /** The connector to the next event; the last event has none. */
  showLine?: boolean;
  className?: string;
}

const ICON: Record<TimelineEventProps["kind"], IconName> = {
  Step: "Play",
  Tool: "Terminal",
  Test: "Flask",
};

/** *Timeline Event*: one human-readable step of a run (S04 Timeline). */
export function TimelineEvent({
  kind,
  title,
  time,
  detail,
  showLine = true,
  className,
}: Readonly<TimelineEventProps>): React.JSX.Element {
  return (
    <li className={cx("dw-timeline-event", className)} data-kind={kind.toLowerCase()}>
      <span className="dw-timeline-event__rail" aria-hidden="true">
        <span className="dw-timeline-event__tile">
          <Icon name={ICON[kind]} size={14} />
        </span>
        {showLine && <span className="dw-timeline-event__line" />}
      </span>
      <span className="dw-timeline-event__body">
        <span className="dw-timeline-event__head">
          <span className="dw-timeline-event__title">{title}</span>
          <bdi className="dw-timeline-event__time" dir="ltr">
            {time}
          </bdi>
        </span>
        {detail !== undefined && <span className="dw-timeline-event__detail">{detail}</span>}
      </span>
    </li>
  );
}
