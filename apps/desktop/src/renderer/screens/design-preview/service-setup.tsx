import {
  CapsuleButton,
  ChoiceCard,
  ChoiceCardGroup,
  InlineAlert,
  ProvisioningStep,
  type ProvisioningStepProps,
  SegmentedControl,
  StepItem,
  type StepItemState,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";

const stages = ["where", "register", "starting", "ready"] as const;
type ServiceStage = (typeof stages)[number];
const parts = ["register", "postgres", "temporal", "memory", "server", "runner"] as const;

function stageState(index: number, active: number): StepItemState {
  if (index === active) return "Current";
  return index < active ? "Done" : "Upcoming";
}

function startupProgress(index: number, completed: number): ProvisioningStepProps["state"] {
  if (index < completed) return "done";
  return index === completed ? "running" : "pending";
}

export function ServiceSetupPreview(): React.JSX.Element {
  const { t } = useT();
  const [stage, setStage] = useState<ServiceStage>("where");
  const [place, setPlace] = useState<"local" | "server">("local");
  const [address, setAddress] = useState("");
  const [sizes, setSizes] = useState(false);
  const [size, setSize] = useState("balanced");
  const [completed, setCompleted] = useState(0);
  const active = stages.indexOf(stage);

  return (
    <section className="dw-review-two-columns">
      <aside className="dw-review-card dw-review-section">
        <ol>
          {stages.map((id, index) => (
            <StepItem
              key={id}
              number={index + 1}
              label={t(`serviceFrames.${id}`)}
              state={stageState(index, active)}
              {...(index < active
                ? {
                    onSelect: () => {
                      setStage(id);
                    },
                  }
                : {})}
            />
          ))}
        </ol>
      </aside>
      <div className="dw-review-card dw-review-section">
        <h1 className="dw-type-title-l">{t(`serviceFrames.${stage}`)}</h1>
        {stage === "where" && (
          <>
            <p>{t("firstRun.where.lead")}</p>
            <ChoiceCardGroup>
              <ChoiceCard
                name="node-location-example"
                value="local"
                checked={place === "local"}
                onChange={setPlace}
                icon="Laptop"
                title={t("firstRun.where.thisMac")}
                description={t("firstRun.where.thisMacDescription")}
              />
              <ChoiceCard
                name="node-location-example"
                value="server"
                checked={place === "server"}
                onChange={setPlace}
                icon="Server"
                title={t("firstRun.where.server")}
                description={t("firstRun.where.serverDescription")}
              />
            </ChoiceCardGroup>
            {place === "server" && (
              <TextField
                label={t("membersPreview.systemAddress")}
                value={address}
                dir="ltr"
                onChange={(event) => {
                  setAddress(event.target.value);
                }}
              />
            )}
            <CapsuleButton
              disabled={place === "server" && address.trim() === ""}
              onClick={() => {
                setStage(place === "local" ? "register" : "ready");
              }}
            >
              {t("common.continue")}
            </CapsuleButton>
          </>
        )}
        {stage === "register" && (
          <>
            <p>{t("serviceFrames.registerHelp")}</p>
            <div className="dw-review-actions">
              <strong>{t(`systemControls.preset.${size}`)}</strong>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setSizes(!sizes);
                }}
              >
                {t("setup.change")}
              </CapsuleButton>
            </div>
            {sizes && (
              <SegmentedControl
                label={t("installation.resources")}
                name="service-setup-size"
                value={size}
                onChange={setSize}
                options={["light", "balanced", "capable"].map((value) => ({
                  value,
                  label: t(`systemControls.preset.${value}`),
                }))}
              />
            )}
            <CapsuleButton
              onClick={() => {
                setCompleted(0);
                setStage("starting");
              }}
            >
              {t("serviceFrames.register")}
            </CapsuleButton>
          </>
        )}
        {stage === "starting" && (
          <>
            {parts.map((part, index) => (
              <ProvisioningStep
                key={part}
                label={t(
                  part === "postgres" || part === "temporal" || part === "server"
                    ? `controlPlane.component.${part}`
                    : `serviceFrames.part.${part}`,
                )}
                state={startupProgress(index, completed)}
              />
            ))}
            <CapsuleButton
              onClick={() => {
                if (completed < parts.length - 1) setCompleted(completed + 1);
                else setStage("ready");
              }}
            >
              {t("common.continue")}
            </CapsuleButton>
          </>
        )}
        {stage === "ready" && (
          <>
            <InlineAlert tone="Info" title={t("firstRun.sidebar.serviceStage.ready")} />
            <CapsuleButton
              onClick={() => {
                navigateWithinWorkflow("workspace-setup");
              }}
            >
              {t("dashboardPreview.setup")}
            </CapsuleButton>
          </>
        )}
      </div>
    </section>
  );
}
