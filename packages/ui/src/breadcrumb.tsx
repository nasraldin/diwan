import { Fragment, type ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface BreadcrumbItem {
  /** Stable id for React's list key. */
  id: string;
  content: ReactNode;
}

export interface BreadcrumbProps {
  /** From the top level down; the last one is the current page. */
  items: readonly BreadcrumbItem[];
  /** Accessible name of the trail, e.g. “Breadcrumb”. */
  label: string;
  /** Picks the separator chevron that points along the reading direction. */
  direction: "ltr" | "rtl";
  className?: string;
}

/** *Breadcrumb*: where the page sits; the toolbar title has no backing. */
export function Breadcrumb({
  items,
  label,
  direction,
  className,
}: Readonly<BreadcrumbProps>): React.JSX.Element {
  return (
    <nav className={cx("dw-breadcrumb", className)} aria-label={label}>
      <ol className="dw-breadcrumb__list">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <Fragment key={item.id}>
              {index > 0 && (
                <li className="dw-breadcrumb__sep" aria-hidden="true">
                  <Icon name={direction === "rtl" ? "Chevron Left" : "Chevron Right"} size={12} />
                </li>
              )}
              <li className="dw-breadcrumb__item" aria-current={current ? "page" : undefined}>
                {item.content}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
