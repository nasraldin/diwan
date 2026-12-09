import {
  Icon,
  ModalShell,
  ModeMenu,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Toggle,
  type ActionMode,
  type DialogProps,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";

// Settings already uses a native modal, so its confirmations also need the top layer.
export function SettingsConfirm({
  open,
  onOpenChange,
  icon,
  title,
  body,
  children,
  actions,
}: Readonly<DialogProps>): React.JSX.Element {
  const { t } = useT();
  return (
    <ModalShell
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      {...(body === undefined ? {} : { subtitle: body })}
      size="520"
      className="dw-settings-confirm"
      closeLabel={t("common.close")}
    >
      {icon !== undefined && (
        <span className="dw-dialog__tile" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
      )}
      {children}
      <div className="dw-dialog__actions">{actions}</div>
    </ModalShell>
  );
}

export function SettingsChoice({
  label,
  description,
  choices,
  defaultValue = choices[0]?.value,
}: Readonly<{
  label: string;
  description?: string;
  choices: readonly { value: string; label: string }[];
  defaultValue?: string;
}>): React.JSX.Element {
  return (
    <SettingsRow
      label={label}
      {...(description === undefined ? {} : { description })}
      control={
        <select aria-label={label} defaultValue={defaultValue}>
          {choices.map(({ value, label: option }) => (
            <option key={value} value={value}>
              {option}
            </option>
          ))}
        </select>
      }
    />
  );
}

export function SettingsExampleToggle({
  label,
  description,
  initial = false,
}: Readonly<{ label: string; description?: string; initial?: boolean }>): React.JSX.Element {
  const [checked, setChecked] = useState(initial);
  return (
    <SettingsRow
      label={label}
      {...(description === undefined ? {} : { description })}
      control={<Toggle label={label} checked={checked} onChange={setChecked} />}
    />
  );
}

export function DesktopNotificationExamples(): React.JSX.Element {
  const { t } = useT();
  const routing = ["desktopPhone", "desktop", "everyChannel"].map((value) => ({
    value,
    label: t(`settingsDialog.${value}`),
  }));
  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("prefs.nav.notifications")}</h3>
        <p className="dw-text-secondary">{t("settingsPreview.section.notifications")}</p>
      </header>
      <SectionHeader label={t("settingsDialog.when")} />
      <SettingsGroup>
        <SettingsExampleToggle
          label={t("settingsPreview.field.quiet")}
          description={t("settingsDialog.quietHelp")}
          initial
        />
        <SettingsExampleToggle
          label={t("settingsPreview.field.away")}
          description={t("settingsDialog.awayHelp")}
        />
      </SettingsGroup>
      <SectionHeader label={t("settingsScenes.delivery")} />
      <SettingsGroup>
        <SettingsChoice label={t("settingsPreview.severity.needs")} choices={routing} />
        <SettingsChoice
          label={t("settingsDialog.finished")}
          choices={routing}
          defaultValue="desktop"
        />
        <SettingsChoice
          label={t("settingsPreview.severity.critical")}
          choices={routing}
          defaultValue="everyChannel"
        />
      </SettingsGroup>
      <SectionHeader label={t("prefs.nav.channels")} />
      <SettingsGroup>
        <SettingsExampleToggle label={t("settingsDialog.desktop")} initial />
        <SettingsExampleToggle label="iPhone" initial />
      </SettingsGroup>
    </div>
  );
}

export function DesktopAgentExamples(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<ActionMode>("Auto");
  const choices = (prefix: string, values: readonly string[]) =>
    values.map((value) => ({
      value,
      label: t(`${prefix}.${value}`),
    }));
  const changeRequest = t("settingsDialog.openRequest");
  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("prefs.nav.agents")}</h3>
        <p className="dw-text-secondary">{t("settingsDialog.agentLead")}</p>
      </header>
      <SectionHeader label={t("palette.group.runs")} />
      <SettingsGroup>
        <SettingsChoice
          label={t("settingsPreview.field.stall")}
          description={t("settingsPreview.help.stall")}
          choices={choices("settingsPreview.option", ["minutes10", "minutes30", "minutes60"])}
        />
        <SettingsRow
          label={t("settingsDialog.branchPrefix")}
          control={
            <bdi className="dw-type-mono-s" dir="ltr">
              agent/
            </bdi>
          }
        />
        <SettingsChoice
          label={t("settingsDialog.timelineDetail")}
          choices={choices("settingsDialog", ["timelineNormal", "timelineFull"])}
        />
      </SettingsGroup>
      <SectionHeader label={t("desktopPolicy.action.request")} />
      <SettingsGroup>
        <SettingsRow
          label={changeRequest}
          control={
            <ModeMenu
              label={changeRequest}
              mode={mode}
              modeLabels={{
                Auto: t("mode.auto"),
                Ask: t("mode.ask"),
                Notify: t("mode.notify"),
                Off: t("mode.off"),
              }}
              onChange={setMode}
            />
          }
        />
        <SettingsExampleToggle label={t("settingsDialog.openDraft")} initial />
        <SettingsChoice
          label={t("settingsDialog.fixRounds")}
          description={t("settingsDialog.fixHelp")}
          choices={["1", "2", "3", "4"].map((value) => ({ value, label: value }))}
          defaultValue="3"
        />
      </SettingsGroup>
      <SectionHeader label={t("approvalPreview.review")} />
      <SettingsGroup>
        <SettingsExampleToggle label={t("settingsDialog.autoReview")} initial />
        <SettingsChoice
          label={t("settingsDialog.reviewWhen")}
          choices={choices("settingsDialog", ["requestOpened", "requestUpdated"])}
        />
        <SettingsExampleToggle
          label={t("extraSettings.toggle.thoroughReview")}
          description={t("settingsDialog.reviewHelp")}
        />
      </SettingsGroup>
    </div>
  );
}
