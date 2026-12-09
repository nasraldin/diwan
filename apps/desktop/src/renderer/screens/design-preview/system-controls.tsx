import {
  CapsuleButton,
  ConfirmationCard,
  GlassIconButton,
  KpiTile,
  EmptyState,
  InlineAlert,
  LicenceCard,
  Progress,
  SideSheetShell,
  Tabs,
  Tag,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const systemTabs = ["processes", "resources", "licences", "modules"] as const;
type SystemTab = (typeof systemTabs)[number];

export function SystemControlsPreview({
  statusBackdrop = false,
  onStop,
}: Readonly<{ statusBackdrop?: boolean; onStop?: () => void }> = {}): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<SystemTab>("processes");
  return (
    <div className="dw-review-section">
      <PreviewHeading
        title={t(statusBackdrop ? "nav.system" : "systemControls.title")}
        body={t("installation.systemLead")}
      >
        {onStop && (
          <CapsuleButton variant="Glass" icon="Stop" onClick={onStop}>
            {t("systemPreview.stop")}
          </CapsuleButton>
        )}
      </PreviewHeading>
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
      <div
        role="tabpanel"
        id={`system-controls-panel-${tab}`}
        aria-labelledby={`system-controls-tab-${tab}`}
      >
        {tab === "processes" && <ProcessesExample statusBackdrop={statusBackdrop} />}
        {tab === "resources" && <ResourcesExample />}
        {tab === "licences" && <LicencesExample />}
        {tab === "modules" && <ModulesExample />}
      </div>
    </div>
  );
}

const processes = [
  { name: "server", used: "180 MB", limit: "512 MB", kind: "core" },
  { name: "neo4j", used: "1.1 GB", limit: "2 GB", kind: "core" },
  { name: "postgres", used: "420 MB", limit: "2 GB", kind: "core" },
  { name: "temporal", used: "310 MB", limit: "1 GB", kind: "core" },
  { name: "runner", used: "240 MB", limit: "1 GB", kind: "runner" },
  { name: "claude-code", used: "640 MB", limit: "2 GB", kind: "work" },
  { name: "codex", used: "510 MB", limit: "2 GB", kind: "work" },
  { name: "vite", used: "330 MB", limit: "1 GB", kind: "local" },
] as const;
type SampleProcess = (typeof processes)[number];
type ProcessAction = "stop" | "forceStop" | "disable" | "restart";

function ProcessesExample({
  statusBackdrop,
}: Readonly<{ statusBackdrop: boolean }>): React.JSX.Element {
  const { t } = useT();
  const [process, setProcess] = useState<SampleProcess>();
  const [action, setAction] = useState<ProcessAction>();
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [readOnly, setReadOnly] = useState(false);
  const [leftovers, setLeftovers] = useState(true);
  const status = (name: string) => t(overrides[name] ?? "installation.process.ready");

  return (
    <div className="dw-review-section">
      {!statusBackdrop && (
        <Toggle
          checked={readOnly}
          label={t("common.readOnly")}
          onChange={(value) => {
            setReadOnly(value);
            setAction(undefined);
          }}
        />
      )}
      {leftovers && !statusBackdrop && (
        <InlineAlert
          tone="Warning"
          title={t("systemControls.leftovers")}
          primary={
            readOnly
              ? undefined
              : {
                  label: t("systemControls.clean"),
                  onClick: () => {
                    setLeftovers(false);
                  },
                }
          }
        />
      )}
      <div className="dw-preview-metrics dw-system-process-metrics">
        <KpiTile
          label={t("nav.system")}
          value={t("status.running")}
          caption={t("systemFrames.upSixDays")}
        />
        <KpiTile
          label={t("systemFrames.agentsWorking")}
          value="3"
          caption={t("systemFrames.needsTwo")}
        />
        <KpiTile label={t("installation.cpu")} value="18%" caption={t("systemFrames.cpuLimit")} />
        <KpiTile
          label={t("installation.memory")}
          value="5.2 GB"
          caption={t("systemFrames.memoryLimit")}
        />
      </div>
      <div className="dw-installation-table">
        <table aria-label={t("installation.processes")}>
          <thead>
            <tr>
              {[
                t("installation.name"),
                t("systemFrames.belongs"),
                t("systemFrames.state"),
                t("installation.cpu"),
                t("installation.memory"),
                t("systemFrames.uptime"),
                t("membersFrames.actions"),
              ].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          {(["core", "runner", "work", "modules", "local"] as const).map((group) => {
            const items = processes.filter(({ kind }) => kind === group);
            return (
              <tbody key={group}>
                <tr className="dw-system-process-group">
                  <th scope="rowgroup" colSpan={7}>
                    {t(`systemControls.processGroup.${group}`)} · {items.length}
                  </th>
                </tr>
                {items.length === 0 && !statusBackdrop && (
                  <tr>
                    <td colSpan={7}>{t("systemControls.emptyGroup")}</td>
                  </tr>
                )}
                {items.map((sample) => (
                  <tr key={sample.name}>
                    <th scope="row">
                      <bdi className="dw-type-mono-s" dir="ltr">
                        {sample.name}
                      </bdi>
                    </th>
                    <td>
                      {group === "work" ? (
                        <bdi dir="ltr">Ajrly · AJR-142</bdi>
                      ) : group === "runner" ? (
                        t("installation.thisMachine")
                      ) : (
                        "–"
                      )}
                    </td>
                    <td>
                      <Tag tone={overrides[sample.name] === undefined ? "running" : "neutral"}>
                        {status(sample.name)}
                      </Tag>
                    </td>
                    <td>
                      <bdi dir="ltr">{group === "work" ? "9%" : "2%"}</bdi>
                    </td>
                    <td>
                      <bdi dir="ltr">{sample.used}</bdi>
                    </td>
                    <td>
                      {t(group === "work" ? "systemFrames.recently" : "systemFrames.upSixDays")}
                    </td>
                    <td>
                      <GlassIconButton
                        icon="More"
                        size="SM"
                        label={t("systemFrames.processActions", { name: sample.name })}
                        onClick={() => {
                          setProcess(sample);
                          setAction(undefined);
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
      {process !== undefined && (
        <SideSheetShell
          open
          title={process.name}
          closeLabel={t("common.close")}
          onClose={() => {
            setProcess(undefined);
          }}
        >
          <div className="dw-review-section">
            <InlineAlert tone="Info" title={status(process.name)} />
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
                  end: <Progress value={40} />,
                },
                {
                  title: t("installation.cpu"),
                  description: <bdi dir="ltr">0.2 / 2</bdi>,
                  end: <Progress value={10} />,
                },
              ]}
            />
            <div className="dw-review-actions">
              {(["restart", "stop", "forceStop", "disable"] as const)
                .filter((id) => id !== "disable" || process.kind === "core")
                .map((id) => (
                  <CapsuleButton
                    key={id}
                    variant="Glass"
                    disabled={readOnly}
                    onClick={() => {
                      setAction(id);
                    }}
                  >
                    {t(`systemControls.action.${id}`)}
                  </CapsuleButton>
                ))}
            </div>
            {action !== undefined && (
              <ConfirmationCard
                title={t(`systemControls.action.${action}`)}
                description={t(`systemControls.actionHelp.${action}`)}
                confirmLabel={t("common.continue")}
                cancelLabel={t("common.cancel")}
                risk={action === "forceStop" || action === "disable" ? "high" : "normal"}
                onConfirm={() => {
                  const next = {
                    restart: "installation.process.starting",
                    stop: "installation.process.stopped",
                    forceStop: "installation.process.stopped",
                    disable: "systemControls.disabled",
                  } as const;
                  setOverrides({ ...overrides, [process.name]: next[action] });
                  setAction(undefined);
                }}
                onCancel={() => {
                  setAction(undefined);
                }}
              />
            )}
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}

const presets = {
  light: ["1", "1", "1"],
  balanced: ["2", "1", "2"],
  capable: ["3", "2", "4"],
} as const;
type Preset = keyof typeof presets;

function ResourcesExample(): React.JSX.Element {
  const { t } = useT();
  const [preset, setPreset] = useState<Preset>("balanced");
  const [limits, setLimits] = useState<readonly string[]>(presets.balanced);
  const [hardware, setHardware] = useState(false);
  const [above, setAbove] = useState(false);
  const [restart, setRestart] = useState(false);
  const [applied, setApplied] = useState(false);
  const names = ["postgres", "temporal", "agents"] as const;
  const memory = hardware ? 6 : 8;
  const total = limits.reduce((sum, value) => sum + Number(value), 0);

  return (
    <form
      className="dw-review-fields"
      onSubmit={(event) => {
        event.preventDefault();
        setApplied(false);
        if (total > memory) setAbove(true);
        else setRestart(true);
      }}
    >
      <div className="dw-review-actions">
        {(Object.keys(presets) as Preset[]).map((id) => (
          <CapsuleButton
            key={id}
            type="button"
            variant={id === preset ? "Prominent" : "Glass"}
            onClick={() => {
              setPreset(id);
              setLimits(presets[id]);
              setApplied(false);
            }}
          >
            {t(`systemControls.preset.${id}`)}
          </CapsuleButton>
        ))}
        <CapsuleButton
          type="button"
          variant="Glass"
          onClick={() => {
            setHardware(!hardware);
          }}
        >
          {t("systemControls.hardwareChanged")}
        </CapsuleButton>
      </div>
      <div className="dw-review-card dw-review-section">
        <h2>{t("installation.memory")}</h2>
        <bdi dir="ltr">
          {total} / {memory} GB
        </bdi>
        <Progress value={(total / memory) * 100} />
      </div>
      {hardware && (
        <InlineAlert
          tone="Warning"
          title={t("systemControls.hardwareChanged")}
          body={t("systemControls.hardwareHelp")}
        />
      )}
      <div className="dw-review-field-pair">
        {names.map((name, index) => (
          <TextField
            key={name}
            label={name === "agents" ? t("nav.agents") : name}
            type="number"
            dir="ltr"
            min="0.5"
            step="0.5"
            required
            value={limits[index] ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              setLimits(limits.map((limit, position) => (position === index ? value : limit)));
              setApplied(false);
            }}
          />
        ))}
      </div>
      <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
      {above && (
        <ConfirmationCard
          title={t("systemControls.above")}
          description={t("systemControls.aboveHelp")}
          confirmLabel={t("systemControls.keepLimits")}
          cancelLabel={t("common.back")}
          onConfirm={() => {
            setAbove(false);
            setRestart(true);
          }}
          onCancel={() => {
            setAbove(false);
          }}
        />
      )}
      {restart && (
        <ConfirmationCard
          title={t("systemControls.restartNeeded")}
          description={t("systemControls.restartHelp")}
          confirmLabel={t("systemControls.restartNow")}
          cancelLabel={t("systemControls.restartLater")}
          onConfirm={() => {
            setRestart(false);
            setApplied(true);
          }}
          onCancel={() => {
            setRestart(false);
            setApplied(true);
          }}
        />
      )}
      {applied && <InlineAlert tone="Info" title={t("lifecycle.saved")} />}
    </form>
  );
}

function LicencesExample(): React.JSX.Element {
  const { t } = useT();
  const [status, setStatus] = useState<
    "none" | "missing" | "valid" | "soon" | "expired" | "invalid"
  >("missing");
  const [stage, setStage] = useState<"input" | "check">();
  const [kind, setKind] = useState<"key" | "file" | "code">("key");
  return (
    <div className="dw-review-section">
      <label>
        {t("languagesPreview.scenario")}{" "}
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as typeof status);
          }}
        >
          {(["none", "missing", "valid", "soon", "expired", "invalid"] as const).map((id) => (
            <option key={id} value={id}>
              {t(`systemControls.licence.${id}`)}
            </option>
          ))}
        </select>
      </label>
      <LicenceCard
        name={t("system.communityEdition")}
        edition="Apache-2.0"
        status={t("prefs.security.enabled")}
        ends={t("system.perpetual")}
        unlocks={t("system.communityUnlocks")}
      />
      {status === "none" ? (
        <EmptyState
          icon="Shield"
          title={t("systemControls.licence.none")}
          body={t("systemControls.licence.noneHelp")}
        />
      ) : (
        <LicenceCard
          name={t("systemControls.licence.sample")}
          edition="Example"
          status={t(`systemControls.licence.${status}`)}
          statusTone={status === "valid" ? "success" : "neutral"}
          ends={status === "missing" ? "—" : "2027-11-20"}
          unlocks={t("systemControls.licence.covers")}
          primaryActionLabel={t("systemControls.licence.add")}
          onPrimaryAction={() => {
            setStage("input");
          }}
          {...(status === "valid"
            ? {
                secondaryActionLabel: t("systemControls.remove"),
                onSecondaryAction: () => {
                  setStatus("missing");
                },
              }
            : {})}
        />
      )}
      {stage !== undefined && (
        <SideSheetShell
          open
          title={t("systemControls.licence.add")}
          closeLabel={t("common.close")}
          onClose={() => {
            setStage(undefined);
          }}
        >
          {stage === "input" ? (
            <form
              className="dw-review-fields"
              onSubmit={(event) => {
                event.preventDefault();
                setStage("check");
              }}
            >
              <label>
                {t("systemControls.licence.form")}{" "}
                <select
                  value={kind}
                  onChange={(event) => {
                    setKind(event.target.value as typeof kind);
                  }}
                >
                  {(["key", "file", "code"] as const).map((id) => (
                    <option key={id} value={id}>
                      {t(`systemControls.licence.${id}`)}
                    </option>
                  ))}
                </select>
              </label>
              <TextField
                label={t(`systemControls.licence.${kind}`)}
                defaultValue={kind === "file" ? "example.licence" : "EXAMPLE-1234"}
                key={kind}
                required
                dir="ltr"
              />
              <CapsuleButton type="submit">{t("common.continue")}</CapsuleButton>
            </form>
          ) : (
            <ConfirmationCard
              title={t("systemControls.licence.check")}
              description={t("systemControls.licence.checkHelp")}
              confirmLabel={t("systemControls.apply")}
              cancelLabel={t("common.cancel")}
              onConfirm={() => {
                setStatus("valid");
                setStage(undefined);
              }}
              onCancel={() => {
                setStage(undefined);
              }}
            />
          )}
        </SideSheetShell>
      )}
    </div>
  );
}

type ModuleStage = "fetch" | "review" | "approve" | "installed" | "refused" | "update";

function ModulesExample(): React.JSX.Element {
  const { t } = useT();
  const [stage, setStage] = useState<ModuleStage>();
  const [detail, setDetail] = useState(false);
  const [lockdown, setLockdown] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [scope, setScope] = useState("project");

  return (
    <div className="dw-review-section">
      <div className="dw-review-actions">
        <CapsuleButton
          onClick={() => {
            setStage("fetch");
          }}
          disabled={lockdown}
        >
          {t("systemControls.module.install")}
        </CapsuleButton>
        <Toggle
          label={t("settingsPreview.lockdown")}
          checked={lockdown}
          onChange={(value) => {
            setLockdown(value);
            if (value) setStage(undefined);
          }}
        />
      </div>
      {lockdown && <InlineAlert tone="Warning" title={t("systemControls.module.locked")} />}
      <PreviewRows
        title={t("installation.modules")}
        rows={[
          {
            title: t("systemControls.module.sample"),
            description: t("systemControls.module.marked"),
            end: (
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setDetail(true);
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            ),
          },
        ]}
      />
      {detail && (
        <SideSheetShell
          open
          title={t("systemControls.module.sample")}
          closeLabel={t("common.close")}
          onClose={() => {
            setDetail(false);
          }}
        >
          <div className="dw-review-section">
            <PreviewRows
              title={t("systemControls.module.permissions")}
              rows={[
                { title: t("systemControls.module.permissionFiles") },
                { title: t("systemControls.module.permissionNetwork") },
                { title: t("installation.memory"), description: <bdi>1 GB</bdi> },
              ]}
            />
            <Toggle
              label={t("prefs.security.enabled")}
              checked={enabled && !lockdown}
              disabled={lockdown}
              onChange={setEnabled}
            />
            <CapsuleButton
              disabled={lockdown}
              onClick={() => {
                setDetail(false);
                setStage("update");
              }}
            >
              {t("systemPreview.update")}
            </CapsuleButton>
          </div>
        </SideSheetShell>
      )}
      {stage !== undefined && (
        <article className="dw-review-card dw-review-section">
          <h2>{t(`systemControls.module.${stage}`)}</h2>
          <p>
            <bdi dir="ltr" className="dw-mono">
              sha256:9f2c…41ab
            </bdi>
          </p>
          {(stage === "review" || stage === "update") && (
            <PreviewRows
              title={t("systemControls.module.permissions")}
              rows={[
                { title: t("systemControls.module.permissionFiles") },
                { title: t("systemControls.module.permissionNetwork") },
              ]}
            />
          )}
          {stage === "approve" && (
            <label>
              {t("management.profile.scope")}{" "}
              <select
                value={scope}
                onChange={(event) => {
                  setScope(event.target.value);
                }}
              >
                <option value="project">{t("management.profile.project")}</option>
                <option value="workspace">{t("management.profile.workspace")}</option>
              </select>
            </label>
          )}
          {stage === "refused" && (
            <InlineAlert tone="Error" title={t("systemControls.module.changedDigest")} />
          )}
          <div className="dw-review-actions">
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setStage(undefined);
              }}
            >
              {t(stage === "installed" ? "common.done" : "common.cancel")}
            </CapsuleButton>
            {stage === "fetch" && (
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setStage("refused");
                }}
              >
                {t("systemControls.module.showRefused")}
              </CapsuleButton>
            )}
            {stage !== "installed" && (
              <CapsuleButton
                onClick={() => {
                  const next = {
                    fetch: "review",
                    review: "approve",
                    approve: "installed",
                    refused: "fetch",
                    update: "approve",
                  } as const;
                  setStage(next[stage]);
                }}
              >
                {t(
                  stage === "approve" ? "systemControls.module.approveInstall" : "common.continue",
                )}
              </CapsuleButton>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
