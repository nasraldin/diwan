import {
  CapsuleButton,
  EmptyState,
  SettingsGroup,
  SettingsRow,
  type SettingsSectionItem,
} from "@diwan/ui";

import { useT } from "../i18n.js";
import type { SettingsSectionId } from "../ui-prefs.js";

const fields: Partial<Record<SettingsSectionId, readonly (readonly [string, string?])[]>> = {
  appearance: [
    ["appearance.theme.label"],
    ["appearance.accent.label"],
    ["appearance.backdrop.label"],
    ["appearance.character.label", "appearance.character.desc"],
    ["appearance.toolbarLabels.label", "appearance.toolbarLabels.desc"],
    ["appearance.colorVision.label", "appearance.colorVision.desc"],
    ["appearance.highContrast.label", "appearance.highContrast.desc"],
  ],
  language: [
    ["shell.language", "prefs.language.deviceDesc"],
    ["prefs.language.fontUiEn", "prefs.language.fontSansDesc"],
    ["prefs.language.fontUiAr", "prefs.language.fontSansDesc"],
    ["prefs.language.fontMono", "prefs.language.fontMonoDesc"],
  ],
  notch: [["settingsDialog.notchTheme", "extraSettings.toggle.followAccent"]],
  security: [
    ["prefs.security.passkeys"],
    ["prefs.security.twoStep", "prefs.security.twoStepDesc"],
    ["prefs.security.recoveryCodes", "prefs.security.recoveryCodesDesc"],
  ],
  terminal: [
    ["prefs.terminal.fontFamily", "prefs.terminal.fontFamilyDesc"],
    ["prefs.terminal.fontSize", "prefs.terminal.fontSizeDesc"],
  ],
  shortcuts: [
    ["shortcuts.commandPalette"],
    ["shortcuts.askAssistant"],
    ["shortcuts.newProject"],
    ["shortcuts.pauseAll"],
  ],
  machines: [["machines.addMachine", "prefs.machines.subtitle"]],
  approvals: [
    ["settingsPreview.field.wait", "settingsPreview.help.wait"],
    ["settingsPreview.field.timeout", "settingsPreview.help.timeout"],
    ["settingsPreview.field.externalRisk", "settingsPreview.help.externalRisk"],
    ["settingsPreview.field.touch", "settingsPreview.help.touch"],
  ],
  notifications: [
    ["settingsPreview.field.quiet", "settingsPreview.help.quiet"],
    ["settingsPreview.field.away", "settingsPreview.help.away"],
    ["settingsPreview.field.summary"],
  ],
  channels: [
    ["settingsPreview.channel.telegram"],
    ["settingsPreview.channel.whatsapp"],
    ["settingsPreview.channel.email"],
    ["settingsPreview.channel.webhook"],
  ],
  agents: [
    ["settingsPreview.field.stall", "settingsPreview.help.stall"],
    ["settingsPreview.field.builder", "settingsPreview.help.builder"],
    ["settingsPreview.field.reviewer", "settingsPreview.help.reviewer"],
  ],
  privacy: [
    ["settingsPreview.field.telemetry", "settingsPreview.help.telemetry"],
    ["settingsPreview.field.redact", "settingsPreview.help.redact"],
    ["settingsPreview.lockdown", "settingsPreview.lockdownHelp"],
  ],
  autonomy: [
    ["prefs.autonomy.supervised", "prefs.autonomy.supervisedDesc"],
    ["prefs.autonomy.balanced", "prefs.autonomy.balancedDesc"],
    ["prefs.autonomy.autopilot", "prefs.autonomy.autopilotDesc"],
  ],
};

interface SettingsSearchProps {
  sections: readonly SettingsSectionItem[];
  query: string;
  onSelect: (section: string, field?: string) => void;
  onClear: () => void;
  preview?: boolean;
}

export function SettingsSearch({
  sections,
  query,
  onSelect,
  onClear,
  preview = false,
}: Readonly<SettingsSearchProps>): React.JSX.Element {
  const { t, locale } = useT();
  const normalize = (value: string) => {
    const text = value.normalize("NFKC").toLowerCase();
    return locale === "ar"
      ? text.replace(/[\u064B-\u065F\u0670]/gu, "").replace(/(^|\s)ال(?=\p{Script=Arabic})/gu, "$1")
      : text;
  };
  const normalized = normalize(query.trim());
  const includes = (text: string) => normalize(text).includes(normalized);
  const matches = sections.flatMap<
    SettingsSectionItem & { key?: string | undefined; description: string }
  >((section) => {
    const rows = (fields[section.id as SettingsSectionId] ?? [])
      .map(([key, description]) => ({
        ...section,
        label: t(key),
        key: key,
        description:
          description === undefined ? section.label : `${section.label} · ${t(description)}`,
      }))
      .filter(
        ({ label, description, key }) =>
          includes(label) ||
          includes(description) ||
          (preview && key === "appearance.accent.label" && includes(t("appearance.theme.label"))),
      );
    if (rows.length > 0) return rows;
    return includes(section.label)
      ? [{ ...section, key: undefined, description: section.label }]
      : [];
  });

  return (
    <div className="dw-settings-pane">
      {(!preview || matches.length > 0) && (
        <div className="dw-settings-pane__head">
          <h3 className="dw-type-title-l">
            {preview
              ? t("settingsDialog.searchCount", { count: matches.length })
              : t("prefs.search.results")}
          </h3>
          <p className="dw-type-body-m dw-text-secondary">
            <output>
              {preview
                ? t("settingsDialog.searchQuery", { query: query.trim() })
                : t("prefs.search.count", { count: matches.length, query: query.trim() })}
            </output>
          </p>
        </div>
      )}
      {matches.length === 0 ? (
        <EmptyState
          icon="Search"
          title={
            preview
              ? t("settingsDialog.searchEmpty", { query: query.trim() })
              : t("prefs.search.empty")
          }
          body={t("prefs.search.hint")}
          action={<CapsuleButton onClick={onClear}>{t("prefs.search.clear")}</CapsuleButton>}
        />
      ) : (
        <SettingsGroup>
          {matches.map(({ id, key, label, description, icon }) => (
            <SettingsRow
              key={key ?? id}
              icon={icon}
              label={label}
              description={description}
              control={
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    onSelect(id, key);
                  }}
                >
                  {t("common.open")}
                </CapsuleButton>
              }
            />
          ))}
        </SettingsGroup>
      )}
    </div>
  );
}
