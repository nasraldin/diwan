import { useEffect, useLayoutEffect, useRef } from "react";

import { Avatar } from "./avatar.js";
import { cx } from "./cx.js";
import { keyedItems } from "./keys.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { Divider, Tag } from "./primitives.js";

/** Default gap between a sidebar trigger and its flyout (matches `--dw-menu-anchor-gap`). */
export const MENU_ANCHOR_GAP_PX = 6;

/** Viewport margin when clamping a bottom-anchored flyout. */
export const MENU_VIEWPORT_MARGIN_PX = 8;

export interface MenuAnchorBox {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface MenuAnchorSize {
  readonly width: number;
  readonly height: number;
}

export interface MenuAnchorViewport {
  readonly width: number;
  readonly height: number;
}

export interface SidebarMenuPosition {
  readonly insetInlineStart: number;
  readonly insetBlockEnd: number;
}

/**
 * Fixed-position coords for a sidebar flyout: end side of the trigger with a tight gap,
 * bottom-aligned to the trigger, clamped inside the viewport. RTL uses logical inline-start.
 */
export function computeSidebarMenuPosition(
  trigger: MenuAnchorBox,
  menu: MenuAnchorSize,
  viewport: MenuAnchorViewport,
  options?: { readonly gap?: number; readonly rtl: boolean; readonly margin?: number },
): SidebarMenuPosition {
  const gap = options?.gap ?? MENU_ANCHOR_GAP_PX;
  const margin = options?.margin ?? MENU_VIEWPORT_MARGIN_PX;
  const preferredStart = (options?.rtl ? viewport.width - trigger.left : trigger.right) + gap;
  const maxStart = Math.max(margin, viewport.width - menu.width - margin);
  const insetInlineStart = Math.max(margin, Math.min(preferredStart, maxStart));
  const preferredBottom = viewport.height - trigger.bottom;
  const maxBottom = Math.max(margin, viewport.height - menu.height - margin);
  const insetBlockEnd = Math.max(margin, Math.min(preferredBottom, maxBottom));
  return { insetInlineStart, insetBlockEnd };
}

function readAnchorGapPx(menu: HTMLElement): number {
  const raw = getComputedStyle(menu).getPropertyValue("--dw-menu-anchor-gap").trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : MENU_ANCHOR_GAP_PX;
}

function applySidebarMenuPosition(menu: HTMLElement, trigger: HTMLElement): void {
  const rect = trigger.getBoundingClientRect();
  const rtl = getComputedStyle(trigger).direction === "rtl";
  const gap = readAnchorGapPx(menu);
  const { insetInlineStart, insetBlockEnd } = computeSidebarMenuPosition(
    rect,
    { width: menu.offsetWidth, height: menu.offsetHeight },
    { width: window.innerWidth, height: window.innerHeight },
    { gap, rtl },
  );
  menu.style.position = "fixed";
  menu.style.insetInlineStart = `${String(insetInlineStart)}px`;
  menu.style.insetInlineEnd = "auto";
  menu.style.insetBlockEnd = `${String(insetBlockEnd)}px`;
  menu.style.insetBlockStart = "auto";
}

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
  /**
   * `sidebar` draws the menu inside the sidebar, above the trigger.
   * `flyout` anchors it to the end side of the trigger.
   */
  placement?: "flyout" | "sidebar";
  /** When false, the account row under the menu is the identity and the card starts at the actions. */
  showIdentity?: boolean;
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

function focusMenuItem(menu: HTMLDivElement, key: string): boolean {
  const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  const length = items.length;
  if (length === 0) return false;
  const active = menu.ownerDocument.activeElement;
  const current = active instanceof HTMLButtonElement ? items.indexOf(active) : -1;
  switch (key) {
    case "Home":
      items[0]?.focus();
      return true;
    case "End":
      items.at(-1)?.focus();
      return true;
    case "ArrowDown":
      items[(current + 1) % length]?.focus();
      return true;
    case "ArrowUp":
      items[(Math.max(current, 0) + length - 1) % length]?.focus();
      return true;
    default:
      return false;
  }
}

function useMenuDismiss(
  open: boolean,
  onClose: () => void,
  menuRef: React.RefObject<HTMLDivElement | null>,
  triggerRef?: React.RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    if (open && menuRef.current !== null) focusMenuItem(menuRef.current, "Home");
  }, [open, menuRef]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const menu = menuRef.current;
      if (menu === null) return;
      const inside = event.target instanceof Node && menu.contains(event.target);
      if (event.key === "Escape" || (inside && event.key === "Tab")) {
        if (event.key === "Escape") event.preventDefault();
        onClose();
        triggerRef?.current?.focus();
        return;
      }
      if (inside && focusMenuItem(menu, event.key)) event.preventDefault();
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
 * Places a glass menu inside its sidebar: above the trigger, within the sidebar's edges,
 * scrolling when the list is taller than the room above the row. Collapsed rails stay
 * readable by using the expanded sidebar width and letting that panel paint.
 */
function useContainedSidebarMenu(
  open: boolean,
  menuRef: React.RefObject<HTMLDivElement | null>,
  triggerRef?: React.RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const trigger = triggerRef?.current ?? null;
    if (menu === null || trigger === null) return;
    const sidebar = trigger.closest(".dw-sidebar");
    if (!(sidebar instanceof HTMLElement)) return;

    const place = (): void => {
      const side = sidebar.getBoundingClientRect();
      const trig = trigger.getBoundingClientRect();
      const gap = readAnchorGapPx(menu);
      const topReserve = 56;
      const collapsed = sidebar.dataset["mode"] === "collapsed";
      const bottom = Math.max(gap, side.bottom - trig.top + gap);
      const maxHeight = Math.max(120, trig.top - side.top - gap - topReserve);
      menu.style.position = "absolute";
      menu.style.insetBlockEnd = `${String(bottom)}px`;
      menu.style.insetBlockStart = "auto";
      menu.style.maxBlockSize = `${String(maxHeight)}px`;
      if (collapsed) {
        menu.style.insetInlineStart = "8px";
        menu.style.insetInlineEnd = "auto";
        menu.style.inlineSize = "calc(var(--ds-layout-sidebar-expanded) - 16px)";
        sidebar.style.overflow = "visible";
      } else {
        menu.style.insetInlineStart = "8px";
        menu.style.insetInlineEnd = "8px";
        menu.style.inlineSize = "auto";
        sidebar.style.overflow = "hidden";
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      sidebar.style.overflow = "";
      window.removeEventListener("resize", place);
    };
  }, [open, menuRef, triggerRef]);
}

/** Anchors a glass menu to its sidebar trigger with fixed, RTL-safe placement. */
function useSidebarMenuAnchor(
  open: boolean,
  menuRef: React.RefObject<HTMLDivElement | null>,
  triggerRef?: React.RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const trigger = triggerRef?.current ?? null;
    if (menu === null || trigger === null) return;

    const place = () => {
      applySidebarMenuPosition(menu, trigger);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, menuRef, triggerRef]);
}

/**
 * *Account Menu* (library 495:1713): frosted glass popover anchored to the sidebar footer
 * account row, sharing shell, header and item spacing with MachinesMenu.
 */
export function AccountMenu({
  open,
  onClose,
  triggerRef,
  placement = "flyout",
  showIdentity = true,
  name,
  handle,
  roleLabel,
  initial,
  groups,
  className,
}: Readonly<AccountMenuProps>): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);
  const inside = placement === "sidebar";

  useMenuDismiss(open, onClose, ref, triggerRef);
  useSidebarMenuAnchor(open && !inside, ref, triggerRef);
  useContainedSidebarMenu(open && inside, ref, triggerRef);

  if (!open) return null;

  return (
    <div
      ref={ref}
      className={cx("dw-glass-menu", inside && "dw-glass-menu--sidebar", className)}
      role="menu"
      aria-label={name}
    >
      {showIdentity && (
        <div className="dw-glass-menu__head">
          <Avatar provider="You" size="MD" {...(initial !== undefined ? { initial } : {})} />
          <div className="dw-glass-menu__identity">
            <p className="dw-glass-menu__name">{name}</p>
            <p className="dw-glass-menu__handle dw-mono dw-ltr">{handle}</p>
          </div>
          {roleLabel && <Tag tone="neutral">{roleLabel}</Tag>}
        </div>
      )}
      {keyedItems(groups, (items) => JSON.stringify(items.map(({ id }) => id))).map(
        ({ item: items, key }, groupIdx) => (
          <div key={key} className="dw-glass-menu__group">
            {(showIdentity || groupIdx > 0) && (
              <div className="dw-glass-menu__sep">
                <Divider />
              </div>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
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
        ),
      )}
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
  /** `sidebar` draws the menu inside the sidebar, above the trigger. */
  placement?: "flyout" | "sidebar";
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
  placement = "flyout",
  title,
  summary,
  machines,
  emptyLabel,
  actions,
  className,
}: Readonly<MachinesMenuProps>): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);
  const inside = placement === "sidebar";

  useMenuDismiss(open, onClose, ref, triggerRef);
  useSidebarMenuAnchor(open && !inside, ref, triggerRef);
  useContainedSidebarMenu(open && inside, ref, triggerRef);

  if (!open) return null;

  return (
    <div
      ref={ref}
      className={cx("dw-glass-menu", inside && "dw-glass-menu--sidebar", className)}
      role="menu"
      aria-label={title}
    >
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
              tabIndex={-1}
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
              tabIndex={-1}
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
