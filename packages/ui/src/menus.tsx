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
  /** Optional trigger element excluded from outside-click dismissal so clicking it toggles cleanly. */
  triggerRef?: React.RefObject<HTMLElement | null>;
  name: string;
  handle: string;
  roleLabel?: string;
  initial?: string;
  groups: readonly (readonly PopoverMenuAction[])[];
  className?: string;
}

/** True when a mousedown outside both the menu and its optional trigger should close the menu. */
export function shouldDismissMenu(
  target: EventTarget | null,
  menu: HTMLElement | null,
  trigger: HTMLElement | null = null,
): boolean {
  if (target === null || menu === null) return false;
  if (menu.contains(target as Node)) return false;
  if (trigger?.contains(target as Node)) return false;
  return true;
}

function useMenuDismiss(
  open: boolean,
  onClose: () => void,
  menuRef: React.RefObject<HTMLDivElement | null>,
  triggerRef?: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (shouldDismissMenu(e.target, menuRef.current, triggerRef?.current ?? null)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open, onClose, menuRef, triggerRef]);
}

/**
 * *Account Menu* (library 495:1713): frosted glass popover anchored to the sidebar footer
 * account row, sharing shell, header and item spacing with MachinesMenu.
 */
export function AccountMenu({
  open,
  onClose,
  triggerRef,
  name,
  handle,
  roleLabel,
  initial,
  groups,
  className,
}: Readonly<AccountMenuProps>): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);

  useMenuDismiss(open, onClose, ref, triggerRef);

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
  /** Optional trigger element excluded from outside-click dismissal so clicking it toggles cleanly. */
  triggerRef?: React.RefObject<HTMLElement | null>;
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
  triggerRef,
  title,
  summary,
  machines,
  emptyLabel,
  actions,
  className,
}: Readonly<MachinesMenuProps>): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);

  useMenuDismiss(open, onClose, ref, triggerRef);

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
