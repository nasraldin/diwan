import type { Run, Runner } from "@diwan/contracts";
import {
  AccountMenu,
  Avatar,
  Breadcrumb,
  type BreadcrumbItem,
  CommandPalette,
  type CommandPaletteItem,
  GlassIconButton,
  Icon,
  InlineAlert,
  LogoSymbol,
  MachinesMenu,
  ModalShell,
  NavItem,
  Sidebar,
  SidebarGroupHeader,
  SidebarSpacer,
  Toast,
  WindowBackdrop,
  WindowControls,
} from "@diwan/ui";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { displayText } from "../agent-text.js";
import { characterNameKey } from "../assistant-character.js";
import { CharacterMark } from "../character-mark.js";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { agentOf, badgeOf, isLive } from "../present.js";
import { installationPreviewRoutes, navigate } from "../route.js";
import { setupChecklist } from "../screens/overview-setup.js";
import { SettingsModalContainer } from "../screens/settings-modal.js";
import { StartRunDialog } from "../start-run.js";
import { useUiPrefs } from "../ui-prefs.js";
import { desktopWorkflowIds, desktopWorkflows } from "../workflow-routes.js";
import { useShell } from "./shell-context.js";
import { useShellChromeContext } from "./shell-chrome.js";
import { useSidebarMode } from "./sidebar-mode.js";
import { DockedSidePanel, DockedSideWorkspace } from "./side-panels.js";

export type AppSectionId =
  | "home"
  | "overview"
  | "board"
  | "agents"
  | "usage"
  | "library"
  | "workspaces"
  | "system"
  | "members"
  | "machines"
  | "app-usage"
  | "app-settings";

const WORKSPACE_NAV: readonly {
  id: AppSectionId;
  icon: "Home" | "Rocket" | "Board" | "Agent" | "Usage" | "File Code";
  key: string;
}[] = [
  { id: "home", icon: "Home", key: "nav.home" },
  { id: "overview", icon: "Rocket", key: "nav.overview" },
  { id: "board", icon: "Board", key: "nav.board" },
  { id: "agents", icon: "Agent", key: "nav.agents" },
  { id: "usage", icon: "Usage", key: "nav.usage" },
  { id: "library", icon: "File Code", key: "nav.library" },
];

const APP_NAV = [
  { id: "workspaces", icon: "Workspace", key: "nav.workspaces" },
  { id: "system", icon: "Server", key: "nav.system" },
  { id: "members", icon: "User", key: "nav.members" },
  { id: "machines", icon: "Laptop", key: "shell.machines" },
  { id: "app-usage", icon: "Usage", key: "nav.usage" },
  { id: "app-settings", icon: "Settings", key: "nav.settings" },
] as const;

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex="0"]';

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
  /** The breadcrumb, from the top level down (overridden by {@link ShellChromeProvider}). */
  trail?: readonly BreadcrumbItem[];
  /** Optional explicit runners override. */
  runners?: readonly Runner[];
  /** Optional explicit runs override. */
  runs?: readonly Run[];
  /** True on Home. */
  home?: boolean;
  /** The active section highlight. */
  current?: AppSectionId;
  children: ReactNode;
}

/**
 * Full Figma App Shell (library 905:3790):
 * WindowBackdrop + Sidebar (Workspace / Project + MachinesRow + AccountRow + Popovers)
 * + Frosted Toolbar (Breadcrumb, Search ⌘K, Pause/Resume ⌘⇧P, Ask Assistant ⌘J, Notifications, Side workspace)
 * + Main Page + Docked Side Panel / Side Workspace + Global Modals.
 */
export function AppShell({
  trail: trailProp = [],
  runners: runnersProp,
  runs: runsProp,
  home: homeProp = false,
  current: currentProp,
  children,
}: Readonly<AppShellProps>): React.JSX.Element {
  const { t, dir, locale, setLocale } = useT();
  const { prefs, setUiPrefs, openSettings, settingsOpen } = useUiPrefs();
  const shell = useShell();
  const bulkRunCount = shell.confirmResume ? shell.pausedRunCount : shell.liveRunCount;
  const bulkBody = shell.confirmResume ? "shell.resumeModal.body" : "shell.pauseModal.body";
  const hasControllableRuns = shell.liveRunCount > 0 || shell.pausedRunCount > 0;
  const chromeCtx = useShellChromeContext();
  const trail = chromeCtx?.chrome.trail ?? trailProp;
  const home = chromeCtx?.chrome.home ?? homeProp;
  const current = chromeCtx?.chrome.current ?? currentProp;
  const appLevel = chromeCtx?.chrome.appLevel ?? false;
  const workspacePreview = chromeCtx?.chrome.workspacePreview === true;
  const sidebar = useSidebarMode();
  const collapsed = sidebar.mode === "Collapsed";
  const sidebarRef = useRef<HTMLDivElement>(null);
  const askPanelRef = useRef<HTMLDivElement>(null);
  const askOverlayOpen = shell.sidePanel !== null;
  useOverlayFocus(sidebar.overlay, sidebarRef);
  useOverlayFocus(askOverlayOpen, askPanelRef);

  const runners = chromeCtx?.chrome.runners ?? runnersProp ?? shell.runners;
  const runs = chromeCtx?.chrome.runs ?? runsProp ?? shell.runs ?? [];
  const iconOnly = prefs.toolbarLabels === "icon-only";
  const assistantName = t(characterNameKey(prefs.character));
  const askLabel = t("assistant.askNamed", { name: assistantName });

  const [machinesMenuOpen, setMachinesMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const machinesTriggerRef = useRef<HTMLButtonElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [assistantQuery, setAssistantQuery] = useState("");

  useEffect(() => {
    void desktop.window.setSidebarMode(collapsed ? "collapsed" : "expanded");
  }, [collapsed]);
  useEffect(
    () => () => {
      void desktop.window.setSidebarMode("expanded");
    },
    [],
  );

  // Keyboard shortcuts for Settings (⌘,) and Escape to dismiss Ask/Inbox overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        openSettings();
        return;
      }
      if (e.key === "Escape" && askOverlayOpen) {
        e.preventDefault();
        shell.setSidePanel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [openSettings, askOverlayOpen, shell.setSidePanel]);

  const setup = shell.inventoryLoaded ? setupChecklist(shell.runners, shell.accounts) : null;
  const activeNav = home ? "home" : current;
  const liveCount = shell.liveRunCount;
  const onlineRunners = runners.filter((r) => r.state === "online").length;

  let machineDotStatus: "running" | "idle" | "offline" = "offline";
  if (onlineRunners > 0) {
    machineDotStatus = liveCount > 0 ? "running" : "idle";
  }

  const paletteItems = useMemo<CommandPaletteItem[]>(() => {
    const needsYouIds = new Set(shell.needsYouRuns.map(({ id }) => id));
    const runItems = new Map<string, Run>();
    for (const run of [...shell.needsYouRuns, ...runs, ...shell.recentRuns]) {
      if (!runItems.has(run.id)) runItems.set(run.id, run);
    }
    const runCommands = [...runItems.values()].map<CommandPaletteItem>((run) => ({
      id: `run-${run.id}`,
      group: t(needsYouIds.has(run.id) ? "palette.group.suggestions" : "palette.group.runs"),
      icon: "Board",
      tile: needsYouIds.has(run.id) ? "orange" : "indigo",
      title: displayText(run.title || run.branch),
      subtitle: `${run.taskKey} · ${t(badgeOf(run.state).key)} · ${agentOf(run.adapter).name}`,
      keywords: run.branch,
      matchKey: run.taskKey,
      onSelect: () => {
        navigate({ page: "run", runId: run.id });
      },
    }));
    const items: CommandPaletteItem[] = [
      ...runCommands.filter((item) => item.group === t("palette.group.suggestions")),
      {
        id: "nav-home",
        group: t("palette.group.navigate"),
        icon: "Home",
        title: t("nav.home"),
        shortcut: "G H",
        onSelect: () => {
          navigate({ page: "home" });
        },
      },
      {
        id: "nav-overview",
        group: t("palette.group.navigate"),
        icon: "Rocket",
        title: t("nav.overview"),
        onSelect: () => {
          navigate({ page: "overview" });
        },
      },
      {
        id: "nav-board",
        group: t("palette.group.navigate"),
        icon: "Board",
        title: t("nav.board"),
        onSelect: () => {
          navigate({ page: "board" });
        },
      },
      {
        id: "nav-agents",
        group: t("palette.group.navigate"),
        icon: "Agent",
        title: t("nav.agents"),
        onSelect: () => {
          navigate({ page: "agents" });
        },
      },
      {
        id: "nav-usage",
        group: t("palette.group.navigate"),
        icon: "Usage",
        title: t("nav.usage"),
        onSelect: () => {
          navigate({ page: "usage" });
        },
      },
      {
        id: "nav-library",
        group: t("palette.group.navigate"),
        icon: "File Code",
        title: t("nav.library"),
        onSelect: () => {
          navigate({ page: "library" });
        },
      },
      {
        id: "nav-system",
        group: t("palette.group.navigate"),
        icon: "Server",
        title: t("nav.system"),
        onSelect: () => {
          navigate({ page: "system" });
        },
      },
      {
        id: "act-new-project",
        group: t("palette.group.actions"),
        icon: "Plus",
        title: t("wizard.title"),
        shortcut: "⌘N",
        onSelect: () => {
          navigate({ page: "new-project" });
        },
      },
      {
        id: "nav-design-preview",
        group: t("palette.group.navigate"),
        icon: "Eye",
        title: t("designPreview.title"),
        onSelect: () => {
          navigate({ page: "design" });
        },
      },
      {
        id: "act-plan-feature",
        group: t("palette.group.actions"),
        icon: "Sparkle",
        title: t("dashboardPreview.planAction"),
        subtitle: t("designPreview.sample"),
        onSelect: () => {
          navigate({ page: "workflow", screen: "plan-feature" });
        },
      },
      {
        id: "nav-languages",
        group: t("palette.group.navigate"),
        icon: "Globe",
        title: t("languagesPreview.page.home"),
        subtitle: t("desktopWorkflow.sample"),
        onSelect: () => {
          navigate({ page: "workflow", screen: "languages" });
        },
      },
      {
        id: "nav-reference",
        group: t("palette.group.navigate"),
        icon: "Eye",
        title: t("desktopWorkflow.references"),
        onSelect: () => {
          navigate({ page: "workflow", screen: "cover" });
        },
      },
      {
        id: "act-start-run",
        group: t("palette.group.actions"),
        icon: "Play",
        title: t("home.action.startRun"),
        onSelect: () => {
          shell.setStartRunOpen(true);
        },
      },
      {
        id: "act-pause-runs",
        group: t("palette.group.actions"),
        icon: shell.globalPaused ? "Play" : "Pause",
        title: t(shell.globalPaused ? "shell.resumeAll" : "shell.pauseAll"),
        shortcut: "⌘⇧P",
        onSelect: () => {
          shell.setPauseConfirmOpen(true);
        },
      },
      {
        id: "act-settings",
        group: t("palette.group.actions"),
        icon: "Settings",
        title: t("nav.settings"),
        shortcut: "⌘,",
        onSelect: () => {
          openSettings();
        },
      },
      {
        id: "act-appearance",
        group: t("palette.group.actions"),
        icon: "Eye",
        title: t("prefs.nav.appearance"),
        onSelect: () => {
          openSettings("appearance");
        },
      },
      {
        id: "act-side-ws",
        group: t("palette.group.actions"),
        icon: "Terminal",
        title: t("sideWorkspace.toggle"),
        onSelect: () => {
          shell.setSideWorkspaceOpen(!shell.sideWorkspaceOpen);
        },
      },
      {
        id: "act-lang",
        group: t("palette.group.actions"),
        icon: "Globe",
        title: t("shell.languageToggle"),
        onSelect: () => void setLocale(locale === "en" ? "ar" : "en"),
      },
      {
        id: "act-theme-toggle",
        group: t("palette.group.actions"),
        icon: "Eye",
        title: t("appearance.toggleDark"),
        onSelect: () => void setUiPrefs({ theme: prefs.theme === "dark" ? "light" : "dark" }),
      },
    ];

    items.push(...runCommands.filter((item) => item.group !== t("palette.group.suggestions")));

    for (const ws of shell.workspaces) {
      items.push({
        id: `ws-${ws.id}`,
        group: t("palette.group.workspaces"),
        icon: "Folder",
        title: ws.name,
        subtitle: ws.defaultPresetId,
        onSelect: () => {
          shell.setActiveWorkspaceId(ws.id);
          navigate({ page: "overview" });
        },
      });
    }

    if (paletteQuery.trim() !== "") {
      for (const id of desktopWorkflowIds) {
        const [, , label, icon] = desktopWorkflows[id];
        const name = t(label);
        items.push({
          id: `workflow-${id}`,
          group: t("desktopWorkflow.examples"),
          title: t("desktopWorkflow.command", { name }),
          keywords: name,
          icon,
          onSelect: () => {
            navigate({ page: "workflow", screen: id });
          },
        });
      }
    }
    return items;
  }, [t, shell, openSettings, setLocale, locale, setUiPrefs, prefs.theme, runs, paletteQuery]);

  const ownerInitial = shell.ownerName.trim().slice(0, 1).toUpperCase() || "Y";
  // Only the Side Workspace may permanently split the page. Ask/Inbox always float.
  const sideDockedLayout = !shell.sideWorkspaceOpen
    ? "none"
    : shell.sideWorkspaceDock === "bottom"
      ? "bottom"
      : shell.sideWorkspaceDock === "full"
        ? "full"
        : "side";

  return (
    <div
      className="dw-app"
      data-sidebar={sidebar.mode.toLowerCase()}
      data-overlay={sidebar.overlay || undefined}
      data-side-panel={sideDockedLayout}
      data-ask-overlay={askOverlayOpen || undefined}
      data-ask-expanded={(askOverlayOpen && shell.sidePanelExpanded) || undefined}
    >
      <WindowBackdrop kind={prefs.backdrop} imageUrl={prefs.backdropImage ?? undefined} />

      <div className="dw-app__sidebar" ref={sidebarRef}>
        <Sidebar
          mode={sidebar.mode}
          direction={dir}
          label={t("shell.sidebar.label")}
          toggleLabel={t(collapsed ? "shell.sidebar.expand" : "shell.sidebar.collapse")}
          onToggle={sidebar.toggle}
        >
          {desktop.window.platform !== "darwin" && (
            <div className="dw-sidebar__controls">
              <WindowControls
                onClose={() => void desktop.window.action("close")}
                onMinimize={() => void desktop.window.action("minimize")}
                onMaximize={() => void desktop.window.action("maximize")}
                closeLabel={t("window.close")}
                minimizeLabel={t("window.minimize")}
                maximizeLabel={t("window.maximize")}
              />
            </div>
          )}

          {!collapsed && (
            <div className="dw-workspace-switcher-wrap">
              <button
                type="button"
                className="dw-workspace-switcher"
                aria-expanded={workspaceMenuOpen}
                onClick={() => {
                  setWorkspaceMenuOpen((o) => !o);
                }}
              >
                {appLevel ? (
                  <LogoSymbol size={24} />
                ) : (
                  <span className="dw-workspace-switcher__badge">
                    {(shell.activeWorkspace?.name ?? t("about.appName")).slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="dw-workspace-switcher__text">
                  <span className="dw-workspace-switcher__name">
                    {appLevel
                      ? t("about.appName")
                      : (shell.activeWorkspace?.name ?? t("workspace.defaultName"))}
                  </span>
                  {!appLevel && setup !== null && !setup.complete && (
                    <span className="dw-workspace-switcher__meta">
                      {t("workspace.settingUp", {
                        completed: setup.completed,
                        total: setup.total,
                      })}
                    </span>
                  )}
                </span>
                <Icon name="Chevron Down" size={14} className="dw-workspace-switcher__chev" />
              </button>
              {workspaceMenuOpen && (
                <div className="dw-workspace-popover" role="menu">
                  {shell.workspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      role="menuitem"
                      className="dw-workspace-popover__item"
                      data-active={ws.id === shell.activeWorkspace?.id ? "true" : undefined}
                      onClick={() => {
                        shell.setActiveWorkspaceId(ws.id);
                        setWorkspaceMenuOpen(false);
                        if (appLevel) navigate({ page: "overview" });
                      }}
                    >
                      <span>{ws.name}</span>
                      {ws.id === shell.activeWorkspace?.id && <Icon name="Check" size={14} />}
                    </button>
                  ))}
                  <button
                    type="button"
                    role="menuitem"
                    className="dw-workspace-popover__item dw-workspace-popover__action"
                    onClick={() => {
                      setWorkspaceMenuOpen(false);
                      navigate({ page: "workspaces" });
                    }}
                  >
                    <Icon name="Settings" size={14} />
                    <span>{t("workspace.manageAll")}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {(appLevel ? APP_NAV : WORKSPACE_NAV).map((item) => (
            <NavItem
              key={item.id}
              mode={sidebar.mode}
              icon={item.icon}
              label={t(item.key)}
              active={activeNav === item.id}
              {...(workspacePreview && collapsed ? { title: t(item.key) } : {})}
              {...(item.id === "agents" && liveCount > 0 ? { count: String(liveCount) } : {})}
              onClick={() => {
                if (chromeCtx?.chrome.previewNavigation && item.id in installationPreviewRoutes) {
                  navigate({
                    page: "design",
                    screen:
                      installationPreviewRoutes[item.id as keyof typeof installationPreviewRoutes],
                  });
                } else {
                  navigate({ page: item.id });
                }
                sidebar.closeOverlay();
              }}
            />
          ))}
          {appLevel && collapsed && (
            <NavItem
              mode={sidebar.mode}
              icon="Home"
              label={t("nav.overview")}
              active={false}
              onClick={() => {
                navigate({ page: "overview" });
                sidebar.closeOverlay();
              }}
            />
          )}
          {!appLevel && (
            <>
              <NavItem
                mode={sidebar.mode}
                icon="Settings"
                label={t("nav.settings")}
                active={current === "app-settings" || settingsOpen}
                onClick={() => {
                  openSettings();
                  sidebar.closeOverlay();
                }}
              />

              {workspacePreview && (
                <div className="dw-preview-sidebar-projects">
                  <SidebarGroupHeader mode={sidebar.mode} label={t("prefs.nav.projects")} />
                  {[
                    { name: "Ajrly", icon: "Rocket", count: "2" },
                    { name: "Auvra", icon: "Board", count: "1" },
                  ].map(({ name, icon, count }) => (
                    <NavItem
                      key={name}
                      mode={sidebar.mode}
                      icon={icon as "Rocket" | "Board"}
                      label={name}
                      count={count}
                      onClick={() => {
                        navigate({ page: "design", screen: "board" });
                        sidebar.closeOverlay();
                      }}
                    />
                  ))}
                  {collapsed && (
                    <div className="dw-preview-project-flyout" aria-label={t("prefs.nav.projects")}>
                      <SidebarGroupHeader mode="Expanded" label={t("prefs.nav.projects")} />
                      {["Ajrly", "Auvra"].map((name) => (
                        <NavItem
                          key={name}
                          icon="Board"
                          label={name}
                          onClick={() => {
                            navigate({ page: "design", screen: "board" });
                          }}
                        />
                      ))}
                      <NavItem
                        icon="Plus"
                        label={t("wizard.nav")}
                        onClick={() => {
                          navigate({ page: "design", screen: "project-creation" });
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="dw-sidebar__divider-space" />
              <SidebarGroupHeader mode={sidebar.mode} label={t("shell.group.manage")} />

              <NavItem
                mode={sidebar.mode}
                icon="Plus"
                label={t("wizard.nav")}
                active={false}
                onClick={() => {
                  navigate({ page: "new-project" });
                  sidebar.closeOverlay();
                }}
              />
              <NavItem
                mode={sidebar.mode}
                icon="Server"
                label={t("nav.system")}
                active={activeNav === "system"}
                onClick={() => {
                  navigate({ page: "system" });
                  sidebar.closeOverlay();
                }}
              />
            </>
          )}

          <SidebarSpacer />

          <button
            ref={machinesTriggerRef}
            type="button"
            className="dw-machines-row"
            data-mode={sidebar.mode.toLowerCase()}
            aria-expanded={machinesMenuOpen}
            aria-label={t("shell.machines")}
            onClick={() => {
              setAccountMenuOpen(false);
              setMachinesMenuOpen((v) => !v);
            }}
          >
            <span className="dw-machines-row__tile">
              <Icon name="Laptop" size={16} />
              <span className="dw-machines-row__dot" data-status={machineDotStatus} />
            </span>
            {!collapsed && (
              <span className="dw-machines-row__text">
                <span className="dw-machines-row__title">{t("shell.machines")}</span>
                <span className="dw-machines-row__meta">
                  {t("machines.rowSummary", {
                    online: onlineRunners,
                    active: liveCount,
                  })}
                </span>
              </span>
            )}
          </button>

          <button
            ref={accountTriggerRef}
            type="button"
            className="dw-account-row"
            data-mode={sidebar.mode.toLowerCase()}
            aria-expanded={accountMenuOpen}
            aria-label={shell.ownerName}
            onClick={() => {
              setMachinesMenuOpen(false);
              setAccountMenuOpen((v) => !v);
            }}
          >
            <Avatar provider="You" size="MD" initial={ownerInitial} />
            {!collapsed && (
              <>
                <span className="dw-account-row__text">
                  <span className="dw-account-row__name">{shell.ownerName}</span>
                  <span className="dw-account-row__role">
                    {shell.owner?.email ?? t("account.ownerRole")}
                  </span>
                </span>
                <Icon name="Chevron Right" size={14} className="dw-rtl-flip dw-text-tertiary" />
              </>
            )}
          </button>

          <MachinesMenu
            open={machinesMenuOpen}
            triggerRef={machinesTriggerRef}
            placement="sidebar"
            onClose={() => {
              setMachinesMenuOpen(false);
            }}
            title={t("shell.machines")}
            summary={t("machines.rowSummary", { online: onlineRunners, active: liveCount })}
            emptyLabel={t("machines.empty")}
            machines={runners.map((runner) => {
              const activeOnRunner = runs.filter(
                (r) => r.runnerId === runner.id && isLive(r),
              ).length;
              const status =
                runner.state !== "online" ? "offline" : activeOnRunner > 0 ? "running" : "idle";
              return {
                id: runner.id,
                name: runner.name,
                kind: runner.os === "macos" ? "laptop" : "server",
                status,
                statusLabel: t(
                  `runner.state.${runner.state === "online" ? (activeOnRunner > 0 ? "busy" : "online") : "offline"}`,
                ),
                onSelect: () => {
                  navigate({ page: "machines" });
                },
              };
            })}
            actions={[
              {
                id: "manage-machines",
                icon: "Server",
                label: t("machines.manage"),
                onSelect: () => {
                  navigate({ page: "machines" });
                },
              },
              {
                id: "add-machine",
                icon: "Plus",
                label: t("machines.addMachine"),
                onSelect: () => {
                  openSettings("machines");
                },
              },
            ]}
          />

          <AccountMenu
            open={accountMenuOpen}
            triggerRef={accountTriggerRef}
            placement="sidebar"
            showIdentity={false}
            onClose={() => {
              setAccountMenuOpen(false);
            }}
            name={shell.owner?.fullName ?? shell.ownerName}
            handle={shell.owner?.email ?? ""}
            roleLabel={t("account.ownerRole")}
            initial={ownerInitial}
            groups={[
              [
                {
                  id: "acc-settings",
                  icon: "Settings",
                  label: t("nav.settings"),
                  trailing: "⌘,",
                  onSelect: () => {
                    openSettings("account");
                  },
                },
                {
                  id: "acc-usage",
                  icon: "Usage",
                  label: t("nav.usage"),
                  onSelect: () => {
                    navigate({ page: "usage" });
                  },
                },
                {
                  id: "acc-appearance",
                  icon: "Eye",
                  label: t("prefs.nav.appearance"),
                  onSelect: () => {
                    openSettings("appearance");
                  },
                },
                {
                  id: "acc-language",
                  icon: "Globe",
                  label: locale === "en" ? "العربية" : "English",
                  onSelect: () => void setLocale(locale === "en" ? "ar" : "en"),
                },
                {
                  id: "acc-members",
                  icon: "User",
                  label: t("nav.members"),
                  onSelect: () => {
                    navigate({ page: "members" });
                  },
                },
              ],
              [
                {
                  id: "acc-signout",
                  icon: "Lock",
                  label: t("signIn.action.signOut"),
                  danger: true,
                  onSelect: () => void desktop.session.signOut(),
                },
              ],
            ]}
          />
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
        <div className="dw-toolbar-leading">
          <Breadcrumb items={trail} label={t("shell.breadcrumb")} direction={dir} />
        </div>

        <div className="dw-toolbar-trailing">
          <button
            type="button"
            className="dw-toolbar-search"
            data-icon-only={iconOnly ? "true" : undefined}
            data-tooltip={`${t("palette.trigger")} ⌘K`}
            aria-label={t("palette.placeholder")}
            onClick={() => {
              shell.setCommandPaletteOpen(true);
            }}
          >
            <Icon name="Search" size={16} />
            {!iconOnly && (
              <>
                <span className="dw-toolbar-search__text">{t("palette.trigger")}</span>
                <span className="dw-toolbar-search__kbd dw-mono dw-ltr">⌘K</span>
              </>
            )}
          </button>

          <button
            type="button"
            className="dw-toolbar-pause"
            data-paused={shell.globalPaused ? "true" : undefined}
            data-icon-only={iconOnly ? "true" : undefined}
            data-tooltip={t(shell.globalPaused ? "shell.resumeAll" : "shell.pauseAll")}
            aria-label={t(shell.globalPaused ? "shell.resumeAll" : "shell.pauseAll")}
            onClick={() => {
              shell.setPauseConfirmOpen(true);
            }}
          >
            <Icon name={shell.globalPaused ? "Play" : "Pause"} size={16} />
            {!iconOnly && (
              <span>{t(shell.globalPaused ? "shell.resumeAll" : "shell.pauseAll")}</span>
            )}
          </button>

          <button
            type="button"
            className="dw-toolbar-assistant"
            data-active={shell.sidePanel === "assistant" ? "true" : undefined}
            data-icon-only={iconOnly ? "true" : undefined}
            data-tooltip={`${askLabel} ⌘J`}
            aria-label={askLabel}
            aria-pressed={shell.sidePanel === "assistant"}
            onClick={() => {
              shell.setSidePanel(shell.sidePanel === "assistant" ? null : "assistant");
            }}
          >
            <span className="dw-toolbar-assistant__mark" data-character={prefs.character}>
              <CharacterMark id={prefs.character} />
            </span>
            {!iconOnly && (
              <>
                <span className="dw-toolbar-assistant__label">{askLabel}</span>
                <span className="dw-toolbar-search__kbd dw-mono dw-ltr">⌘J</span>
              </>
            )}
          </button>

          <div className="dw-toolbar-notif-wrap">
            <GlassIconButton
              icon="Bell"
              size="MD"
              label={t("inbox.title")}
              data-tooltip={t("inbox.title")}
              aria-pressed={shell.sidePanel === "inbox"}
              onClick={() => {
                shell.setSidePanel(shell.sidePanel === "inbox" ? null : "inbox");
              }}
            />
            {shell.needsYouRuns.length > 0 && <span className="dw-toolbar-notif-dot" />}
          </div>

          <GlassIconButton
            icon={dir === "rtl" ? "Sidebar" : "Sidebar RTL"}
            size="MD"
            label={t("sideWorkspace.toggle")}
            data-tooltip={t("sideWorkspace.toggle")}
            aria-pressed={shell.sideWorkspaceOpen}
            onClick={() => {
              shell.setSideWorkspaceOpen(!shell.sideWorkspaceOpen);
            }}
          />
        </div>
      </header>

      <main className="dw-app__page">{children}</main>

      {shell.sideWorkspaceOpen && (
        <div className="dw-app__dock-workspace" data-dock={shell.sideWorkspaceDock}>
          <DockedSideWorkspace />
        </div>
      )}

      <div
        ref={askPanelRef}
        className="dw-app__dock-side"
        data-expanded={askOverlayOpen && shell.sidePanelExpanded ? true : undefined}
      >
        <DockedSidePanel query={assistantQuery} setQuery={setAssistantQuery} />
      </div>

      <CommandPalette
        open={shell.commandPaletteOpen}
        onOpenChange={shell.setCommandPaletteOpen}
        query={paletteQuery}
        onQueryChange={setPaletteQuery}
        placeholder={t("palette.placeholder")}
        items={paletteItems}
        noResultsTitle={t("palette.noQueryMatches", { query: paletteQuery.trim() })}
        noResultsDescription={t("palette.noResultsHint")}
        suggestLabel={(suggestion) => t("palette.didYouMean", { suggestion })}
        emptyTitle={t("palette.noResults")}
        askGroup={t("palette.group.ask")}
        askLabel={t("palette.askQuery", { query: paletteQuery.trim() })}
        onAskAssistant={(query) => {
          setAssistantQuery(query);
          setPaletteQuery("");
          shell.setSidePanel("assistant");
        }}
        hints={[
          { keys: ["↑", "↓"], label: t("palette.hintNavigate") },
          { keys: ["↵"], label: t("palette.hintSelect") },
          { keys: ["⌘↵"], label: t("shortcuts.askAssistant") },
        ]}
      />

      <ModalShell
        open={shell.pauseConfirmOpen}
        onOpenChange={shell.setPauseConfirmOpen}
        size="520"
        title={t(shell.confirmResume ? "shell.resumeModal.title" : "shell.pauseModal.title")}
        subtitle={t(
          shell.confirmResume ? "shell.resumeModal.subtitle" : "shell.pauseModal.subtitle",
          {
            running: shell.liveRunCount,
            paused: shell.pausedRunCount,
          },
        )}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          disabled: shell.pauseBusy,
          onClick: () => {
            shell.setPauseConfirmOpen(false);
          },
        }}
        primaryAction={{
          label: t(shell.confirmResume ? "shell.resumeAll" : "shell.pauseAll"),
          tone: shell.confirmResume ? "accent" : "danger",
          disabled:
            shell.pauseBusy ||
            (shell.confirmResume ? shell.pausedRunCount === 0 : shell.liveRunCount === 0),
          onClick: () =>
            void (shell.confirmResume ? shell.resumeAllPausedRuns() : shell.pauseAllLiveRuns()),
        }}
      >
        <p className="dw-type-body-m dw-text-secondary">
          {hasControllableRuns
            ? t(bulkBody, { count: bulkRunCount })
            : t("shell.pauseModal.noRuns")}
        </p>
        {shell.pauseFailed && <InlineAlert tone="Error" title={t("shell.pauseModal.failed")} />}
      </ModalShell>

      <StartRunDialog
        open={shell.startRunOpen}
        onOpenChange={shell.setStartRunOpen}
        runners={[...runners]}
      />

      <SettingsModalContainer />

      {shell.toast !== null && (
        <div className="dw-app__toast">
          <Toast tone="success" message={shell.toast} />
        </div>
      )}
    </div>
  );
}
