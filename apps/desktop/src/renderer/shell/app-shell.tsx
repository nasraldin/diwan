import type { Run, Runner } from "@diwan/contracts";
import {
  Breadcrumb,
  LanguageSwitch,
  NavItem,
  RunnerItem,
  Sidebar,
  SidebarGroupHeader,
  SidebarSpacer,
} from "@diwan/ui";
import type { ReactNode } from "react";

import auroraBlue from "../assets/aurora-blue.svg";
import auroraCyan from "../assets/aurora-cyan.svg";
import auroraViolet from "../assets/aurora-violet.svg";
import { useT } from "../i18n.js";
import { navigate } from "../route.js";
import { useSidebarMode } from "./sidebar-mode.js";

/** The brand aurora behind every app screen: three blurred brand-colour ellipses (Figma assets). */
export function Aurora({ variant = "app" }: { variant?: "app" }): React.JSX.Element {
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

export interface AppShellProps {
  /** The breadcrumb, from the top level down. */
  trail: readonly ReactNode[];
  /** Machines for the sidebar, with the active runs on each. */
  runners: readonly Runner[];
  runs: readonly Run[];
  /** True on Home. */
  home: boolean;
  /** Content wider than the reading column (the Run view has a rail). */
  children: ReactNode;
}

/**
 * The window (docs/10 §2, docs/12 §5.1): the floating glass sidebar on the start side, the
 * toolbar, and the page. Board, Agents, Usage and Settings have no page yet (their tasks come
 * later), so they show but cannot be opened.
 */
export function AppShell({
  trail,
  runners,
  runs,
  home,
  children,
}: AppShellProps): React.JSX.Element {
  const { t, dir, locale, setLocale } = useT();
  const sidebar = useSidebarMode();
  const collapsed = sidebar.mode === "Collapsed";
  return (
    <div
      className="dw-app"
      data-sidebar={sidebar.mode.toLowerCase()}
      data-overlay={sidebar.overlay || undefined}
    >
      <Aurora />
      <div className="dw-app__sidebar">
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
              active={item.id === "home" && home}
              disabled={item.id !== "home"}
              onClick={() => {
                navigate({ page: "home" });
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
            const state = runner.state !== "online" ? "Offline" : active > 0 ? "Busy" : "Online";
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
