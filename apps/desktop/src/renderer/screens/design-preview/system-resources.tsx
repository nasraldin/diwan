import {
  CapsuleButton,
  Dialog,
  InlineAlert,
  KpiTile,
  Progress,
  SectionHeader,
  SegmentedControl,
  Tag,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { useT } from "../../i18n.js";
import { InstallationTable } from "../system.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const resources = [
  { id: "postgres", used: 0.42, label: "420 MB", minimum: 0.5 },
  { id: "temporal", used: 0.31, label: "310 MB", minimum: 0.25 },
  { id: "neo4j", used: 1.1, label: "1.1 GB", minimum: 1 },
  { id: "runner", used: 0.24, label: "240 MB", minimum: 0.25 },
  { id: "agents", used: 0.64, label: "640 MB", minimum: 1 },
  { id: "dev", used: 3.9, label: "3.9 GB", minimum: 0.5 },
] as const;
const presets = {
  light: { limits: [1, 0.5, 1, 0.5, 1, 2], concurrency: [2, 1, 1] },
  balanced: { limits: [2, 1, 2, 1, 2, 4], concurrency: [4, 2, 1] },
  capable: { limits: [4, 2, 4, 2, 8, 8], concurrency: [8, 4, 2] },
} as const;
type Preset = keyof typeof presets;
const presetsList = ["light", "balanced", "capable"] as const;

function capacity(size: number): string {
  return size < 1 ? `${String(size * 1024)} MB` : `${String(size)} GB`;
}

export function ResourcesExample({
  navigation,
}: Readonly<{ navigation: ReactNode }>): React.JSX.Element {
  const { t } = useT();
  const [preset, setPreset] = useState<Preset>("balanced");
  const [limits, setLimits] = useState<readonly string[]>(presets.balanced.limits.map(String));
  const [configuredMemory, setConfiguredMemory] = useState(32);
  const [hardware, setHardware] = useState(32);
  const [appliedLimits, setAppliedLimits] = useState<readonly string[]>(
    presets.balanced.limits.map(String),
  );
  const [above, setAbove] = useState(false);
  const [restart, setRestart] = useState(false);
  const [saved, setSaved] = useState(false);
  const total = limits.reduce((sum, value) => sum + Number(value), 0);
  const belowMinimum = resources.some(({ minimum }, index) => Number(limits[index]) < minimum);
  const changed = limits.some((value, index) => value !== appliedLimits[index]);
  const setDefaults = (id: Preset) => {
    setPreset(id);
    setLimits(presets[id].limits.map(String));
    setSaved(false);
    setRestart(false);
  };
  const propose = () => {
    setConfiguredMemory(hardware);
    setDefaults(hardware > 32 ? "capable" : "balanced");
  };

  const apply = () => {
    setRestart(false);
    setSaved(true);
    setAppliedLimits(limits);
  };

  return (
    <>
      <PreviewHeading title={t("nav.system")} body={t("systemRound.lead")}>
        <CapsuleButton icon="Sliders" onClick={propose}>
          {t("systemRound.proposeSizes")}
        </CapsuleButton>
        <label className="dw-select-field">
          <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
          <select
            value={hardware === configuredMemory ? "normal" : "hardware"}
            onChange={(event) => {
              const otherMachineMemory = configuredMemory === 32 ? 64 : 32;
              setHardware(
                event.currentTarget.value === "hardware" ? otherMachineMemory : configuredMemory,
              );
            }}
          >
            <option value="normal">{t("installation.resources")}</option>
            <option value="hardware">{t("systemControls.hardwareChanged")}</option>
          </select>
        </label>
      </PreviewHeading>
      {navigation}
      <form
        className="dw-review-section"
        role="tabpanel"
        id="system-controls-panel-resources"
        aria-labelledby="system-controls-tab-resources"
        onSubmit={(event) => {
          event.preventDefault();
          if (belowMinimum) return;
          setSaved(false);
          if (total > hardware) setAbove(true);
          else setRestart(true);
        }}
      >
        {hardware !== configuredMemory && (
          <InlineAlert
            tone="Info"
            title={t("systemRound.hardwareChanged")}
            body={t("systemRound.hardwareHelp", { current: hardware, previous: configuredMemory })}
            primary={{ label: t("systemRound.newProposal"), onClick: propose }}
          />
        )}
        {restart ? (
          <InlineAlert
            tone="Warning"
            title={t("systemControls.restartNeeded")}
            body={t("systemControls.restartHelp")}
            primary={{ label: t("systemControls.restartNow"), onClick: apply }}
            secondary={{ label: t("systemControls.restartLater"), onClick: apply }}
          />
        ) : (
          <div className="dw-preview-metrics">
            <KpiTile
              label={t("installation.memory")}
              value={capacity(configuredMemory)}
              caption={t("systemFrames.memoryLimit")}
            />
            <KpiTile
              label={t("installation.cpu")}
              value={t("systemRound.cores", { count: 10 })}
              caption={t("systemRound.coreLimit")}
            />
            <KpiTile
              label={t("systemRound.freeDisk")}
              value="412 GB"
              caption={t("systemRound.diskLimit")}
            />
            <KpiTile
              label={t("systemRound.graphics")}
              value={t("systemRound.builtIn")}
              caption={t("systemRound.sharedMemory")}
            />
          </div>
        )}
        <div className="dw-system-control-split">
          <div className="dw-review-section">
            <SectionHeader label={t("systemRound.components")} />
            <InstallationTable
              label={t("systemRound.components")}
              columns={[
                t("systemRound.component"),
                t("systemRound.inUse"),
                t("appFrames.limit"),
                t("systemRound.minimum"),
                t("systemFrames.state"),
              ]}
              rows={resources.map(({ id, used, label, minimum }, index) => {
                const limit = Number(limits[index]);
                const under = limit < minimum;
                const name = id === "agents" || id === "dev" ? t(`systemRound.resource.${id}`) : id;
                let status: React.ReactNode = "—";
                if (id === "dev") {
                  status = <Tag tone="danger">{t("systemRound.refusedWork")}</Tag>;
                } else if (id === "neo4j" && restart) {
                  status = <Tag tone="warning">{t("systemControls.restartNeeded")}</Tag>;
                }
                return {
                  id,
                  cells: [
                    <span key="component" className="dw-system-row-meta">
                      <bdi className="dw-type-mono-s">{name}</bdi>
                      <span>{t(`systemRound.resourceHelp.${id}`)}</span>
                    </span>,
                    <span key="usage" className="dw-system-row-meta">
                      <bdi dir="ltr">{label}</bdi>
                      <Progress value={Math.min(100, used / Math.max(minimum, limit))} />
                    </span>,
                    <span key="limit" className="dw-system-limit">
                      <input
                        className="dw-project-wizard__command"
                        type="number"
                        step="0.25"
                        min="0.25"
                        dir="ltr"
                        required
                        value={limits[index]}
                        aria-label={t("systemRound.limitFor", { component: name })}
                        aria-invalid={under || undefined}
                        onChange={(event) => {
                          const value = event.currentTarget.value;
                          setLimits((all) =>
                            all.map((entry, position) => (position === index ? value : entry)),
                          );
                          setSaved(false);
                        }}
                      />
                      <bdi dir="ltr">GB</bdi>
                    </span>,
                    <bdi
                      key="minimum"
                      dir="ltr"
                      className={under ? "dw-system-limit-error" : undefined}
                    >
                      {capacity(minimum)}
                    </bdi>,
                    status,
                  ],
                };
              })}
            />
          </div>
          <div className="dw-review-section">
            <SectionHeader label={t("systemRound.preset")} />
            <SegmentedControl
              name="system-resource-preset"
              label={t("systemRound.preset")}
              value={preset}
              onChange={setDefaults}
              options={presetsList.map((value) => ({
                value,
                label: t(`systemControls.preset.${value}`),
              }))}
            />
            <PreviewRows
              title={t("systemRound.concurrency")}
              rows={["agents", "environments", "builds"].map((id, index) => ({
                id,
                title: t(`systemRound.concurrent.${id}`),
                description: t(`systemRound.concurrentHelp.${id}`),
                end: <bdi>{presets[preset].concurrency[index]}</bdi>,
              }))}
            />
            <p className="dw-type-caption dw-text-secondary">{t("systemRound.enforcement")}</p>
            <CapsuleButton
              type="submit"
              variant="Prominent"
              disabled={!changed || belowMinimum || restart}
            >
              {t("common.save")}
            </CapsuleButton>
            {saved && <InlineAlert tone="Info" title={t("lifecycle.saved")} />}
          </div>
        </div>
      </form>
      <Dialog
        open={above}
        icon="Alert"
        title={t("systemControls.above")}
        body={t("systemRound.aboveHelp", { total, hardware })}
        onOpenChange={setAbove}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setAbove(false);
              }}
            >
              {t("common.back")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                setAbove(false);
                setRestart(true);
              }}
            >
              {t("systemControls.keepLimits")}
            </CapsuleButton>
          </>
        }
      />
    </>
  );
}
