import {
  CapsuleButton,
  Dialog,
  GlassIconButton,
  InlineAlert,
  KpiTile,
  Progress,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tabs,
  Tag,
  Toggle,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { useT } from "../../i18n.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";
import { LicencesExample } from "./system-licences.js";
import { ModulesExample } from "./system-modules.js";
import { ResourcesExample } from "./system-resources.js";
import "./system-controls.css";

const systemTabs = ["processes", "resources", "licences", "modules"] as const;
type SystemTab = (typeof systemTabs)[number];
type SystemNavigation = ReactNode;

export function SystemControlsPreview({
  statusBackdrop = false,
  onStop,
  initialTab,
}: Readonly<{
  statusBackdrop?: boolean;
  onStop?: () => void;
  initialTab?: string | undefined;
}> = {}): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<SystemTab>(
    systemTabs.find((id) => id === initialTab) ?? "processes",
  );
  const navigation = (
    <Tabs
      idPrefix="system-controls"
      label={t("nav.system")}
      selected={tab}
      onSelect={setTab}
      items={systemTabs.map((id) => ({
        id,
        label: t(id === "licences" ? "system.tab.licences" : `installation.${id}`),
      }))}
    />
  );

  return (
    <div className="dw-review-section dw-system-controls">
      {tab === "processes" && (
        <ProcessesExample statusBackdrop={statusBackdrop} onStop={onStop} navigation={navigation} />
      )}
      {tab === "resources" && <ResourcesExample navigation={navigation} />}
      {tab === "licences" && (
        <LicencesExample
          navigation={navigation}
          onModules={() => {
            setTab("modules");
          }}
        />
      )}
      {tab === "modules" && <ModulesExample navigation={navigation} />}
    </div>
  );
}

const processes = [
  {
    name: "server",
    used: "180 MB",
    limit: "512 MB",
    kind: "core",
    cpu: "2%",
    status: "ready",
    uptime: "6 d",
    link: "",
  },
  {
    name: "postgres",
    used: "420 MB",
    limit: "2 GB",
    kind: "core",
    cpu: "1%",
    status: "ready",
    uptime: "6 d",
    link: "",
  },
  {
    name: "temporal",
    used: "310 MB",
    limit: "1 GB",
    kind: "core",
    cpu: "1%",
    status: "ready",
    uptime: "6 d",
    link: "",
  },
  {
    name: "neo4j",
    used: "1.1 GB",
    limit: "2 GB",
    kind: "core",
    cpu: "0%",
    status: "unhealthy",
    uptime: "4 min",
    link: "",
  },
  {
    name: "runner",
    used: "240 MB",
    limit: "1 GB",
    kind: "runner",
    cpu: "3%",
    status: "ready",
    uptime: "6 d",
    link: "",
  },
  {
    name: "claude-code",
    used: "640 MB",
    limit: "2 GB",
    kind: "work",
    cpu: "9%",
    status: "ready",
    uptime: "12 min",
    link: "Ajrly · DIW-412",
  },
  {
    name: "codex",
    used: "510 MB",
    limit: "2 GB",
    kind: "work",
    cpu: "1%",
    status: "stopping",
    uptime: "48 min",
    link: "Auvra · DIW-398",
  },
  {
    name: "vite dev",
    used: "330 MB",
    limit: "1 GB",
    kind: "work",
    cpu: "2%",
    status: "ready",
    uptime: "2 h",
    link: "Ajrly",
  },
  {
    name: "local-models",
    used: "560 MB",
    limit: "1 GB",
    kind: "modules",
    cpu: "2%",
    status: "ready",
    uptime: "2 h",
    link: "",
  },
  {
    name: "vector-search",
    used: "96 MB",
    limit: "1 GB",
    kind: "modules",
    cpu: "0%",
    status: "unhealthy",
    uptime: "4 min",
    link: "",
  },
  {
    name: "Terminal",
    used: "96 MB",
    limit: "512 MB",
    kind: "local",
    cpu: "0%",
    status: "ready",
    uptime: "6 d",
    link: "",
  },
  {
    name: "Diwan",
    used: "240 MB",
    limit: "1 GB",
    kind: "local",
    cpu: "1%",
    status: "ready",
    uptime: "6 d",
    link: "",
  },
] as const;
const processGroups = ["core", "runner", "work", "modules", "local"] as const;
type SampleProcess = (typeof processes)[number];
type ProcessStatus = SampleProcess["status"] | "stopped" | "starting" | "disabled";
type ProcessAction = "stop" | "forceStop" | "disable" | "restart";

function processStatusKey(status: ProcessStatus): string {
  return status === "disabled" ? "systemControls.disabled" : `installation.process.${status}`;
}

function processTone(status: ProcessStatus): "running" | "warning" | "neutral" {
  if (status === "ready") return "running";
  return status === "unhealthy" ? "warning" : "neutral";
}

function ProcessesExample({
  statusBackdrop,
  onStop,
  navigation,
}: Readonly<{
  statusBackdrop: boolean;
  onStop: (() => void) | undefined;
  navigation: SystemNavigation;
}>): React.JSX.Element {
  const { t } = useT();
  const [process, setProcess] = useState<SampleProcess>();
  const [action, setAction] = useState<ProcessAction>();
  const [stopSystem, setStopSystem] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [overrides, setOverrides] = useState<Partial<Record<string, ProcessStatus>>>({});
  const [login, setLogin] = useState<Partial<Record<string, boolean>>>({});
  const [scenario, setScenario] = useState("normal");
  const [collapsed, setCollapsed] = useState<readonly string[]>(["modules", "local"]);
  const readonly = scenario === "readonly";
  const leftovers = scenario === "leftovers";
  const openDetail = process !== undefined && action === undefined;
  const headingActions = !readonly && !stopped;
  const status = (sample: SampleProcess) =>
    stopped ? "stopped" : (overrides[sample.name] ?? sample.status);
  const clean = () => {
    setScenario("normal");
  };

  return (
    <>
      <PreviewHeading title={t("nav.system")} body={t("systemRound.lead")}>
        {!statusBackdrop && (
          <label className="dw-select-field">
            <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
            <select
              value={scenario}
              onChange={(event) => {
                setScenario(event.currentTarget.value);
                setProcess(undefined);
              }}
            >
              <option value="normal">{t("installation.processes")}</option>
              <option value="empty">{t("systemRound.emptyModules")}</option>
              <option value="leftovers">{t("systemControls.leftovers")}</option>
              <option value="readonly">{t("common.readOnly")}</option>
            </select>
          </label>
        )}
        {headingActions && !statusBackdrop && (
          <CapsuleButton
            icon="Retry"
            onClick={() => {
              setScenario(leftovers ? "normal" : "leftovers");
            }}
          >
            {t("systemRound.cleanLeftovers")}
          </CapsuleButton>
        )}
        {headingActions && (
          <CapsuleButton
            icon="Stop"
            onClick={
              onStop ??
              (() => {
                setStopSystem(true);
              })
            }
          >
            {t("systemPreview.stop")}
          </CapsuleButton>
        )}
        {stopped && (
          <CapsuleButton
            variant="Prominent"
            onClick={() => {
              setStopped(false);
            }}
          >
            {t("systemPreview.start")}
          </CapsuleButton>
        )}
      </PreviewHeading>
      {navigation}
      <div
        className="dw-review-section"
        role="tabpanel"
        id="system-controls-panel-processes"
        aria-labelledby="system-controls-tab-processes"
      >
        {readonly && (
          <InlineAlert
            tone="Info"
            title={t("systemRound.readonly")}
            body={t("systemRound.readonlyHelp")}
          />
        )}
        {leftovers && (
          <InlineAlert
            tone="Warning"
            title={t("systemRound.leftovers")}
            body={t("systemRound.leftoversHelp")}
            primary={{ label: t("systemControls.clean"), onClick: clean }}
          />
        )}
        {!readonly && !leftovers && !openDetail && (
          <div className="dw-preview-metrics dw-system-process-metrics">
            <KpiTile
              label={t("nav.system")}
              value={t(stopped ? "installation.process.stopped" : "status.running")}
              caption={stopped ? undefined : t("systemFrames.upSixDays")}
            />
            <KpiTile
              label={t("systemFrames.agentsWorking")}
              value={stopped ? "0" : "3"}
              caption={stopped ? undefined : t("systemFrames.needsTwo")}
            />
            <KpiTile
              label={t("installation.cpu")}
              value={stopped ? "0%" : "18%"}
              caption={t("systemFrames.cpuLimit")}
            />
            <KpiTile
              label={t("installation.memory")}
              value={stopped ? "0 GB" : "5.2 GB"}
              caption={t("systemFrames.memoryLimit")}
            />
          </div>
        )}
        <div className={openDetail ? "dw-system-control-split" : undefined}>
          <div className="dw-installation-table">
            <table aria-label={t("installation.processes")}>
              <thead>
                <tr>
                  <th scope="col">{t("installation.name")}</th>
                  {!openDetail && <th scope="col">{t("systemFrames.belongs")}</th>}
                  <th scope="col">{t("systemFrames.state")}</th>
                  <th scope="col">{t("installation.cpu")}</th>
                  <th scope="col">{t("installation.memory")}</th>
                  {!openDetail && <th scope="col">{t("systemFrames.uptime")}</th>}
                  <th scope="col">
                    <span className="dw-visually-hidden">{t("installation.actions")}</span>
                  </th>
                </tr>
              </thead>
              {processGroups.map((group) => {
                const empty = group === "modules" && scenario === "empty";
                const groupItems = empty ? [] : processes.filter(({ kind }) => kind === group);
                const expanded = !collapsed.includes(group);
                const span = openDetail ? 5 : 7;
                return (
                  <tbody key={group}>
                    <tr className="dw-system-process-group">
                      <th scope="rowgroup" colSpan={span}>
                        <button
                          type="button"
                          className="dw-system-group-title"
                          aria-expanded={expanded || empty}
                          onClick={() => {
                            if (!empty)
                              setCollapsed(
                                expanded
                                  ? [...collapsed, group]
                                  : collapsed.filter((item) => item !== group),
                              );
                          }}
                        >
                          {t(`systemControls.processGroup.${group}`)} · {groupItems.length}
                        </button>
                      </th>
                    </tr>
                    {empty && (
                      <tr>
                        <td colSpan={span}>{t("systemRound.noModules")}</td>
                      </tr>
                    )}
                    {expanded &&
                      groupItems.map((sample) => (
                        <tr
                          key={sample.name}
                          data-selected={process?.name === sample.name || undefined}
                        >
                          <th scope="row">
                            <button
                              type="button"
                              className="dw-member-name"
                              onClick={() => {
                                setProcess(sample);
                              }}
                            >
                              <bdi className="dw-type-mono-s" dir="ltr">
                                {sample.name}
                              </bdi>
                            </button>
                          </th>
                          {!openDetail && (
                            <td>
                              {sample.link ? (
                                <bdi dir="ltr">{sample.link}</bdi>
                              ) : (
                                t(
                                  group === "runner" || group === "local"
                                    ? "installation.thisMachine"
                                    : "nav.system",
                                )
                              )}
                            </td>
                          )}
                          <td>
                            <Tag tone={processTone(status(sample))}>
                              {t(processStatusKey(status(sample)))}
                            </Tag>
                          </td>
                          <td>
                            <bdi dir="ltr">{stopped ? "—" : sample.cpu}</bdi>
                          </td>
                          <td>
                            <bdi dir="ltr">{stopped ? "—" : sample.used}</bdi>
                          </td>
                          {!openDetail && (
                            <td>
                              <bdi dir="ltr">{stopped ? "—" : sample.uptime}</bdi>
                            </td>
                          )}
                          <td>
                            <GlassIconButton
                              icon="More"
                              size="SM"
                              label={t("systemFrames.processActions", { name: sample.name })}
                              onClick={() => {
                                setProcess(sample);
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                );
              })}
            </table>
          </div>
          {openDetail && (
            <aside
              className="dw-review-card dw-review-section dw-system-control-detail"
              aria-label={process.name}
            >
              <div className="dw-review-actions dw-preview-split">
                <strong>
                  <bdi>{process.name}</bdi>
                </strong>
                <GlassIconButton
                  icon="Close"
                  size="SM"
                  label={t("common.close")}
                  onClick={() => {
                    setProcess(undefined);
                  }}
                />
              </div>
              <div>
                <Tag tone={processTone(status(process))}>
                  {t(processStatusKey(status(process)))}
                </Tag>
              </div>
              {process.name === "neo4j" && status(process) === "unhealthy" && (
                <p className="dw-type-caption dw-text-secondary">{t("systemRound.healthFailed")}</p>
              )}
              <PreviewRows
                title={t("systemControls.lastHour")}
                rows={[
                  {
                    title: t("installation.memory"),
                    description: (
                      <bdi dir="ltr">
                        {process.used} / {process.limit}
                      </bdi>
                    ),
                    end: <Progress value={0.55} className="dw-system-detail-progress" />,
                  },
                  {
                    title: t("installation.cpu"),
                    description: <bdi dir="ltr">0.2 / 2</bdi>,
                    end: <Progress value={0.1} className="dw-system-detail-progress" />,
                  },
                ]}
              />
              <SectionHeader label={t("systemRound.details")} />
              <SettingsGroup>
                <SettingsRow
                  label={t("appFrames.limit")}
                  control={<bdi dir="ltr">{process.limit} · 2</bdi>}
                />
                <SettingsRow label={t("systemRound.restartsToday")} control="3" />
                <SettingsRow label={t("systemRound.pid")} control={<bdi dir="ltr">48213</bdi>} />
                <SettingsRow
                  label={t("systemRound.command")}
                  control={
                    <bdi dir="ltr">
                      {process.name} {process.kind === "core" ? "console" : "run"}
                    </bdi>
                  }
                />
                {process.kind === "core" && (
                  <SettingsRow
                    label={t("systemRound.startLogin")}
                    control={
                      <Toggle
                        label={t("systemRound.startLogin")}
                        checked={login[process.name] ?? true}
                        disabled={readonly || stopped}
                        onChange={(enabled) => {
                          setLogin({ ...login, [process.name]: enabled });
                        }}
                      />
                    }
                  />
                )}
              </SettingsGroup>
              {headingActions && (
                <div className="dw-review-actions">
                  {(["restart", "stop", "forceStop", "disable"] as const)
                    .filter((id) => id !== "disable" || process.kind === "core")
                    .map((id) => (
                      <CapsuleButton
                        key={id}
                        variant={id === "restart" ? "Prominent" : "Glass"}
                        className={
                          id === "forceStop" || id === "disable" ? "dw-system-danger" : undefined
                        }
                        onClick={() => {
                          setAction(id);
                        }}
                      >
                        {t(`systemControls.action.${id}`)}
                      </CapsuleButton>
                    ))}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
      {action !== undefined && process !== undefined && (
        <Dialog
          open
          icon={action === "restart" ? "Retry" : "Stop"}
          title={t(`systemRound.confirm.${action}`, { name: process.name })}
          body={t(`systemControls.actionHelp.${action}`)}
          onOpenChange={(open) => {
            if (!open) setAction(undefined);
          }}
          actions={
            <>
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setAction(undefined);
                }}
              >
                {t("common.cancel")}
              </CapsuleButton>
              <CapsuleButton
                variant="Prominent"
                className={
                  action === "forceStop" || action === "disable" ? "dw-system-danger" : undefined
                }
                onClick={() => {
                  const next = {
                    restart: "starting",
                    stop: "stopped",
                    forceStop: "stopped",
                    disable: "disabled",
                  } as const;
                  setOverrides({ ...overrides, [process.name]: next[action] });
                  setAction(undefined);
                  setProcess(undefined);
                }}
              >
                {t(`systemControls.action.${action}`)}
              </CapsuleButton>
            </>
          }
        />
      )}
      <Dialog
        open={stopSystem}
        icon="Stop"
        title={t("systemFrames.stopTitle")}
        body={t("systemFrames.stopLead")}
        onOpenChange={setStopSystem}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setStopSystem(false);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                setStopped(true);
                setProcess(undefined);
                setStopSystem(false);
              }}
            >
              {t("systemPreview.stop")}
            </CapsuleButton>
          </>
        }
      />
    </>
  );
}
