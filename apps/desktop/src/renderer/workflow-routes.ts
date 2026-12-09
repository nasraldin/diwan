import type { IconName } from "@diwan/ui";

/** Product paths for renderer-only workflows. The first segment is their desktop entry point. */
export const desktopWorkflows = {
  home: ["/home/activity-example", "home", "nav.home", "Home"],
  inbox: ["/inbox", "home", "inbox.title", "Bell"],
  palette: ["/search/commands", "home", "paletteExamples.name", "Search"],
  assistant: ["/assistant", "home", "assistant.title", "Sparkle"],
  "assistant-handoff": ["/assistant/handoff", "home", "assistantHandoff.title", "Sparkle"],
  "workspace-setup": ["/overview/setup", "overview", "dashboardPreview.setup", "Laptop"],
  "workspace-account": [
    "/overview/setup/account",
    "overview",
    "prefs.nav.providerAccounts",
    "Coins",
  ],
  "project-start": ["/projects/prepare", "overview", "wizard.title", "Folder"],
  "project-creation": ["/projects/create", "overview", "projectFrames.projectCreation", "Folder"],
  "project-import": ["/projects/import", "overview", "wizard.mode.importTitle", "Folder"],
  provisioning: ["/projects/provisioning", "overview", "provisionPreview.progress", "Rocket"],
  board: ["/board/work-items", "board", "nav.board", "Board"],
  "board-list": ["/board/list", "board", "workPreview.list", "List"],
  task: ["/board/task", "board", "workPreview.taskDetails", "File Code"],
  "plan-feature": ["/board/plan/new", "board", "dashboardPreview.planAction", "Sparkle"],
  plan: ["/board/plan/review", "board", "designPreview.plan", "Sparkle"],
  approval: ["/board/approval", "board", "designPreview.approval", "Shield"],
  "approval-deny": ["/board/approval/deny", "board", "approvalPreview.deny", "Ban"],
  security: ["/board/security", "board", "lifecycle.security.title", "Shield"],
  specifications: ["/board/specifications", "board", "lifecycle.spec.title", "File Code"],
  operations: ["/board/operations", "board", "lifecycle.ops.title", "Activity"],
  discussion: ["/board/discussion", "board", "lifecycle.discussion.title", "Message"],
  agents: ["/agents/management", "agents", "nav.agents", "Agent"],
  "agent-live": ["/agents/live", "agents", "management.agents.live", "Activity"],
  "agent-profiles": ["/agents/profiles", "agents", "management.agents.profiles", "Agent"],
  "agent-accounts": ["/agents/accounts", "agents", "management.agents.accounts", "Coins"],
  "agent-runners": ["/agents/runners", "agents", "management.agents.runners", "Laptop"],
  run: ["/agents/run", "agents", "workPreview.runTitle", "Play"],
  terminal: ["/agents/terminal", "agents", "terminalPreview.title", "Terminal"],
  automations: ["/agents/automations", "agents", "lifecycle.automations.title", "Clock"],
  performance: ["/agents/performance", "agents", "lifecycle.performance.title", "Usage"],
  usage: ["/usage/activity", "usage", "systemFrames.activity", "Usage"],
  library: ["/library/browse", "library", "nav.library", "File Code"],
  settings: ["/settings/details", "settings", "nav.settings", "Settings"],
  "settings-page": ["/settings/policies", "settings", "settingsScenes.page", "Sliders"],
  languages: ["/settings/languages", "settings", "languagesPreview.page.home", "Globe"],
  "settings-appearance-cards": [
    "/settings/appearance/cards",
    "settings",
    "settingsDialog.earlyAppearance",
    "Eye",
  ],
  "settings-appearance-options": [
    "/settings/appearance/options",
    "settings",
    "settingsDialog.appearanceOptions",
    "Sliders",
  ],
  "system-controls": ["/system/controls", "system", "systemControls.title", "Server"],
  service: ["/system/status", "system", "desktopWorkflow.systemStatus", "Activity"],
  "service-setup": ["/system/setup", "system", "serviceFrames.name", "Server"],
  "system-settings": ["/app/settings/system", "app-settings", "nav.system", "Settings"],
  "app-level": ["/workspaces/manage", "workspaces", "nav.workspaces", "Workspace"],
  "app-level-machines": ["/machines/manage", "machines", "shell.machines", "Laptop"],
  "app-level-usage": ["/app/usage/activity", "app-usage", "nav.usage", "Usage"],
  members: ["/members/manage", "members", "nav.members", "User"],
  "member-sign-in": ["/members/sign-in", "members", "signIn.submit", "Lock"],
  cover: ["/help/cover", "help", "referencePreview.cover", "Laptop"],
  explorations: ["/help/explorations", "help", "referencePreview.explorations", "Eye"],
} as const satisfies Record<string, readonly [string, string, string, IconName]>;

export type DesktopWorkflowId = keyof typeof desktopWorkflows;
export type DesktopWorkflowArea = (typeof desktopWorkflows)[DesktopWorkflowId][1];

export const desktopWorkflowIds = Object.keys(desktopWorkflows) as DesktopWorkflowId[];

export function isDesktopWorkflowId(value: string): value is DesktopWorkflowId {
  return Object.hasOwn(desktopWorkflows, value);
}

export function desktopWorkflowAt(path: string): DesktopWorkflowId | undefined {
  return desktopWorkflowIds.find((id) => desktopWorkflows[id][0] === path);
}
