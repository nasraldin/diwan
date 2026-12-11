import {
  CapsuleButton,
  Checkbox,
  Dialog,
  EmptyState,
  Kbd,
  LogoSymbol,
  ModalShell,
  ProvisioningStep,
  Toggle,
  type IconName,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";
import { SystemControlsPreview } from "./system-controls.js";

const systemStates = [
  "running",
  "stopped",
  "starting",
  "unreachable",
  "background",
  "settings",
  "tray",
] as const;
type SystemState = (typeof systemStates)[number];
type ServiceAction = "stop" | "remove" | "update";
const startup = ["postgres", "temporal", "memory", "server", "runner"] as const;
const exampleHost = "https://studio.example.test";

function openExample(screen: string): void {
  navigateWithinWorkflow(screen);
}

const settingsSections = [
  ["prefs.nav.autonomy", "Shield"],
  ["systemFrames.rules", "Sliders"],
  ["prefs.nav.approvals", "Lock"],
  ["prefs.nav.notifications", "Bell"],
  ["nav.agents", "Agent"],
  ["systemFrames.skills", "Sparkle"],
  ["prefs.nav.devices", "Laptop"],
  ["systemFrames.appearance", "Globe"],
  ["systemFrames.activity", "Activity"],
  ["nav.system", "Server"],
] as const satisfies readonly (readonly [string, IconName])[];

function SystemSettingsExample({
  onAction,
  onProcesses,
  version,
}: Readonly<{
  onAction: (action: ServiceAction) => void;
  onProcesses: () => void;
  version: string;
}>): React.JSX.Element {
  const { t } = useT();
  const [connection, setConnection] = useState("local");
  const [channel, setChannel] = useState("stable");
  const [login, setLogin] = useState(true);
  const [notch, setNotch] = useState(true);
  const [notchLogin, setNotchLogin] = useState(true);
  return (
    <div className="dw-system-preview-settings">
      <nav className="dw-review-card dw-system-preview-navigation" aria-label={t("nav.settings")}>
        {settingsSections.map(([key, icon]) => (
          <CapsuleButton
            key={key}
            variant="Plain"
            icon={icon}
            aria-current={key === "nav.system" ? "page" : undefined}
            onClick={() => {
              if (key !== "nav.system") openExample("settings");
            }}
          >
            {t(key)}
          </CapsuleButton>
        ))}
      </nav>
      <div className="dw-review-section">
        <PreviewHeading title={t("nav.system")} body={t("systemFrames.settingsLead")}>
          <CapsuleButton variant="Glass" icon="Activity" onClick={onProcesses}>
            {t("systemFrames.openProcesses")}
          </CapsuleButton>
        </PreviewHeading>
        <PreviewRows
          title={t("systemFrames.where")}
          rows={[
            {
              title: t("systemFrames.connection"),
              description: t("systemFrames.connectionLead"),
              end: (
                <select
                  aria-label={t("systemFrames.connection")}
                  value={connection}
                  onChange={(event) => {
                    setConnection(event.currentTarget.value);
                  }}
                >
                  <option value="local">{t("installation.thisMachine")}</option>
                  <option value="remote">{t("firstRun.where.server")}</option>
                </select>
              ),
            },
            {
              title: t("systemPreview.startLogin"),
              description: t("systemFrames.startLoginLead"),
              end: (
                <Toggle label={t("systemPreview.startLogin")} checked={login} onChange={setLogin} />
              ),
            },
          ]}
        />
        <PreviewRows
          title={t("systemFrames.versionUpdates")}
          rows={[
            { title: t("systemFrames.version"), end: <bdi dir="ltr">{version}</bdi> },
            {
              title: t("systemFrames.updateChannel"),
              end: (
                <select
                  aria-label={t("systemFrames.updateChannel")}
                  value={channel}
                  onChange={(event) => {
                    setChannel(event.currentTarget.value);
                  }}
                >
                  <option value="stable">{t("systemFrames.stable")}</option>
                  <option value="preview">{t("designPreview.sample")}</option>
                </select>
              ),
            },
            ...(version === "0.1.0"
              ? [
                  {
                    title: t("systemFrames.updateReady", { version: "\u20660.1.1\u2069" }),
                    description: t("systemPreview.updateBody"),
                    end: (
                      <CapsuleButton
                        onClick={() => {
                          onAction("update");
                        }}
                      >
                        {t("systemFrames.install")}
                      </CapsuleButton>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <PreviewRows
          title={t("systemFrames.notchGroup")}
          rows={[
            {
              title: t("systemPreview.notch"),
              description: t("systemFrames.notchLead"),
              end: <Toggle label={t("systemPreview.notch")} checked={notch} onChange={setNotch} />,
            },
            {
              title: t("systemFrames.notchLogin"),
              end: (
                <Toggle
                  label={t("systemFrames.notchLogin")}
                  checked={notchLogin}
                  onChange={setNotchLogin}
                />
              ),
            },
          ]}
        />
        <PreviewRows
          title={t("systemFrames.stopRemove")}
          rows={[
            {
              title: t("systemPreview.remove"),
              description: t("systemPreview.removeBody"),
              end: (
                <CapsuleButton
                  onClick={() => {
                    onAction("remove");
                  }}
                >
                  {t("systemControls.remove")}
                </CapsuleButton>
              ),
            },
          ]}
        />
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            onAction("stop");
          }}
        >
          {t("systemPreview.stop")}
        </CapsuleButton>
      </div>
    </div>
  );
}

function TrayExample({
  onStart,
  onStop,
  onNotice,
}: Readonly<{ onStart: () => void; onStop: () => void; onNotice: () => void }>): React.JSX.Element {
  const { t } = useT();
  const [paused, setPaused] = useState(false);
  return (
    <div className="dw-tray-examples">
      {(["running", "stopped"] as const).map((status) => {
        const running = status === "running";
        const commands = [
          {
            label: t("systemFrames.openApp"),
            onClick: () => {
              openExample("home");
            },
          },
          ...(running
            ? [
                {
                  label: t("assistant.ask"),
                  onClick: () => {
                    openExample("assistant");
                  },
                  shortcut: "⌘J",
                },
                {
                  label: t(paused ? "shell.resumeAll" : "shell.pauseAll"),
                  onClick: () => {
                    setPaused(!paused);
                  },
                },
              ]
            : []),
          {
            label: t("installation.processes"),
            onClick: () => {
              openExample("system-controls");
            },
          },
          {
            label: t(running ? "systemPreview.stop" : "systemPreview.start"),
            onClick: running ? onStop : onStart,
            separator: true,
          },
          {
            label: t("nav.settings"),
            onClick: () => {
              openExample("system-settings");
            },
            shortcut: "⌘,",
            separator: true,
          },
          { label: t("systemFrames.quit"), onClick: onNotice, shortcut: "⌘Q" },
        ];
        return (
          <section
            className="dw-tray-example"
            key={status}
            aria-label={t(`systemPreview.${status}`)}
          >
            <div className="dw-tray-example__bar">
              <LogoSymbol variant="Color" size={18} />
              <i data-running={running || undefined} />
              <bdi dir="ltr">9:41</bdi>
            </div>
            <div className="dw-tray-example__menu">
              <p>{t(`systemPreview.${status}`)}</p>
              {running && (
                <p className="dw-type-caption dw-text-secondary">
                  {t(paused ? "homeFrames.allPaused" : "systemFrames.trayCounts")}
                </p>
              )}
              {commands.map(({ label, onClick, separator, shortcut }) => (
                <button
                  key={label}
                  type="button"
                  className="dw-tray-example__command"
                  data-divider={separator}
                  onClick={onClick}
                >
                  {label}
                  {shortcut && <Kbd>{shortcut}</Kbd>}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function StartupProgress({
  step,
  onContinue,
}: Readonly<{ step: number; onContinue: () => void }>): React.JSX.Element {
  const { t } = useT();
  return (
    <>
      <PreviewHeading title={t("systemPreview.starting")} body={t("systemPreview.startingBody")} />
      <div className="dw-review-card dw-system-startup">
        {startup.map((service, index) => {
          const label =
            service === "runner"
              ? t("systemFrames.runner")
              : t(`controlPlane.component.${service}`);
          if (index < step) {
            return (
              <ProvisioningStep
                key={service}
                label={label}
                state="done"
                detail={index === 0 ? "1.2 s" : "2.4 s"}
              />
            );
          }
          return (
            <ProvisioningStep
              key={service}
              label={label}
              state={index === step ? "running" : "pending"}
            />
          );
        })}
      </div>
      <CapsuleButton variant="Plain" onClick={onContinue}>
        {t("common.continue")}
      </CapsuleButton>
    </>
  );
}

function ServiceUnavailable({
  state,
  onStart,
}: Readonly<{
  state: "stopped" | "unreachable";
  onStart: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const stopped = state === "stopped";
  const secondary = stopped
    ? {
        label: "systemFrames.openProcesses",
        icon: "Activity" as const,
        onClick: () => {
          openExample("system-controls");
        },
      }
    : { label: "systemPreview.local", icon: "Laptop" as const, onClick: onStart };

  return (
    <div className="dw-system-unavailable">
      <EmptyState
        icon="Inbox"
        title={t(`systemPreview.${state}`)}
        body={t(`systemPreview.${state}Body`)}
        action={
          <CapsuleButton variant="Prominent" onClick={onStart}>
            {t(stopped ? "systemPreview.start" : "controlPlane.action.retry")}
          </CapsuleButton>
        }
      />
      {!stopped && (
        <bdi dir="ltr" className="dw-type-mono-s dw-text-secondary">
          {exampleHost}
        </bdi>
      )}
      <CapsuleButton variant="Plain" icon={secondary.icon} onClick={secondary.onClick}>
        {t(secondary.label)}
      </CapsuleButton>
    </div>
  );
}

export function SystemStatusPreview({
  settings = false,
  initialState,
}: Readonly<{ settings?: boolean; initialState?: string | undefined }> = {}): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<SystemState>(
    systemStates.find((id) => id === initialState) ?? (settings ? "settings" : "starting"),
  );
  const [step, setStep] = useState(2);
  const [action, setAction] = useState<ServiceAction>();
  const [hideNotice, setHideNotice] = useState(false);
  const [keepData, setKeepData] = useState(true);
  const [version, setVersion] = useState("0.1.0");
  const close = () => {
    setAction(undefined);
  };
  function start(): void {
    setStep(0);
    setState("starting");
  }
  function advanceStartup(): void {
    if (step + 1 < startup.length) setStep(step + 1);
    else setState("running");
  }
  function notice(): void {
    setState(hideNotice ? "running" : "background");
  }
  function confirm(): void {
    if (action === "update") {
      setVersion("0.1.1");
      start();
    } else {
      setState("stopped");
    }
    close();
  }

  return (
    <div className="dw-review-section dw-system-status-preview">
      {state === "starting" && <StartupProgress step={step} onContinue={advanceStartup} />}
      {(state === "stopped" || state === "unreachable") && (
        <ServiceUnavailable state={state} onStart={start} />
      )}
      {(state === "running" || state === "background") && (
        <SystemControlsPreview
          statusBackdrop
          onStop={() => {
            setAction("stop");
          }}
        />
      )}
      {state === "background" && (
        <Dialog
          open
          title={t("systemPreview.backgroundTitle")}
          body={t("systemFrames.backgroundLead")}
          onOpenChange={(open) => {
            if (!open) setState("running");
          }}
          actions={
            <CapsuleButton
              variant="Prominent"
              icon="Check"
              onClick={() => {
                setState("running");
              }}
            >
              {t("systemFrames.gotIt")}
            </CapsuleButton>
          }
        >
          <Checkbox
            checked={hideNotice}
            label={t("systemPreview.hideNotice")}
            onChange={setHideNotice}
          />
        </Dialog>
      )}
      {state === "tray" && (
        <TrayExample
          onStart={start}
          onStop={() => {
            setAction("stop");
          }}
          onNotice={notice}
        />
      )}
      {state === "settings" && (
        <SystemSettingsExample
          onAction={setAction}
          onProcesses={() => {
            openExample("system-controls");
          }}
          version={version}
        />
      )}
      {action === "stop" && (
        <Dialog
          open
          icon="Stop"
          title={t("systemFrames.stopTitle")}
          body={t("systemFrames.stopLead")}
          onOpenChange={(open) => {
            if (!open) close();
          }}
          actions={
            <>
              <CapsuleButton variant="Plain" onClick={close}>
                {t("common.cancel")}
              </CapsuleButton>
              <CapsuleButton variant="Prominent" onClick={confirm}>
                {t("systemPreview.stop")}
              </CapsuleButton>
            </>
          }
        />
      )}
      {(action === "remove" || action === "update") && (
        <ModalShell
          open
          size="568"
          title={
            action === "update"
              ? t("systemFrames.updateTitle", { version: "\u20660.1.1\u2069" })
              : t("systemFrames.removeTitle")
          }
          subtitle={t(
            action === "update" ? "systemFrames.updateDuration" : "systemFrames.removeLead",
          )}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) close();
          }}
          primaryAction={{
            label: t(action === "update" ? "systemFrames.installRestart" : "systemPreview.remove"),
            onClick: confirm,
          }}
          secondaryAction={{
            label: t(action === "update" ? "systemFrames.later" : "common.cancel"),
            onClick: close,
          }}
        >
          <div className="dw-review-fields">
            {action === "remove" ? (
              <>
                <p>{t("systemFrames.repositoriesStay")}</p>
                <Checkbox
                  checked={keepData}
                  onChange={(checked) => {
                    setKeepData(checked);
                  }}
                  label={t("systemFrames.keepData")}
                />
                <Checkbox
                  checked={!keepData}
                  onChange={(checked) => {
                    setKeepData(!checked);
                  }}
                  label={t("systemFrames.deleteData")}
                />
                <p className="dw-type-caption dw-form-error">{t("systemFrames.deleteWarning")}</p>
              </>
            ) : (
              <>
                <p>{t("systemFrames.updatePause")}</p>
                <p>{t("systemFrames.updateTerminals")}</p>
                <p className="dw-text-secondary">{t("systemFrames.updateNotch")}</p>
              </>
            )}
          </div>
        </ModalShell>
      )}
      <label className="dw-select-field dw-review-scenario">
        {t("languagesPreview.scenario")}
        <select
          value={state}
          onChange={(event) => {
            const next = event.currentTarget.value as SystemState;
            if (next === "starting") setStep(2);
            if (next === "background") notice();
            else setState(next);
            close();
          }}
        >
          {systemStates.map((id) => (
            <option key={id} value={id}>
              {t(`systemPreview.${id}`)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
