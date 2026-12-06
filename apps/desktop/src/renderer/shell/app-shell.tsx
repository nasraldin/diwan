import type { Run, Runner } from "@diwan/contracts";
import {
  Breadcrumb,
  type BreadcrumbItem,
  LanguageSwitch,
  NavItem,
  RunnerItem,
  Sidebar,
  SidebarGroupHeader,
  SidebarSpacer,
} from "@diwan/ui";
import { type ReactNode, useEffect, useRef } from "react";

import auroraBlue from "../assets/aurora-blue.svg";
import auroraCyan from "../assets/aurora-cyan.svg";
import auroraViolet from "../assets/aurora-violet.svg";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { navigate } from "../route.js";
import { useSidebarMode } from "./sidebar-mode.js";

/** The brand aurora behind every app screen: three blurred brand-colour ellipses (Figma assets). */
export function Aurora({ variant = "app" }: Readonly<{ variant?: "app" }>): React.JSX.Element {
  return (
    <div className="dw-app-aurora" data-variant={variant} aria-hidden="true">
      <img className="dw-app-aurora__violet" src={auroraViolet} alt="" />
      <img className="dw-app-aurora__cyan" src={auroraCyan} alt="" />
      <img className="dw-app-aurora__blue" src={auroraBlue} alt="" />
    </div>
  );
}

const NAV = [
  { id: "home", icon: "Home", key: "nav.home" },
  { id: "board", icon: "Board", key: "nav.board" },
  { id: "agents", icon: "Agent", key: "nav.agents" },
  { id: "usage", icon: "Usage", key: "nav.usage" },
  { id: "settings", icon: "Settings", key: "nav.settings" },
] as const;

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex="0"]';

/**
 * While the sidebar is open as an overlay (narrow windows), focus stays in it: it moves in on
 * opening, Tab and Shift-Tab wrap inside it, and closing it (Escape, the scrim, a destination)
 * gives focus back to where it was.
 */
function useOverlayFocus(open: boolean, container: React.RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const root = container.current;
    if (!open || root === null) return;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = () => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
    focusables()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusables();
      const first = items[0];
      const last = items.at(-1);
      if (first === undefined || last === undefined) return;
      const inside = root.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      returnTo?.focus();
    };
  }, [open, container]);
}

export interface AppShellProps {
  /** The breadcrumb, from the top level down. */
  trail: readonly BreadcrumbItem[];
  /** Machines for the sidebar, with the active runs on each. */
  runners: readonly Runner[];
  runs: readonly Run[];
  /** True on Home. */
  home: boolean;
  /** The top-level view open other than Home (Usage), for the sidebar. */
  current?: "usage";
  /** Content wider than the reading column (the Run view has a rail). */
  children: ReactNode;
}

/**
 * The window (docs/10 §2, docs/12 §5.1): the floating glass sidebar on the start side, the
 * toolbar, and the page. Board, Agents and Settings have no page yet (their tasks come later),
 * so they show but cannot be opened.
 */
export function AppShell({
  trail,
  runners,
  runs,
  home,
  current,
  children,
}: Readonly<AppShellProps>): React.JSX.Element {
  const { t, dir, locale, setLocale } = useT();
  const sidebar = useSidebarMode();
  const collapsed = sidebar.mode === "Collapsed";
  const sidebarRef = useRef<HTMLDivElement>(null);
  useOverlayFocus(sidebar.overlay, sidebarRef);
  // The macOS window controls follow the sidebar as it is drawn (docs/12 §5.1). The overlay of
  // a narrow window is the expanded sidebar, though the page keeps the collapsed width. Screens
  // without this shell have no rail, so leaving it puts the controls back.
  useEffect(() => {
    void desktop.window.setSidebarMode(collapsed ? "collapsed" : "expanded");
  }, [collapsed]);
  useEffect(
    () => () => {
      void desktop.window.setSidebarMode("expanded");
    },
    [],
  );
  return (
    <div
      className="dw-app"
      data-sidebar={sidebar.mode.toLowerCase()}
      data-overlay={sidebar.overlay || undefined}
    >
      <Aurora />
      <div className="dw-app__sidebar" ref={sidebarRef}>
        <Sidebar
          mode={sidebar.mode}
          direction={dir}
          label={t("shell.sidebar.label")}
          toggleLabel={t(collapsed ? "shell.sidebar.expand" : "shell.sidebar.collapse")}
          onToggle={sidebar.toggle}
        >
          {NAV.map((item) => (
            <NavItem
              key={item.id}
              mode={sidebar.mode}
              icon={item.icon}
              label={t(item.key)}
              active={(item.id === "home" && home) || item.id === current}
              disabled={item.id !== "home" && item.id !== "usage"}
              onClick={() => {
                navigate({ page: item.id === "usage" ? "usage" : "home" });
                sidebar.closeOverlay();
              }}
            />
          ))}
          <SidebarSpacer />
          {runners.length > 0 && (
            <SidebarGroupHeader mode={sidebar.mode} label={t("shell.machines")} />
          )}
          {runners.map((runner) => {
            const active = runs.filter((run) => run.runnerId === runner.id).length;
            let state: "Offline" | "Busy" | "Online";
            if (runner.state !== "online") state = "Offline";
            else if (active > 0) state = "Busy";
            else state = "Online";
            return (
              <RunnerItem
                key={runner.id}
                mode={sidebar.mode}
                name={runner.name}
                meta={t("runner.runs", { count: active })}
                state={state}
                stateLabel={t(`runner.state.${state.toLowerCase()}`)}
                icon={runner.os === "macos" ? "Laptop" : "Server"}
              />
            );
          })}
        </Sidebar>
      </div>
      {sidebar.overlay && (
        <button
          type="button"
          className="dw-app__scrim"
          aria-label={t("shell.sidebar.collapse")}
          onClick={sidebar.closeOverlay}
        />
      )}
      <header className="dw-app__toolbar">
        <Breadcrumb items={trail} label={t("shell.breadcrumb")} direction={dir} />
        <LanguageSwitch
          value={locale}
          label={t("shell.language")}
          onChange={(next) => {
            void setLocale(next);
          }}
        />
      </header>
      <main className="dw-app__page">{children}</main>
    </div>
  );
}
