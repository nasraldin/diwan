import { CapsuleButton, Icon } from "@diwan/ui";

import { useT } from "../i18n.js";
import { type Route, navigate, routeToHash } from "../route.js";
import { useUiPrefs } from "../ui-prefs.js";
import {
  type DesktopWorkflowArea,
  type DesktopWorkflowId,
  desktopWorkflowIds,
  desktopWorkflows,
} from "../workflow-routes.js";

export function workflowArea(route: Route): DesktopWorkflowArea | undefined {
  switch (route.page) {
    case "design":
    case "workflow":
      return undefined;
    case "project":
    case "lifecycle":
      return "board";
    case "run":
      return "agents";
    case "new-project":
      return "overview";
    case "home":
    case "overview":
    case "board":
    case "agents":
    case "usage":
    case "library":
    case "workspaces":
    case "system":
    case "members":
    case "machines":
    case "app-usage":
    case "app-settings":
      return route.page;
  }
}

export function WorkflowLinks({
  area,
  selected,
}: Readonly<{ area: DesktopWorkflowArea; selected?: DesktopWorkflowId }>): React.JSX.Element {
  const { t } = useT();
  return (
    <details className="dw-workflow-links">
      <summary>
        <Icon name="Eye" size={16} />
        <span>
          {t(area === "help" ? "desktopWorkflow.references" : "desktopWorkflow.examples")}
        </span>
        <Icon name="Chevron Down" size={12} />
      </summary>
      <ul>
        {desktopWorkflowIds
          .filter((id) => desktopWorkflows[id][1] === area)
          .map((id) => {
            const [, , label, icon] = desktopWorkflows[id];
            return (
              <li key={id}>
                <a
                  href={routeToHash({ page: "workflow", screen: id })}
                  aria-current={id === selected ? "page" : undefined}
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  <Icon name={icon} size={16} />
                  {t(label)}
                </a>
              </li>
            );
          })}
      </ul>
    </details>
  );
}

export function WorkflowBack({ area }: Readonly<{ area: DesktopWorkflowArea }>): React.JSX.Element {
  const { t } = useT();
  const { openSettings } = useUiPrefs();
  return (
    <CapsuleButton
      variant="Plain"
      onClick={() => {
        if (area === "settings") {
          navigate({ page: "home" });
          openSettings();
        } else {
          navigate({ page: area === "help" ? "home" : area });
        }
      }}
    >
      {t("desktopWorkflow.leave")}
    </CapsuleButton>
  );
}
