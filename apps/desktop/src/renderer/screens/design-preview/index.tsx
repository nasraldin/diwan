import { CapsuleButton, InlineAlert } from "@diwan/ui";

import { useT } from "../../i18n.js";
import { desktopWorkflows, type DesktopWorkflowId } from "../../workflow-routes.js";
import { WorkflowBack, WorkflowLinks } from "../workflow-links.js";
import { lifecyclePreviewLabels, navigate } from "../../route.js";
import { AppLevelPreview, AppMachinesPreview, AppUsagePreview } from "./app-level.js";
import { ApprovalPreview } from "./approval.js";
import { AssistantHandoffPreview } from "./assistant-handoff.js";
import { AssistantPreview } from "./assistant-panel.js";
import { TerminalPreview } from "./assistant-terminal.js";
import { HomePreview, InboxPreview } from "./dashboard.js";
import { MemberSignInExample, MembersPreview } from "./installation.js";
import { LanguagesPreview } from "./languages.js";
import {
  AutomationsPreview,
  DiscussionPreview,
  OperationsPreview,
  PerformancePreview,
  SecurityPreview,
  SpecificationsPreview,
} from "./lifecycle.js";
import { LibraryPreview } from "./library.js";
import { AgentsPreview } from "./management.js";
import { UsagePreview } from "./usage-preview.js";
import { PaletteExamples } from "./palette.js";
import { PlanFeaturePreview, PlanProposalPreview } from "./plan-proposal.js";
import {
  ProjectCreationPreview,
  ProjectImportPreview,
  ProjectStartPreview,
} from "./project-frames.js";
import { ProvisioningPreview } from "./provisioning.js";
import { DesktopCoverPreview, ExplorationsPreview } from "./references.js";
import { ServiceSetupPreview } from "./service-setup.js";
import { SettingsPreview } from "./settings.js";
import { SettingsPagePreview } from "./settings-page.js";
import { SystemControlsPreview } from "./system-controls.js";
import { SystemStatusPreview } from "./system-status.js";
import { BoardPreview } from "./work.js";
import { RunPreview } from "./run.js";
import { WorkspaceSetupPreview } from "./workspace-setup.js";

import "./preview.css";

const screens = [
  {
    id: "service-setup",
    label: "serviceFrames.name",
    icon: "Server",
    Component: ServiceSetupPreview,
  },
  {
    id: "project-import",
    label: "wizard.mode.importTitle",
    icon: "Folder",
    Component: ProjectImportPreview,
  },
  {
    id: "project-creation",
    label: "projectFrames.projectCreation",
    icon: "Folder",
    Component: ProjectCreationPreview,
  },
  { id: "project-start", label: "wizard.title", icon: "Folder", Component: ProjectStartPreview },
  { id: "palette", label: "paletteExamples.name", icon: "Search", Component: PaletteExamples },
  {
    id: "assistant-handoff",
    label: "assistantHandoff.title",
    icon: "Sparkle",
    Component: AssistantHandoffPreview,
  },
  { id: "cover", label: "referencePreview.cover", icon: "Laptop", Component: DesktopCoverPreview },
  {
    id: "explorations",
    label: "referencePreview.explorations",
    icon: "Eye",
    Component: ExplorationsPreview,
  },
  { id: "home", label: "nav.home", icon: "Home", Component: HomePreview },
  { id: "inbox", label: "inbox.title", icon: "Bell", Component: InboxPreview },
  {
    id: "workspace-setup",
    label: "dashboardPreview.setup",
    icon: "Laptop",
    Component: WorkspaceSetupPreview,
  },
  {
    id: "plan-feature",
    label: "dashboardPreview.planAction",
    icon: "Sparkle",
    Component: PlanFeaturePreview,
  },
  { id: "plan", label: "designPreview.plan", icon: "Sparkle", Component: PlanProposalPreview },
  { id: "approval", label: "designPreview.approval", icon: "Shield", Component: ApprovalPreview },
  { id: "board", label: "nav.board", icon: "Board", Component: BoardPreview },
  {
    id: "task",
    label: "workPreview.taskDetails",
    icon: "File Code",
    Component: TaskDetailsPreview,
  },
  { id: "run", label: "workPreview.runTitle", icon: "Play", Component: RunPreview },
  { id: "agents", label: "nav.agents", icon: "Agent", Component: AgentsPreview },
  { id: "usage", label: "nav.usage", icon: "Usage", Component: UsagePreview },
  {
    id: "system-controls",
    label: "systemControls.title",
    icon: "Server",
    Component: SystemControlsPreview,
  },
  { id: "app-level", label: "appPreview.title", icon: "Sliders", Component: AppLevelPreview },
  { id: "service", label: "nav.system", icon: "Server", Component: SystemStatusPreview },
  { id: "members", label: "nav.members", icon: "User", Component: MembersPreview },
  { id: "settings", label: "nav.settings", icon: "Settings", Component: SettingsPreview },
  {
    id: "settings-appearance-cards",
    label: "settingsDialog.earlyAppearance",
    icon: "Eye",
    Component: () => <SettingsPreview earlyAppearance />,
  },
  {
    id: "settings-appearance-options",
    label: "settingsDialog.appearanceOptions",
    icon: "Sliders",
    Component: () => <SettingsPreview appearanceOptions />,
  },
  {
    id: "settings-page",
    label: "settingsScenes.page",
    icon: "Sliders",
    Component: SettingsPagePreview,
  },
  { id: "library", label: "nav.library", icon: "File Code", Component: LibraryPreview },
  { id: "assistant", label: "assistant.title", icon: "Sparkle", Component: AssistantPreview },
  { id: "terminal", label: "terminalPreview.title", icon: "Terminal", Component: TerminalPreview },
  {
    id: "provisioning",
    label: "provisionPreview.progress",
    icon: "Rocket",
    Component: ProvisioningPreview,
  },
  {
    id: "languages",
    label: "languagesPreview.page.home",
    icon: "Globe",
    Component: LanguagesPreview,
  },
  { id: "security", label: "lifecycle.security.title", icon: "Shield", Component: SecurityPreview },
  {
    id: "automations",
    label: "lifecycle.automations.title",
    icon: "Clock",
    Component: AutomationsPreview,
  },
  {
    id: "specifications",
    label: "lifecycle.spec.title",
    icon: "File Code",
    Component: SpecificationsPreview,
  },
  {
    id: "operations",
    label: "lifecycle.ops.title",
    icon: "Activity",
    Component: OperationsPreview,
  },
  {
    id: "performance",
    label: "lifecycle.performance.title",
    icon: "Usage",
    Component: PerformancePreview,
  },
  {
    id: "discussion",
    label: "lifecycle.discussion.title",
    icon: "Agent",
    Component: DiscussionPreview,
  },
] as const;

function TaskDetailsPreview(): React.JSX.Element {
  return <BoardPreview showTask />;
}

function SystemSettingsPreview(): React.JSX.Element {
  return <SystemStatusPreview settings />;
}

const installation = {
  "app-level": AppLevelPreview,
  "system-settings": SystemSettingsPreview,
  "app-level-machines": AppMachinesPreview,
  "app-level-usage": AppUsagePreview,
};

const previewAliases = new Map([
  ["workspace-account", "workspace-setup"],
  ["approval-deny", "approval"],
  ["board-list", "board"],
]);

function workflowPreview(screen: string | undefined, section: string | undefined) {
  switch (screen) {
    case "system-controls":
      return (
        <section className="dw-design-preview">
          <SystemControlsPreview initialTab={section} />
        </section>
      );
    case "service":
      return (
        <section className="dw-design-preview">
          <SystemStatusPreview initialState={section} />
        </section>
      );
    case "usage":
      return (
        <section className="dw-design-preview">
          <UsagePreview initialTab={section} />
        </section>
      );
    case "settings":
      return <SettingsPreview requestedSection={section} inWorkflow />;
    case undefined:
    default:
      return undefined;
  }
}

function agentPreviewTab(screen: string | undefined) {
  switch (screen) {
    case "agent-live":
      return "live";
    case "agent-profiles":
      return "profiles";
    case "agent-accounts":
      return "accounts";
    case "agent-runners":
      return "runners";
    case undefined:
    default:
      return undefined;
  }
}

function previewSurface(
  screen: string | undefined,
  selected: (typeof screens)[number],
  agentTab: ReturnType<typeof agentPreviewTab>,
): React.JSX.Element {
  switch (screen) {
    case "workspace-account":
      return <WorkspaceSetupPreview key={screen} accountDraft />;
    case "approval-deny":
      return <ApprovalPreview denyInitially />;
    case "board-list":
      return <BoardPreview initialView="list" />;
    case undefined:
    default: {
      if (agentTab !== undefined) return <AgentsPreview key={agentTab} initialTab={agentTab} />;
      const Surface = selected.Component;
      return <Surface key={selected.id} />;
    }
  }
}

/** Synthetic data for reviewing UI whose node integration is still pending. */
export function DesignPreviewScreen({
  screen,
  inWorkflow = false,
  section,
}: Readonly<{
  screen: string | undefined;
  inWorkflow?: boolean;
  section?: string;
}>): React.JSX.Element {
  const { t } = useT();
  const Installation =
    screen !== undefined && Object.hasOwn(installation, screen)
      ? installation[screen as keyof typeof installation]
      : undefined;
  if (Installation !== undefined) {
    return (
      <section className="dw-design-preview">
        <Installation />
      </section>
    );
  }
  if (screen === "member-sign-in") return <MemberSignInExample />;
  const specialWorkflow = inWorkflow ? workflowPreview(screen, section) : undefined;
  if (specialWorkflow !== undefined) return specialWorkflow;

  const agentTab = agentPreviewTab(screen);
  const selectedId =
    agentTab === undefined ? (previewAliases.get(screen ?? "") ?? screen) : "agents";
  const selected = screens.find(({ id }) => id === selectedId);

  if (selected === undefined) {
    return (
      <section className="dw-design-preview">
        <header className="dw-heading">
          <h1 className="dw-title-xl">{t("designPreview.title")}</h1>
          <p className="dw-subtitle">{t("designPreview.description")}</p>
        </header>
        <div className="dw-design-preview__links">
          {screens.map(({ id, label, icon }) => (
            <CapsuleButton
              key={id}
              icon={icon}
              onClick={() => {
                navigate({ page: "design", screen: id });
              }}
            >
              {t(label)}
            </CapsuleButton>
          ))}
        </div>
      </section>
    );
  }

  const hideBar =
    screen !== undefined &&
    (Object.hasOwn(lifecyclePreviewLabels, screen) ||
      [
        "home",
        "service",
        "system-controls",
        "settings-page",
        "members",
        "board",
        "board-list",
        "task",
        "palette",
        "assistant",
        "usage",
        "languages",
        "approval",
        "agents",
        "agent-live",
        "agent-profiles",
        "agent-accounts",
        "agent-runners",
        "run",
        "terminal",
        "approval-deny",
        "inbox",
        "plan",
        "plan-feature",
        "workspace-setup",
        "workspace-account",
        "project-start",
        "project-creation",
        "project-import",
      ].includes(screen));
  return (
    <section className="dw-design-preview">
      {!inWorkflow && !hideBar && (
        <div className="dw-design-preview__bar">
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              navigate({ page: "design" });
            }}
          >
            {t("designPreview.title")}
          </CapsuleButton>
          <InlineAlert tone="Info" title={t("designPreview.sample")} />
        </div>
      )}
      {previewSurface(screen, selected, agentTab)}
      {!inWorkflow && hideBar && (
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            navigate({ page: "design" });
          }}
        >
          {t("designPreview.title")}
        </CapsuleButton>
      )}
    </section>
  );
}

export function DesktopWorkflowScreen({
  screen,
  section,
}: Readonly<{ screen: DesktopWorkflowId; section?: string | undefined }>): React.JSX.Element {
  const { t } = useT();
  const [, area, label] = desktopWorkflows[screen];
  return (
    <section className="dw-desktop-workflow" aria-label={t(label)}>
      <div className="dw-workflow-toolbar">
        <WorkflowBack area={area} />
        <output>
          {t(area === "help" ? "desktopWorkflow.references" : "desktopWorkflow.sample")}
        </output>
        <WorkflowLinks area={area} selected={screen} />
      </div>
      <DesignPreviewScreen
        screen={screen}
        inWorkflow
        {...(section === undefined ? {} : { section })}
      />
    </section>
  );
}
