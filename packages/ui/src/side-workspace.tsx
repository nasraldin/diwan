import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { GlassIconButton } from "./glass-icon-button.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface WorkspaceTabItem {
  readonly id: string;
  readonly icon: IconName;
  readonly label: string;
}

export interface WorkspaceTabProps {
  tab: WorkspaceTabItem;
  selected: boolean;
  onSelect: () => void;
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
}

/** *Workspace Tab* (library 614:7197): 28 px pill tab in the side workspace tab strip. */
export function WorkspaceTab({
  tab,
  selected,
  onSelect,
  onClose,
  closeLabel = "Close tab",
  className,
}: Readonly<WorkspaceTabProps>): React.JSX.Element {
  return (
    <div
      className={cx("dw-workspace-tab", className)}
      data-selected={selected ? "true" : undefined}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        className="dw-workspace-tab__trigger"
        onClick={onSelect}
      >
        <Icon name={tab.icon} size={14} />
        <span className="dw-workspace-tab__label">{tab.label}</span>
      </button>
      {onClose && (
        <button
          type="button"
          className="dw-workspace-tab__close"
          aria-label={closeLabel}
          onClick={onClose}
        >
          <Icon name="Close" size={10} />
        </button>
      )}
    </div>
  );
}

export interface ToolTileProps {
  icon: IconName;
  label: string;
  onClick: () => void;
  description?: string;
  className?: string;
}

/** *Tool Tile* (library 614:7222): 132 × 88 square tile on the side workspace new-tab surface. */
export function ToolTile({
  icon,
  label,
  onClick,
  description,
  className,
}: Readonly<ToolTileProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-tool-tile", className)}
      onClick={onClick}
      title={description}
    >
      <span className="dw-tool-tile__icon" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <span className="dw-tool-tile__label">{label}</span>
    </button>
  );
}

export type SideWorkspaceDock = "side" | "bottom" | "full";

export interface SideWorkspaceFrameProps {
  tabs: readonly WorkspaceTabItem[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: () => void;
  newTabLabel: string;
  dock: SideWorkspaceDock;
  onToggleDock: () => void;
  dockLabel: string;
  onToggleExpand: () => void;
  expandLabel: string;
  onPopOut?: () => void;
  popOutLabel?: string;
  onClose?: () => void;
  closeLabel?: string;
  children: ReactNode;
  className?: string;
}

/** *Side Workspace* (library 615:8587): frosted glass container with tab strip & dock controls. */
export function SideWorkspaceFrame({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
  newTabLabel,
  dock,
  onToggleDock,
  dockLabel,
  onToggleExpand,
  expandLabel,
  onPopOut,
  popOutLabel = "Open in window",
  onClose,
  closeLabel = "Close",
  children,
  className,
}: Readonly<SideWorkspaceFrameProps>): React.JSX.Element {
  return (
    <section className={cx("dw-side-workspace", className)} data-dock={dock}>
      <div className="dw-side-workspace__bar">
        <div className="dw-side-workspace__start">
          <div className="dw-side-workspace__tabs" role="tablist">
            {tabs.map((tab) => (
              <WorkspaceTab
                key={tab.id}
                tab={tab}
                selected={tab.id === activeTabId}
                onSelect={() => {
                  onSelectTab(tab.id);
                }}
                {...(tabs.length > 1
                  ? {
                      onClose: () => {
                        onCloseTab(tab.id);
                      },
                    }
                  : {})}
              />
            ))}
          </div>
          {/* Figma tab strip: New tab stays with the tabs, outside the scrollport. */}
          <GlassIconButton icon="Plus" size="SM" label={newTabLabel} onClick={onNewTab} />
        </div>
        <div className="dw-side-workspace__actions">
          <GlassIconButton
            icon={dock === "bottom" ? "Sidebar" : "Panel Bottom"}
            size="SM"
            label={dockLabel}
            onClick={onToggleDock}
          />
          <GlassIconButton
            icon={dock === "full" ? "Collapse" : "Expand"}
            size="SM"
            label={expandLabel}
            onClick={onToggleExpand}
          />
          {onPopOut && (
            <GlassIconButton icon="New Window" size="SM" label={popOutLabel} onClick={onPopOut} />
          )}
          {onClose && (
            <GlassIconButton icon="Close" size="SM" label={closeLabel} onClick={onClose} />
          )}
        </div>
      </div>
      <div className="dw-side-workspace__body">{children}</div>
    </section>
  );
}
