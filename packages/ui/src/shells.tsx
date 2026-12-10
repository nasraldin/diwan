import { type ReactNode, useEffect, useId, useRef } from "react";

import { CapsuleButton } from "./capsule-button.js";
import { cx } from "./cx.js";
import { GlassIconButton } from "./glass-icon-button.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { KeyboardHintRow, type KeyboardHintItem } from "./kbd.js";
import { Divider } from "./primitives.js";

export type ModalSize =
  "358" | "520" | "568" | "640" | "880" | "900" | "960" | "1040" | "1120" | "full";

export interface ModalShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  size?: ModalSize;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  showHeaderDivider?: boolean;
  closeLabel?: string;
  secondaryAction?: {
    label: string;
    icon?: IconName;
    onClick: () => void;
    disabled?: boolean;
  };
  primaryAction?: {
    label: string;
    icon?: IconName;
    onClick: () => void;
    disabled?: boolean;
    tone?: "accent" | "danger";
  };
  children: ReactNode;
  className?: string;
}

/**
 * *Modal Shell* (library 733:1935): built on native `<dialog>` with top-layer backdrop,
 * radius 22, Shadow/LG, optional eyebrow/subtitle/divider and footer actions.
 */
export function ModalShell({
  open,
  onOpenChange,
  size = "568",
  eyebrow,
  title,
  subtitle,
  showHeaderDivider = false,
  closeLabel = "Close",
  secondaryAction,
  primaryAction,
  children,
  className,
}: Readonly<ModalShellProps>): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={cx("dw-modal-shell", className)}
      data-size={size}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? subtitleId : undefined}
      closedby="any"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onOpenChange(false);
      }}
    >
      <div className="dw-modal-shell__surface">
        <header className="dw-modal-shell__header">
          <div className="dw-modal-shell__titles">
            {eyebrow && <p className="dw-modal-shell__eyebrow">{eyebrow}</p>}
            <h2 id={titleId} className="dw-modal-shell__title">
              {title}
            </h2>
            {subtitle && (
              <p id={subtitleId} className="dw-modal-shell__subtitle">
                {subtitle}
              </p>
            )}
          </div>
          <GlassIconButton
            icon="Close"
            size="SM"
            label={closeLabel}
            onClick={() => {
              onOpenChange(false);
            }}
          />
        </header>
        {showHeaderDivider && <Divider />}
        <div className="dw-modal-shell__content">{children}</div>
        {(secondaryAction ?? primaryAction) && (
          <footer className="dw-modal-shell__footer">
            {secondaryAction && (
              <CapsuleButton
                variant="Glass"
                size="MD"
                {...(secondaryAction.icon !== undefined ? { icon: secondaryAction.icon } : {})}
                disabled={secondaryAction.disabled}
                onClick={secondaryAction.onClick}
              >
                {secondaryAction.label}
              </CapsuleButton>
            )}
            {primaryAction && (
              <CapsuleButton
                variant="Prominent"
                size="MD"
                {...(primaryAction.icon !== undefined ? { icon: primaryAction.icon } : {})}
                disabled={primaryAction.disabled}
                onClick={primaryAction.onClick}
              >
                {primaryAction.label}
              </CapsuleButton>
            )}
          </footer>
        )}
      </div>
    </dialog>
  );
}

export interface SettingsSectionItem {
  readonly id: string;
  readonly group: "you" | "workspace";
  readonly icon: IconName;
  readonly label: string;
  readonly keywords?: string;
}

export interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  youGroupLabel: string;
  workspaceGroupLabel: string;
  searchPlaceholder: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchResults?: ReactNode;
  sections: readonly SettingsSectionItem[];
  activeSectionId: string;
  onSelectSection: (id: string) => void;
  showBack?: boolean;
  backLabel?: string;
  onBack?: () => void;
  closeLabel: string;
  children: ReactNode;
  className?: string;
}

/**
 * *Settings Modal* (library 338:42660): 1040 × 780 two-pane modal with searchable You &
 * Workspace section list and scrollable content column.
 */
export function SettingsModal({
  open,
  onOpenChange,
  title,
  youGroupLabel,
  workspaceGroupLabel,
  searchPlaceholder,
  searchQuery,
  onSearchChange,
  searchResults,
  sections,
  activeSectionId,
  onSelectSection,
  showBack = false,
  backLabel = "Back",
  onBack,
  closeLabel,
  children,
  className,
}: Readonly<SettingsModalProps>): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const query = searchQuery.trim().toLowerCase();
  const showResults = query !== "" && searchResults !== undefined;
  const matches = (item: SettingsSectionItem) =>
    showResults ||
    query === "" ||
    item.label.toLowerCase().includes(query) ||
    (item.keywords?.toLowerCase().includes(query) ?? false);

  const youItems = sections.filter((s) => s.group === "you" && matches(s));
  const workspaceItems = sections.filter((s) => s.group === "workspace" && matches(s));

  return (
    <dialog
      ref={ref}
      className={cx("dw-modal-shell dw-settings-modal", className)}
      data-size="1040"
      aria-labelledby={titleId}
      closedby="any"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onOpenChange(false);
      }}
    >
      <div className="dw-settings-modal__surface">
        <aside className="dw-settings-modal__sidebar" aria-label={title}>
          <div className="dw-settings-modal__sidebar-head">
            <h2 id={titleId} className="dw-settings-modal__title">
              {title}
            </h2>
          </div>
          <label className="dw-settings-modal__search">
            <Icon name="Search" size={16} />
            <input
              type="search"
              value={searchQuery}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              onChange={(e) => {
                onSearchChange(e.currentTarget.value);
              }}
            />
          </label>
          <div className="dw-settings-modal__nav">
            {youItems.length > 0 && (
              <>
                <p className="dw-settings-modal__group-label">{youGroupLabel}</p>
                {youItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="dw-settings-modal__nav-item"
                    aria-current={!showResults && activeSectionId === item.id ? "page" : undefined}
                    onClick={() => {
                      onSelectSection(item.id);
                    }}
                  >
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </>
            )}
            {workspaceItems.length > 0 && (
              <>
                <p className="dw-settings-modal__group-label">{workspaceGroupLabel}</p>
                {workspaceItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="dw-settings-modal__nav-item"
                    aria-current={!showResults && activeSectionId === item.id ? "page" : undefined}
                    onClick={() => {
                      onSelectSection(item.id);
                    }}
                  >
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </aside>
        <section className="dw-settings-modal__main">
          <div className="dw-settings-modal__top">
            {showBack && onBack ? (
              <GlassIconButton
                icon="Chevron Left"
                size="SM"
                label={backLabel}
                onClick={onBack}
                className="dw-rtl-flip"
              />
            ) : (
              <span />
            )}
            <GlassIconButton
              icon="Close"
              size="SM"
              label={closeLabel}
              onClick={() => {
                onOpenChange(false);
              }}
            />
          </div>
          <div className="dw-settings-modal__content">{showResults ? searchResults : children}</div>
        </section>
      </div>
    </dialog>
  );
}

export interface SideSheetShellProps {
  open: boolean;
  onClose: () => void;
  itemKey?: string;
  title: string;
  onOpenFull?: () => void;
  openFullLabel?: string;
  onMore?: () => void;
  moreLabel?: string;
  closeLabel?: string;
  width?: 600 | 640;
  children: ReactNode;
  className?: string;
}

/** *Side Sheet Shell* (library 734:1809): trailing sheet overlay with header controls. */
export function SideSheetShell({
  open,
  onClose,
  itemKey,
  title,
  onOpenFull,
  openFullLabel = "Open full view",
  onMore,
  moreLabel = "More options",
  closeLabel = "Close",
  width = 640,
  children,
  className,
}: Readonly<SideSheetShellProps>): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close(): void {
    ref.current?.close();
    onClose();
  }

  return (
    <dialog
      ref={ref}
      className="dw-side-sheet-overlay"
      data-width={width}
      aria-label={title}
      closedby="any"
      onCancel={(event) => {
        if (event.currentTarget !== event.target) return;
        event.preventDefault();
        close();
      }}
    >
      {open && (
        <aside className={cx("dw-side-sheet", className)} aria-label={title}>
          <header className="dw-side-sheet__header">
            {itemKey && <span className="dw-side-sheet__key dw-mono dw-ltr">{itemKey}</span>}
            <h2 className="dw-side-sheet__title">{title}</h2>
            <div className="dw-side-sheet__actions">
              {onOpenFull && (
                <GlassIconButton
                  icon="External"
                  size="SM"
                  label={openFullLabel}
                  onClick={onOpenFull}
                />
              )}
              {onMore && (
                <GlassIconButton icon="More" size="SM" label={moreLabel} onClick={onMore} />
              )}
              <GlassIconButton icon="Close" size="SM" label={closeLabel} onClick={close} />
            </div>
          </header>
          <div className="dw-side-sheet__body">{children}</div>
        </aside>
      )}
    </dialog>
  );
}

export interface SidePanelShellProps {
  activeTab: "inbox" | "assistant";
  onSelectTab: (tab: "inbox" | "assistant") => void;
  inboxLabel: string;
  inboxCount?: number;
  assistantLabel: string;
  onExpand?: () => void;
  expandLabel?: string;
  expanded?: boolean;
  onOpenWindow?: () => void;
  openWindowLabel?: string;
  onClose: () => void;
  closeLabel?: string;
  header?: ReactNode;
  footer?: ReactNode;
  keyboardHints?: readonly KeyboardHintItem[];
  children: ReactNode;
  className?: string;
}

/** *Side Panel Shell* (library 734:2231): docked trailing panel for Inbox & Assistant. */
export function SidePanelShell({
  activeTab,
  onSelectTab,
  inboxLabel,
  inboxCount,
  assistantLabel,
  onExpand,
  expandLabel = "Expand",
  expanded = false,
  onOpenWindow,
  openWindowLabel = "Open in window",
  onClose,
  closeLabel = "Close",
  header,
  footer,
  keyboardHints,
  children,
  className,
}: Readonly<SidePanelShellProps>): React.JSX.Element {
  return (
    <aside
      className={cx("dw-side-panel", className)}
      data-panel={activeTab}
      data-expanded={expanded ? "true" : undefined}
    >
      <div className="dw-side-panel__tabs-wrap">
        <div className="dw-side-panel__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className="dw-side-panel__tab"
            aria-selected={activeTab === "inbox"}
            onClick={() => {
              onSelectTab("inbox");
            }}
          >
            <Icon name="Inbox" size={16} />
            <span>{inboxLabel}</span>
            {inboxCount !== undefined && inboxCount > 0 && (
              <span className="dw-side-panel__badge dw-mono">{inboxCount}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            className="dw-side-panel__tab"
            aria-selected={activeTab === "assistant"}
            onClick={() => {
              onSelectTab("assistant");
            }}
          >
            <Icon name="Sparkle" size={16} />
            <span>{assistantLabel}</span>
          </button>
        </div>
        <div className="dw-side-panel__win-actions">
          {onExpand && (
            <GlassIconButton
              icon={expanded ? "Collapse" : "Expand"}
              size="SM"
              label={expandLabel}
              onClick={onExpand}
            />
          )}
          {onOpenWindow && (
            <GlassIconButton
              icon="New Window"
              size="SM"
              label={openWindowLabel}
              onClick={onOpenWindow}
            />
          )}
          <GlassIconButton icon="Close" size="SM" label={closeLabel} onClick={onClose} />
        </div>
      </div>
      {header}
      <div className="dw-side-panel__content">{children}</div>
      {footer && <div className="dw-side-panel__footer">{footer}</div>}
      {keyboardHints && keyboardHints.length > 0 && <KeyboardHintRow hints={keyboardHints} />}
    </aside>
  );
}
