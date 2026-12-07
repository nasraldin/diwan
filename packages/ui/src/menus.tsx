import { useEffect, useRef } from "react";

import { Avatar } from "./avatar.js";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { Divider, Tag } from "./primitives.js";

export interface PopoverMenuAction {
  readonly id: string;
  readonly icon: IconName;
  readonly label: string;
  readonly trailing?: string;
  readonly danger?: boolean;
  readonly onSelect: () => void;
}

export interface AccountMenuProps {
  open: boolean;
  onClose: () => void;
  name: string;
  handle: string;
  roleLabel?: string;
  initial?: string;
  groups: readonly (readonly PopoverMenuAction[])[];
  className?: string;
}

/**
 * *Account Menu* (library 495:1713): frosted glass popover anchored to the sidebar footer
 * account row, sharing shell, header and item spacing with MachinesMenu.
 */
export function AccountMenu({
  open,
  onClose,
  name,
  handle,
  roleLabel,
  initial,
  groups,
  className,
}: Readonly<AccountMenuProps>): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div ref={ref} className={cx("dw-glass-menu", className)} role="menu" aria-label={name}>
      <div className="dw-glass-menu__head">
        <Avatar provider="You" size="MD" {...(initial !== undefined ? { initial } : {})} />
        <div className="dw-glass-menu__identity">
          <p className="dw-glass-menu__name">{name}</p>
          <p className="dw-glass-menu__handle dw-mono dw-ltr">{handle}</p>
        </div>
        {roleLabel && <Tag tone="neutral">{roleLabel}</Tag>}
      </div>
      {groups.map((items, groupIdx) => (
        <div key={groupIdx} className="dw-glass-menu__group">
          <div className="dw-glass-menu__sep">
            <Divider />
          </div>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="dw-glass-menu__item"
              data-danger={item.danger ? "true" : undefined}
              onClick={() => {
                onClose();
                item.onSelect();
              }}
            >
              <Icon name={item.icon} size={16} />
              <span className="dw-glass-menu__item-label">{item.label}</span>
              {item.trailing && <span className="dw-glass-menu__trailing">{item.trailing}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export interface MachineMenuRow {
  readonly id: string;
  readonly name: string;
  readonly kind: "laptop" | "server";
  readonly status: "running" | "idle" | "offline";
  readonly statusLabel: string;
  readonly onSelect: () => void;
}

export interface MachinesMenuProps {
  open: boolean;
  onClose: () => void;
  title: string;
  summary: string;
  machines: readonly MachineMenuRow[];
  emptyLabel: string;
  actions: readonly PopoverMenuAction[];
  className?: string;
}

/**
 * *Machines Menu* (library 517:2675): lists all connected machines without growing the sidebar.
 */
export function MachinesMenu({
  open,
  onClose,
  title,
  summary,
  machines,
  emptyLabel,
  actions,
  className,
}: Readonly<MachinesMenuProps>): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div ref={ref} className={cx("dw-glass-menu", className)} role="menu" aria-label={title}>
      <div className="dw-glass-menu__head dw-glass-menu__head--stacked">
        <p className="dw-glass-menu__name">{title}</p>
        <p className="dw-glass-menu__handle">{summary}</p>
      </div>
      <div className="dw-glass-menu__sep">
        <Divider />
      </div>
      <div className="dw-glass-menu__group">
        {machines.length === 0 ? (
          <p className="dw-glass-menu__empty">{emptyLabel}</p>
        ) : (
          machines.map((m) => (
            <button
              key={m.id}
              type="button"
              role="menuitem"
              className="dw-glass-menu__item"
              onClick={() => {
                onClose();
                m.onSelect();
              }}
            >
              <span
                className="dw-glass-menu__status-dot"
                data-status={m.status}
                aria-hidden="true"
              />
              <Icon name={m.kind === "server" ? "Server" : "Laptop"} size={16} />
              <span className="dw-glass-menu__item-label">{m.name}</span>
              <span className="dw-glass-menu__trailing">{m.statusLabel}</span>
            </button>
          ))
        )}
      </div>
      {actions.length > 0 && (
        <div className="dw-glass-menu__group">
          <div className="dw-glass-menu__sep">
            <Divider />
          </div>
          {actions.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="dw-glass-menu__item"
              onClick={() => {
                onClose();
                item.onSelect();
              }}
            >
              <Icon name={item.icon} size={16} />
              <span className="dw-glass-menu__item-label">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
