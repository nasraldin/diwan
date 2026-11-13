import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { GlassIconButton } from "./glass-icon-button.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import type { SidebarMode } from "./nav-item.js";

export interface SidebarProps {
  /** Figma `Mode`: Expanded 272 px, Collapsed 72 px (docs/12 §5.1). */
  mode: SidebarMode;
  /** Accessible name of the toggle, e.g. “Collapse sidebar”. */
  toggleLabel: string;
  onToggle: () => void;
  /** The text direction the sidebar is drawn in; picks *Icon/Sidebar* or *Icon/Sidebar RTL*. */
  direction: "ltr" | "rtl";
  /** Accessible name of the navigation landmark. */
  label: string;
  children: ReactNode;
  className?: string;
}

/**
 * *Sidebar*: the floating glass sidebar on the start side. The window controls are the real
 * macOS ones; the sidebar leaves their room at the top.
 */
export function Sidebar({
  mode,
  toggleLabel,
  onToggle,
  direction,
  label,
  children,
  className,
}: Readonly<SidebarProps>): React.JSX.Element {
  return (
    <nav className={cx("dw-sidebar", className)} data-mode={mode.toLowerCase()} aria-label={label}>
      <GlassIconButton
        className="dw-sidebar__toggle"
        icon={direction === "rtl" ? "Sidebar RTL" : "Sidebar"}
        label={toggleLabel}
        onClick={onToggle}
        aria-expanded={mode === "Expanded"}
      />
      {children}
    </nav>
  );
}

/** The space between the top group and the machines at the bottom of the sidebar. */
export function SidebarSpacer(): React.JSX.Element {
  return <div className="dw-sidebar__flex" />;
}

export interface SidebarGroupHeaderProps {
  label: string;
  mode?: SidebarMode;
  className?: string;
}

/** *Sidebar Group Header*: an overline label; a short divider when collapsed. */
export function SidebarGroupHeader({
  label,
  mode = "Expanded",
  className,
}: Readonly<SidebarGroupHeaderProps>): React.JSX.Element {
  if (mode === "Collapsed") {
    return (
      <div
        className={cx("dw-sidebar-group-header", className)}
        data-mode="collapsed"
        role="separator"
        aria-label={label}
      >
        <span className="dw-sidebar-group-header__divider" />
      </div>
    );
  }
  return (
    <div className={cx("dw-sidebar-group-header", className)} data-mode="expanded">
      <Icon className="dw-sidebar-group-header__disclosure" name="Chevron Down" size={12} />
      <h2 className="dw-sidebar-group-header__label">{label}</h2>
    </div>
  );
}

export type RunnerItemState = "Online" | "Busy" | "Offline";

export interface RunnerItemProps {
  name: string;
  /** e.g. “2 runs”; the accessible description in Collapsed mode. */
  meta: string;
  state: RunnerItemState;
  mode?: SidebarMode;
  icon?: Extract<IconName, "Laptop" | "Server">;
  /** Spoken state, e.g. “Online”, for the status dot. */
  stateLabel: string;
  className?: string;
}

/** *Runner Item*: a machine that runs agents, with its status dot. */
export function RunnerItem({
  name,
  meta,
  state,
  mode = "Expanded",
  icon = "Laptop",
  stateLabel,
  className,
}: Readonly<RunnerItemProps>): React.JSX.Element {
  const collapsed = mode === "Collapsed";
  return (
    <div
      className={cx("dw-runner-item", className)}
      data-mode={mode.toLowerCase()}
      data-state={state.toLowerCase()}
    >
      {collapsed && (
        <span className="dw-visually-hidden">{`${name} · ${meta} · ${stateLabel}`}</span>
      )}
      <Icon className="dw-runner-item__icon" name={icon} size={16} />
      {!collapsed && (
        <span className="dw-runner-item__text">
          <span className="dw-runner-item__name">{name}</span>
          <span className="dw-runner-item__meta">{meta}</span>
        </span>
      )}
      {!collapsed && <span className="dw-visually-hidden">{stateLabel}</span>}
      <span className="dw-runner-item__status" aria-hidden="true" />
    </div>
  );
}
