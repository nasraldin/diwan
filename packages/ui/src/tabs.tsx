import { type KeyboardEvent, useRef } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** Optional leading icon from the design-system set. */
  icon?: IconName | undefined;
  /** The count pill, already formatted. */
  count?: string | undefined;
}

export interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  selected: T;
  onSelect: (id: T) => void;
  /** Accessible name of the tab list. */
  label: string;
  /** Id prefix linking each tab to its panel (`<prefix>-panel-<id>`). */
  idPrefix: string;
  className?: string;
}

/**
 * *Tab*: section tabs inside one surface (S04 Timeline · Terminal · Files changed). Arrow keys
 * move along the reading direction; Home and End jump to the ends. Selected state is the pill;
 * there is no row underline.
 */
export function Tabs<T extends string>({
  items,
  selected,
  onSelect,
  label,
  idPrefix,
  className,
}: Readonly<TabsProps<T>>): React.JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.findIndex((item) => item.id === selected);
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    let next: number | null = null;
    if (step !== undefined) next = (index + step + items.length) % items.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = items.length - 1;
    const target = next === null ? undefined : items[next];
    if (target === undefined) return;
    event.preventDefault();
    onSelect(target.id);
    list.current?.querySelector<HTMLButtonElement>(`#${idPrefix}-tab-${target.id}`)?.focus();
  };
  return (
    <div className={cx("dw-tabs", className)}>
      <div
        ref={list}
        className="dw-tabs__list"
        role="tablist"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        {items.map((item) => {
          const active = item.id === selected;
          return (
            <button
              key={item.id}
              id={`${idPrefix}-tab-${item.id}`}
              type="button"
              role="tab"
              className="dw-tab"
              aria-selected={active}
              // Only the selected tab's panel exists; the others are not rendered.
              aria-controls={active ? `${idPrefix}-panel-${item.id}` : undefined}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                onSelect(item.id);
              }}
            >
              {item.icon !== undefined && <Icon name={item.icon} size={14} />}
              <span>{item.label}</span>
              {item.count !== undefined && <span className="dw-tab__count">{item.count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
