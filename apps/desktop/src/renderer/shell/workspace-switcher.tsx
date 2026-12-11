import { Icon, LogoSymbol } from "@diwan/ui";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { useT } from "../i18n.js";
import { navigate } from "../route.js";
import { setupChecklist } from "../screens/overview-setup.js";
import { useShell } from "./shell-context.js";

function menuPosition(key: string, current: number, count: number): number | undefined {
  switch (key) {
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowUp":
      return current <= 0 ? count - 1 : current - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return undefined;
  }
}

export function WorkspaceSwitcher({
  appLevel,
  collapsed,
}: Readonly<{ appLevel: boolean; collapsed: boolean }>): React.JSX.Element | null {
  const { t } = useT();
  const { activeWorkspace, workspaces, inventoryLoaded, runners, accounts, setActiveWorkspaceId } =
    useShell();
  const buttonId = useId();
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || collapsed) return;
    const selected = menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    const first = menu.current?.querySelector("button");
    (selected ?? first ?? menu.current)?.focus();
  }, [open, collapsed]);

  const closeMenu = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      return;
    }
    const items = Array.from(event.currentTarget.querySelectorAll("button"));
    const active = document.activeElement;
    const current = active instanceof HTMLButtonElement ? items.indexOf(active) : -1;
    const next = menuPosition(event.key, current, items.length);
    if (next === undefined) return;
    event.preventDefault();
    items[next]?.focus();
  };

  if (collapsed) return null;
  const setup = inventoryLoaded ? setupChecklist(runners, accounts) : null;
  const workspaceName = activeWorkspace?.name ?? t("workspace.defaultName");

  return (
    <div
      className="dw-workspace-switcher-wrap"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        id={buttonId}
        type="button"
        className="dw-workspace-switcher"
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        onClick={() => {
          setOpen((was) => !was);
        }}
      >
        {appLevel ? (
          <LogoSymbol size={24} />
        ) : (
          <span className="dw-workspace-switcher__badge">
            {(activeWorkspace?.name ?? t("about.appName")).slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="dw-workspace-switcher__text">
          <span className="dw-workspace-switcher__name">
            {appLevel ? t("about.appName") : workspaceName}
          </span>
          {!appLevel && setup !== null && !setup.complete && (
            <span className="dw-workspace-switcher__meta">
              {t("workspace.settingUp", { completed: setup.completed, total: setup.total })}
            </span>
          )}
        </span>
        <Icon name="Chevron Down" size={14} className="dw-workspace-switcher__chev" />
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          className="dw-workspace-popover"
          role="menu"
          tabIndex={-1}
          aria-labelledby={buttonId}
          onKeyDown={onMenuKey}
        >
          {workspaces.map((workspace) => {
            const selected = workspace.id === activeWorkspace?.id;
            return (
              <button
                key={workspace.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={-1}
                className="dw-workspace-popover__item"
                data-active={selected ? "true" : undefined}
                onClick={() => {
                  setActiveWorkspaceId(workspace.id);
                  closeMenu();
                  if (appLevel) navigate({ page: "overview" });
                }}
              >
                <span>{workspace.name}</span>
                {selected && <Icon name="Check" size={14} />}
              </button>
            );
          })}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="dw-workspace-popover__item dw-workspace-popover__action"
            onClick={() => {
              closeMenu();
              navigate({ page: "workspaces" });
            }}
          >
            <Icon name="Settings" size={14} />
            <span>{t("workspace.manageAll")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
