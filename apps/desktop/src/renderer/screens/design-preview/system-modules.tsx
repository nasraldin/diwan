import {
  CapsuleButton,
  GlassIconButton,
  InlineAlert,
  SectionHeader,
  SegmentedControl,
  StepItem,
  Tag,
  Toggle,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { InstallationTable } from "../system.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const modules = [
  {
    id: "database",
    kind: "tool",
    version: "1.2.0",
    source: "builtIn",
    state: "running",
    enabled: true,
  },
  {
    id: "design",
    kind: "tool",
    version: "0.9.1",
    source: "builtIn",
    state: "disabled",
    enabled: false,
  },
  {
    id: "security",
    kind: "tool",
    version: "1.0.3",
    source: "builtIn",
    state: "running",
    enabled: true,
  },
  {
    id: "local",
    kind: "provider",
    version: "0.4.2",
    source: "git",
    state: "running",
    enabled: true,
  },
  {
    id: "vector",
    kind: "service",
    version: "2.1.0",
    source: "folder",
    state: "unhealthy",
    enabled: true,
  },
  {
    id: "rules",
    kind: "content",
    version: "3.0.0",
    source: "archive",
    state: "active",
    enabled: true,
  },
  {
    id: "deploy",
    kind: "content",
    version: "0.2.0",
    source: "git",
    state: "stopped",
    enabled: false,
  },
] as const;
type Module = (typeof modules)[number];
const steps = ["fetch", "review", "approve", "installed"] as const;
type ModuleStage = (typeof steps)[number] | "refused" | "update";

const programByModule: Partial<Record<Module["id"], string>> = {
  vector: "vector-search serve --port 7711",
  local: "local-models serve --port 11434",
};

const installAction: Record<ModuleStage, string> = {
  fetch: "common.continue",
  review: "systemRound.continueApprove",
  approve: "systemControls.module.approveInstall",
  installed: "systemRound.openModules",
  refused: "systemRound.continueApprove",
  update: "systemRound.continueApprove",
};

const permissions = [
  { section: "programs", commands: ["local-models serve --port 11500", "local-models pull"] },
  { section: "api", keys: ["register", "report"] },
  { section: "project", keys: ["noProjectFiles"] },
  { section: "secrets", keys: ["none"] },
  { section: "network", keys: ["download", "listen"] },
  { section: "files", keys: ["data"] },
] as const;

function moduleName(id: Module["id"]): string {
  if (id === "local") return "systemControls.module.sample";
  if (id === "security") return "systemControls.licence.sample";
  return `systemRound.module.${id}`;
}

function moduleTone(state: Module["state"]): "running" | "success" | "warning" | "neutral" {
  if (state === "running") return "running";
  if (state === "unhealthy") return "warning";
  return state === "active" ? "success" : "neutral";
}

export function ModulesExample({
  navigation,
}: Readonly<{ navigation: ReactNode }>): React.JSX.Element {
  const { t } = useT();
  const [stage, setStage] = useState<ModuleStage>();
  const [detail, setDetail] = useState<Module>();
  const [scenario, setScenario] = useState("normal");
  const [overrides, setOverrides] = useState<Partial<Record<Module["id"], boolean>>>({});
  const [removed, setRemoved] = useState<readonly Module["id"][]>([]);
  const [installed, setInstalled] = useState(false);
  const blocked = (item: Module) => scenario === "lockdown" && item.source !== "builtIn";
  const enabled = (item: Module) => !blocked(item) && (overrides[item.id] ?? item.enabled);
  const state = (item: Module): Module["state"] => {
    if (blocked(item)) return "stopped";
    if (!enabled(item)) return item.enabled ? "disabled" : item.state;
    return item.state === "stopped" || item.state === "disabled" ? "running" : item.state;
  };
  const badge = (item: Module) => {
    const status = state(item);
    return <Tag tone={moduleTone(status)}>{t(`systemRound.moduleState.${status}`)}</Tag>;
  };
  const toggle = (item: Module) => (
    <Toggle
      label={t("systemRound.moduleSwitch", { name: t(moduleName(item.id)) })}
      checked={enabled(item)}
      disabled={blocked(item)}
      onChange={(next) => {
        setOverrides({ ...overrides, [item.id]: next });
      }}
    />
  );
  const open = (item: Module) => {
    setDetail(item);
  };

  if (stage !== undefined) {
    return (
      <ModuleInstall
        stage={stage}
        onStage={setStage}
        onClose={() => {
          setStage(undefined);
        }}
        onInstalled={() => {
          setInstalled(true);
          setRemoved((items) => items.filter((id) => id !== "local"));
          setOverrides((items) => ({ ...items, local: true }));
        }}
      />
    );
  }
  const version = (item: Module) => (installed && item.id === "local" ? "0.5.0" : item.version);
  const active = modules.filter(({ id }) => !removed.includes(id));

  return (
    <>
      <PreviewHeading title={t("nav.system")} body={t("systemRound.lead")}>
        <label className="dw-select-field">
          <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
          <select
            value={scenario}
            onChange={(event) => {
              setScenario(event.currentTarget.value);
              setDetail(undefined);
            }}
          >
            <option value="normal">{t("installation.modules")}</option>
            <option value="lockdown">{t("settingsPreview.lockdown")}</option>
            <option value="marked">{t("systemControls.module.marked")}</option>
          </select>
        </label>
        <CapsuleButton
          variant="Prominent"
          icon="Plus"
          onClick={() => {
            setDetail(undefined);
            setStage("fetch");
          }}
          disabled={scenario === "lockdown"}
        >
          {t("systemControls.module.install")}
        </CapsuleButton>
      </PreviewHeading>
      {navigation}
      <div
        className="dw-review-section"
        role="tabpanel"
        id="system-controls-panel-modules"
        aria-labelledby="system-controls-tab-modules"
      >
        {scenario === "lockdown" && (
          <InlineAlert
            tone="Error"
            title={t("systemControls.module.locked")}
            body={t("systemRound.lockdownHelp")}
            primary={{
              label: t("systemRound.openSettings"),
              onClick: () => {
                navigateWithinWorkflow("settings");
              },
            }}
          />
        )}
        {scenario === "marked" && (
          <InlineAlert
            tone="Warning"
            title={t("systemRound.markedTitle")}
            body={t("systemRound.markedHelp")}
            primary={{
              label: t("systemRound.details"),
              onClick: () => {
                open(modules[3]);
              },
            }}
          />
        )}
        <div className={detail ? "dw-system-control-split" : undefined}>
          <InstallationTable
            label={t("installation.modules")}
            columns={[
              t("systemRound.moduleName"),
              t("systemRound.moduleKind"),
              ...(!detail ? [t("systemFrames.version"), t("systemRound.moduleSource")] : []),
              t("systemFrames.state"),
              t("systemRound.on"),
              t("installation.actions"),
            ]}
            rows={active.map((item) => ({
              id: item.id,
              cells: [
                <button
                  key="module"
                  className="dw-member-name"
                  type="button"
                  onClick={() => {
                    open(item);
                  }}
                >
                  {t(moduleName(item.id))}
                </button>,
                <Tag key="state">{t(`systemRound.moduleKind.${item.kind}`)}</Tag>,
                ...(!detail
                  ? [
                      <bdi key="version" dir="ltr">
                        {version(item)}
                      </bdi>,
                      t(`systemRound.moduleSource.${item.source}`),
                    ]
                  : []),
                badge(item),
                toggle(item),
                <GlassIconButton
                  key="actions"
                  icon="More"
                  size="SM"
                  label={t("systemFrames.processActions", { name: t(moduleName(item.id)) })}
                  onClick={() => {
                    open(item);
                  }}
                />,
              ],
            }))}
          />
          {detail !== undefined && (
            <aside
              className="dw-review-card dw-review-section dw-system-control-detail"
              aria-label={t(moduleName(detail.id))}
            >
              <div className="dw-review-actions dw-preview-split">
                <strong>{t(moduleName(detail.id))}</strong>
                <GlassIconButton
                  icon="Close"
                  size="SM"
                  label={t("common.close")}
                  onClick={() => {
                    setDetail(undefined);
                  }}
                />
              </div>
              <div>
                {badge(detail)} <bdi dir="ltr">{version(detail)}</bdi>
              </div>
              {detail.id === "vector" && state(detail) === "unhealthy" && (
                <p className="dw-type-caption dw-text-secondary">{t("systemRound.vectorHealth")}</p>
              )}
              {detail.id === "local" && <Tag tone="warning">{t("systemRound.markedTitle")}</Tag>}
              <PreviewRows
                title={t("systemRound.section.programs")}
                rows={[
                  {
                    title: (
                      <bdi dir="ltr">
                        {programByModule[detail.id] ?? t("systemRound.moduleSource.builtIn")}
                      </bdi>
                    ),
                  },
                ]}
              />
              <PreviewRows
                title={t("systemControls.module.permissions")}
                rows={[
                  {
                    title: t(
                      detail.id === "local"
                        ? "systemRound.permission.download"
                        : "systemControls.module.permissionFiles",
                    ),
                  },
                  {
                    title: t(
                      detail.id === "local"
                        ? "systemRound.permission.listen"
                        : "systemRound.permission.noNetwork",
                    ),
                  },
                ]}
              />
              <PreviewRows
                title={t("systemRound.moduleAdds")}
                rows={[
                  { title: t("systemRound.section.search") },
                  { title: t("systemRound.section.tools") },
                ]}
              />
              <PreviewRows
                title={t("systemRound.moduleLimits")}
                rows={[
                  { title: t("installation.memory"), end: <bdi dir="ltr">1 GB</bdi> },
                  { title: t("system.tab.licences"), end: t("systemRound.licence.noNeed") },
                ]}
              />
              <div className="dw-review-actions">
                <CapsuleButton
                  variant="Prominent"
                  icon="Download"
                  disabled={blocked(detail) || detail.id !== "local"}
                  onClick={() => {
                    setDetail(undefined);
                    setStage("update");
                  }}
                >
                  {t("systemPreview.update")}
                </CapsuleButton>
                <CapsuleButton
                  disabled={blocked(detail)}
                  onClick={() => {
                    setOverrides({ ...overrides, [detail.id]: !enabled(detail) });
                  }}
                >
                  {t(enabled(detail) ? "systemRound.disable" : "systemRound.enable")}
                </CapsuleButton>
                {detail.source !== "builtIn" && (
                  <CapsuleButton
                    variant="Plain"
                    className="dw-system-danger"
                    onClick={() => {
                      setRemoved([...removed, detail.id]);
                      setDetail(undefined);
                    }}
                  >
                    {t("systemControls.remove")}
                  </CapsuleButton>
                )}
              </div>
            </aside>
          )}
        </div>
        <p className="dw-type-caption dw-text-secondary">{t("systemRound.modulesHelp")}</p>
      </div>
    </>
  );
}

function ModuleInstall({
  stage,
  onStage,
  onInstalled,
  onClose,
}: Readonly<{
  stage: ModuleStage;
  onStage: (stage: ModuleStage) => void;
  onInstalled: () => void;
  onClose: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const [scope, setScope] = useState<"installation" | "workspace">("installation");
  const [workspace, setWorkspace] = useState("work");
  const reviewStage = stage === "update" ? "review" : stage;
  const stepIndex = reviewStage === "refused" ? 0 : steps.indexOf(reviewStage);
  const next = () => {
    if (stage === "approve") onInstalled();
    if (stage === "installed") onClose();
    else onStage(steps[stepIndex + 1] ?? "installed");
  };
  const review = stage === "review" || stage === "refused";

  return (
    <>
      <PreviewHeading
        title={t(`systemControls.module.${stage === "refused" ? "review" : stage}`)}
        body={t(`systemRound.installLead.${stage}`)}
      >
        <CapsuleButton icon="Close" onClick={onClose}>
          {t("common.cancel")}
        </CapsuleButton>
        {stage === "fetch" && (
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              onStage("refused");
            }}
          >
            {t("systemControls.module.showRefused")}
          </CapsuleButton>
        )}
        <CapsuleButton
          icon="Check"
          variant="Prominent"
          disabled={stage === "refused"}
          onClick={next}
        >
          {t(installAction[stage])}
        </CapsuleButton>
      </PreviewHeading>
      {stage === "refused" && (
        <InlineAlert
          tone="Error"
          title={t("systemControls.module.changedDigest")}
          body={t("systemRound.digestHelp", { digest: "sha256:9f2c…41ab" })}
        />
      )}
      <div className="dw-system-install-grid">
        <aside className="dw-review-section">
          <SectionHeader label={t("systemRound.installSteps")} />
          <ol className="dw-review-card dw-system-install-steps">
            {steps.map((step, index) => {
              const pending = index === stepIndex ? "Current" : "Upcoming";
              const done = index < stepIndex || stage === "installed";
              return (
                <StepItem
                  key={step}
                  label={t(`systemRound.installStep.${step}`)}
                  number={index + 1}
                  state={done ? "Done" : pending}
                />
              );
            })}
          </ol>
          {stage === "refused" && (
            <CapsuleButton
              onClick={() => {
                onStage("fetch");
              }}
            >
              {t("management.retry")}
            </CapsuleButton>
          )}
          <p className="dw-type-caption dw-text-secondary">{t("systemRound.digestPinned")}</p>
          <bdi className="dw-type-mono-s" dir="ltr">
            sha256:9f2c…41ab
          </bdi>
        </aside>
        <div className="dw-review-card dw-review-section dw-system-install-panel">
          {stage === "fetch" && (
            <p>
              <output>{t("systemRound.fetching")}</output>
            </p>
          )}
          {review &&
            permissions.map((entry) => (
              <div className="dw-system-install-group" key={entry.section}>
                <SectionHeader label={t(`systemRound.section.${entry.section}`)} />
                <ul>
                  {("commands" in entry ? entry.commands : entry.keys).map((value) => (
                    <li key={value}>
                      {entry.section === "programs" ? (
                        <bdi dir="ltr" className="dw-type-mono-s">
                          {value}
                        </bdi>
                      ) : (
                        t(`systemRound.permission.${value}`)
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          {stage === "approve" && (
            <>
              <SectionHeader label={t("systemRound.installFor")} />
              <SegmentedControl
                name="system-install-scope"
                label={t("systemRound.installFor")}
                value={scope}
                onChange={setScope}
                options={[
                  { value: "installation", label: t("systemRound.installationScope") },
                  { value: "workspace", label: t("systemRound.workspaceScope") },
                ]}
              />
              {scope === "workspace" && (
                <label className="dw-select-field">
                  <span>{t("glossary.workspace")}</span>
                  <select
                    value={workspace}
                    onChange={(event) => {
                      setWorkspace(event.currentTarget.value);
                    }}
                  >
                    <option value="work">Work</option>
                    <option value="personal">Personal</option>
                  </select>
                </label>
              )}
              <SectionHeader label={t("systemRound.approving")} />
              <ul className="dw-system-permission-list">
                {["register", "download", "data"].map((key) => (
                  <li key={key}>{t(`systemRound.permission.${key}`)}</li>
                ))}
              </ul>
            </>
          )}
          {stage === "installed" && (
            <>
              <Tag tone="running">{t("status.running")}</Tag>
              <p>{t("systemRound.installedHelp")}</p>
            </>
          )}
          {stage === "update" && (
            <>
              <SectionHeader label={t("systemRound.changedSince", { version: "0.4.2" })} />
              <ul className="dw-system-permission-list">
                {["port", "newDownload", "removedProject"].map((key) => (
                  <li key={key}>{t(`systemRound.permission.${key}`)}</li>
                ))}
              </ul>
              <SectionHeader label={t("systemRound.unchanged")} />
              <ul className="dw-system-permission-list">
                <li>{t("systemRound.permission.data")}</li>
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}
