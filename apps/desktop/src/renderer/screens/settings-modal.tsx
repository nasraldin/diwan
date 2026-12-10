import type { Device, RunnerEnrollment } from "@diwan/contracts";
import { CODE_FONTS, fontOptions, TERMINAL_FONTS, UI_AR_FONTS, UI_EN_FONTS } from "@diwan/tokens";
import {
  AccentSwatch,
  BackdropCard,
  CapsuleButton,
  DeviceSessionRow,
  InlineAlert,
  Kbd,
  KeyValueRow,
  LanguageSwitch,
  ModalShell,
  PresetTile,
  RecoveryCodes,
  SectionHeader,
  SegmentedControl,
  SettingsGroup,
  SettingsModal as UiSettingsModal,
  SettingsRow,
  type SettingsSectionItem,
  StatusBadge,
  TextField,
  ThemeCard,
  Toggle,
} from "@diwan/ui";
import { type SyntheticEvent, useCallback, useEffect, useState } from "react";

import type {
  AccentPreference,
  BackdropPreference,
  CodeFontPreference,
  TerminalFontPreference,
  ThemePreference,
  UiArFontPreference,
  UiEnFontPreference,
} from "../../main/preferences-schema.js";
import { CharacterPicker } from "../character-picker.js";
import { api, problemKey } from "../api.js";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { agentOfProvider } from "../present.js";
import { navigate } from "../route.js";
import { useShell } from "../shell/shell-context.js";
import { type SettingsSectionId, useUiPrefs } from "../ui-prefs.js";
import { MoreSettingsExamples } from "./design-preview/settings-extras.js";
import { PolicyRulesExamples } from "./design-preview/settings-policy.js";
import { SettingsPreviewPanel } from "./design-preview/settings.js";
import { WorkspaceSettingsExamples } from "./design-preview/settings-workspace.js";
import { SettingsSearch } from "./settings-search.js";

const ACCENTS: readonly { id: AccentPreference; labelKey: string }[] = [
  { id: "iris", labelKey: "appearance.accent.iris" },
  { id: "teal", labelKey: "appearance.accent.teal" },
  { id: "leaf", labelKey: "appearance.accent.leaf" },
  { id: "sunflower", labelKey: "appearance.accent.sunflower" },
  { id: "rose", labelKey: "appearance.accent.rose" },
  { id: "plum", labelKey: "appearance.accent.plum" },
];

export function SettingsModalContainer(): React.JSX.Element {
  const { t, locale, setLocale, intl } = useT();
  const {
    prefs,
    setUiPrefs,
    settingsOpen,
    setSettingsOpen,
    settingsSection,
    openSettings,
    setSettingsAvailable,
  } = useUiPrefs();
  const { activeWorkspace, owner, accounts, runners, workspaces, refresh, showToast } = useShell();

  useEffect(() => {
    setSettingsAvailable(true);
    return () => {
      setSettingsAvailable(false);
    };
  }, [setSettingsAvailable]);

  const [searchQuery, setSearchQuery] = useState("");
  const [focusField, setFocusField] = useState<string | null>(null);

  useEffect(() => {
    if (!settingsOpen || focusField === null || searchQuery !== "") return;
    const pane = document.querySelector(".dw-settings-modal[open] .dw-settings-pane");
    const target =
      [
        ...(pane?.querySelectorAll<HTMLElement>(
          ".dw-settings-row__label, .dw-section-header__label, h3",
        ) ?? []),
      ].find((node) => node.textContent.trim() === focusField) ?? pane?.querySelector("h3");
    if (target instanceof HTMLElement) {
      target.tabIndex = -1;
      target.focus();
    }
  }, [focusField, searchQuery, settingsOpen, settingsSection]);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<RunnerEnrollment | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityMessage, setSecurityMessage] = useState<string | null>(null);

  // Account edit fields
  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [email, setEmail] = useState("");
  const [timezone, setTimezone] = useState("");
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  useEffect(() => {
    if (!owner) return;
    setFullName(owner.fullName);
    setPreferredName(owner.preferredName);
    setEmail(owner.email);
    setTimezone(owner.timezone);
  }, [owner]);

  const loadDevices = useCallback(() => {
    setDevicesError(null);
    void api.listDevices().then(
      (list) => {
        setDevices(list);
      },
      (err: unknown) => {
        setDevicesError(problemKey(err));
      },
    );
  }, []);

  useEffect(() => {
    if (settingsOpen && settingsSection === "devices") {
      loadDevices();
    }
  }, [settingsOpen, settingsSection, loadDevices]);

  const sections: SettingsSectionItem[] = [
    { id: "appearance", group: "you", icon: "Eye", label: t("prefs.nav.appearance") },
    { id: "language", group: "you", icon: "Globe", label: t("prefs.nav.language") },
    { id: "account", group: "you", icon: "User", label: t("prefs.nav.account") },
    { id: "security", group: "you", icon: "Shield", label: t("prefs.nav.security") },
    { id: "devices", group: "you", icon: "Laptop", label: t("prefs.nav.devices") },
    { id: "shortcuts", group: "you", icon: "Terminal", label: t("prefs.nav.shortcuts") },
    { id: "terminal", group: "you", icon: "Terminal", label: t("prefs.nav.terminal") },
    { id: "assistant", group: "you", icon: "Sparkle", label: t("extraSettings.assistant") },
    { id: "notch", group: "you", icon: "Activity", label: t("extraSettings.notch") },
    { id: "preview", group: "you", icon: "Eye", label: t("extraSettings.preview") },
    { id: "autonomy", group: "workspace", icon: "Sliders", label: t("prefs.nav.autonomy") },
    { id: "rules", group: "workspace", icon: "List", label: t("desktopPolicy.rules") },
    { id: "approvals", group: "workspace", icon: "Hand", label: t("prefs.nav.approvals") },
    { id: "notifications", group: "workspace", icon: "Bell", label: t("prefs.nav.notifications") },
    { id: "channels", group: "workspace", icon: "Message", label: t("prefs.nav.channels") },
    { id: "agents", group: "workspace", icon: "Agent", label: t("prefs.nav.agents") },
    {
      id: "provider-accounts",
      group: "workspace",
      icon: "Coins",
      label: t("prefs.nav.providerAccounts"),
    },
    { id: "machines", group: "workspace", icon: "Server", label: t("prefs.nav.machines") },
    { id: "extensions", group: "workspace", icon: "Package", label: t("prefs.nav.extensions") },
    { id: "projects", group: "workspace", icon: "Folder", label: t("prefs.nav.projects") },
    { id: "privacy", group: "workspace", icon: "Lock", label: t("prefs.nav.privacy") },
    { id: "activity", group: "workspace", icon: "List", label: t("extraSettings.activity") },
  ];

  const handleChooseBackdropImage = async () => {
    const fileUrl = await desktop.dialog.chooseImage();
    if (fileUrl !== null) {
      await setUiPrefs({ backdrop: "image", backdropImage: fileUrl });
    }
  };

  const handleSaveOwner = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (accountSaving) return;
    setAccountSaving(true);
    setAccountError(null);
    try {
      await api.updateOwner({
        timezone: timezone.trim(),
      });
      refresh();
      showToast(t("prefs.account.saved"));
    } catch (err) {
      setAccountError(problemKey(err));
    } finally {
      setAccountSaving(false);
    }
  };

  const handleGenerateRecoveryCodes = async () => {
    if (securityBusy) return;
    setSecurityBusy(true);
    setSecurityMessage(null);
    try {
      const outcome = await desktop.session.regenerateRecoveryCodes();
      if (outcome.ok) {
        setNewCodes(outcome.codes);
      } else {
        setSecurityMessage(t(`error.${outcome.code}`));
      }
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleCreateEnrollment = async () => {
    try {
      const created = await api.createRunnerEnrollment();
      setEnrollment(created);
    } catch (err) {
      showToast(t(problemKey(err)));
    }
  };

  return (
    <>
      <UiSettingsModal
        open={settingsOpen}
        onOpenChange={(open) => {
          setSettingsOpen(open);
          if (!open) setSearchQuery("");
        }}
        title={t("nav.settings")}
        youGroupLabel={t("prefs.group.you")}
        workspaceGroupLabel={t("prefs.group.workspace")}
        searchPlaceholder={t("prefs.searchPlaceholder")}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchResults={
          <SettingsSearch
            sections={sections}
            query={searchQuery}
            onClear={() => {
              setSearchQuery("");
              document.querySelector<HTMLInputElement>(".dw-settings-modal__search input")?.focus();
            }}
            onSelect={(id, field) => {
              setFocusField(
                field === undefined
                  ? (sections.find((part) => part.id === id)?.label ?? null)
                  : t(field),
              );
              setSearchQuery("");
              openSettings(id as SettingsSectionId);
            }}
          />
        }
        sections={sections}
        activeSectionId={settingsSection}
        onSelectSection={(id) => {
          setFocusField(null);
          setSearchQuery("");
          openSettings(id as SettingsSectionId);
        }}
        closeLabel={t("common.close")}
      >
        <div className="dw-settings-workflow-actions">
          <CapsuleButton
            variant="Plain"
            icon="Eye"
            onClick={() => {
              setSettingsOpen(false);
              const section =
                settingsSection === "provider-accounts" ? "accounts" : settingsSection;
              navigate({ page: "workflow", screen: "settings", section });
            }}
          >
            {t("desktopWorkflow.settingsExamples")}
          </CapsuleButton>
          <CapsuleButton
            variant="Plain"
            icon="Sliders"
            onClick={() => {
              setSettingsOpen(false);
              navigate({ page: "workflow", screen: "settings-page" });
            }}
          >
            {t("settingsScenes.page")}
          </CapsuleButton>
        </div>
        {settingsSection === "appearance" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.appearance")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("appearance.subtitle")}</p>
            </header>

            <section className="dw-settings-pane__block">
              <SectionHeader label={t("appearance.theme.label")} />
              <div className="dw-appearance-cards">
                {(["system", "light", "dark"] as ThemePreference[]).map((mode) => (
                  <ThemeCard
                    key={mode}
                    theme={mode === "dark" ? "dark" : "light"}
                    sampleText={t("appearance.theme.sample")}
                    label={t(`appearance.theme.${mode}`)}
                    selected={prefs.theme === mode}
                    onSelect={() => void setUiPrefs({ theme: mode })}
                  />
                ))}
              </div>
            </section>

            <section className="dw-settings-pane__block">
              <SectionHeader label={t("appearance.accent.label")} />
              <div className="dw-accent-swatches">
                {ACCENTS.map((item) => (
                  <AccentSwatch
                    key={item.id}
                    accent={item.id}
                    label={t(item.labelKey)}
                    selected={prefs.accent === item.id}
                    onSelect={() => void setUiPrefs({ accent: item.id })}
                  />
                ))}
              </div>
            </section>

            <section className="dw-settings-pane__block">
              <SectionHeader label={t("appearance.backdrop.label")} />
              <div className="dw-backdrop-cards">
                {(["motion", "glow", "wallpaper", "image", "plain"] as BackdropPreference[]).map(
                  (kind) => (
                    <BackdropCard
                      key={kind}
                      kind={kind}
                      label={t(`appearance.backdrop.${kind}`)}
                      {...(kind === "image" && prefs.backdropImage !== null
                        ? { imageUrl: prefs.backdropImage }
                        : {})}
                      selected={prefs.backdrop === kind}
                      onSelect={() => {
                        if (kind === "image" && prefs.backdropImage === null) {
                          void handleChooseBackdropImage();
                        } else {
                          void setUiPrefs({ backdrop: kind });
                        }
                      }}
                    />
                  ),
                )}
              </div>
              {prefs.backdrop === "image" && (
                <div className="dw-row-gap-8">
                  <CapsuleButton
                    variant="Glass"
                    size="MD"
                    onClick={() => void handleChooseBackdropImage()}
                  >
                    {t("appearance.backdrop.chooseImage")}
                  </CapsuleButton>
                  {prefs.backdropImage !== null && (
                    <CapsuleButton
                      variant="Plain"
                      size="MD"
                      onClick={() => void setUiPrefs({ backdrop: "glow", backdropImage: null })}
                    >
                      {t("appearance.backdrop.clearImage")}
                    </CapsuleButton>
                  )}
                </div>
              )}
            </section>

            <section className="dw-settings-pane__block">
              <SectionHeader label={t("appearance.controls.label")} />
              <SettingsGroup>
                <SettingsRow
                  icon="Agent"
                  tile="indigo"
                  label={t("appearance.character.label")}
                  description={t("appearance.character.desc")}
                  control={
                    <CharacterPicker
                      value={prefs.character}
                      onChange={(character) => {
                        void setUiPrefs({ character });
                      }}
                    />
                  }
                />
                <SettingsRow
                  icon="Eye"
                  tile="indigo"
                  label={t("appearance.toolbarLabels.label")}
                  description={t("appearance.toolbarLabels.desc")}
                  control={
                    <SegmentedControl
                      name="toolbar-labels"
                      value={prefs.toolbarLabels}
                      onChange={(val) => void setUiPrefs({ toolbarLabels: val })}
                      options={[
                        {
                          value: "icon-and-text",
                          label: t("appearance.toolbarLabels.iconAndText"),
                        },
                        { value: "icon-only", label: t("appearance.toolbarLabels.iconOnly") },
                      ]}
                    />
                  }
                />
                <SettingsRow
                  icon="Sliders"
                  tile="teal"
                  label={t("appearance.colorVision.label")}
                  description={t("appearance.colorVision.desc")}
                  control={
                    <SegmentedControl
                      name="color-vision"
                      value={prefs.colorVision}
                      onChange={(val) => void setUiPrefs({ colorVision: val })}
                      options={[
                        { value: "none", label: t("appearance.colorVision.none") },
                        { value: "red-green", label: t("appearance.colorVision.redGreen") },
                        { value: "blue-yellow", label: t("appearance.colorVision.blueYellow") },
                      ]}
                    />
                  }
                />
                <SettingsRow
                  icon="Eye"
                  tile="gray"
                  label={t("appearance.highContrast.label")}
                  description={t("appearance.highContrast.desc")}
                  separator={false}
                  control={
                    <Toggle
                      checked={prefs.highContrast}
                      onChange={(checked) => void setUiPrefs({ highContrast: checked })}
                      label={t("appearance.highContrast.label")}
                    />
                  }
                />
              </SettingsGroup>
            </section>
          </div>
        )}

        {settingsSection === "language" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.language")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.language.subtitle")}</p>
            </header>
            <CapsuleButton
              variant="Glass"
              icon="Globe"
              onClick={() => {
                setSettingsOpen(false);
                navigate({ page: "workflow", screen: "languages" });
              }}
            >
              {t("languagesPreview.page.home")}
            </CapsuleButton>
            <SettingsGroup>
              <SettingsRow
                icon="Globe"
                tile="indigo"
                label={t("shell.language")}
                description={t("prefs.language.deviceDesc")}
                separator={false}
                control={
                  <LanguageSwitch
                    value={locale}
                    label={t("shell.language")}
                    onChange={(next) => void setLocale(next)}
                  />
                }
              />
            </SettingsGroup>
            <SettingsGroup>
              <SettingsRow
                icon="File Code"
                tile="teal"
                label={t("prefs.language.fontUiEn")}
                description={t("prefs.language.fontSansDesc")}
                control={
                  <select
                    className="dw-select"
                    aria-label={t("prefs.language.fontUiEn")}
                    value={prefs.fontUiEn}
                    onChange={(e) => {
                      void setUiPrefs({ fontUiEn: e.target.value as UiEnFontPreference });
                    }}
                  >
                    {UI_EN_FONTS.map((slug) => (
                      <option key={slug} value={slug}>
                        {fontOptions[`ui-en/${slug}`].value}
                      </option>
                    ))}
                  </select>
                }
              />
              <SettingsRow
                icon="File Code"
                tile="indigo"
                label={t("prefs.language.fontUiAr")}
                description={t("prefs.language.fontSansDesc")}
                control={
                  <select
                    className="dw-select"
                    aria-label={t("prefs.language.fontUiAr")}
                    value={prefs.fontUiAr}
                    onChange={(e) => {
                      void setUiPrefs({ fontUiAr: e.target.value as UiArFontPreference });
                    }}
                  >
                    {UI_AR_FONTS.map((slug) => (
                      <option key={slug} value={slug}>
                        {fontOptions[`ui-ar/${slug}`].value}
                      </option>
                    ))}
                  </select>
                }
              />
              <SettingsRow
                icon="Terminal"
                tile="gray"
                label={t("prefs.language.fontMono")}
                description={t("prefs.language.fontMonoDesc")}
                separator={false}
                control={
                  <select
                    className="dw-select"
                    aria-label={t("prefs.language.fontMono")}
                    value={prefs.fontCode}
                    onChange={(e) => {
                      void setUiPrefs({ fontCode: e.target.value as CodeFontPreference });
                    }}
                  >
                    {CODE_FONTS.map((slug) => (
                      <option key={slug} value={slug}>
                        {fontOptions[`code/${slug}`].value}
                      </option>
                    ))}
                  </select>
                }
              />
            </SettingsGroup>
          </div>
        )}

        {settingsSection === "account" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.account")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.account.subtitle")}</p>
            </header>
            {owner === null ? (
              <InlineAlert
                tone="Info"
                title={t("prefs.account.loadingTitle")}
                body={t("prefs.account.loadingBody")}
              />
            ) : (
              <form className="dw-form-stack" onSubmit={(e) => void handleSaveOwner(e)}>
                {accountError !== null && (
                  <InlineAlert tone="Error" title={t("common.error")} body={t(accountError)} />
                )}
                <div className="dw-form-grid-2">
                  <TextField
                    label={t("prefs.account.fullName")}
                    value={fullName}
                    disabled
                    readOnly
                  />
                  <TextField
                    label={t("prefs.account.preferredName")}
                    value={preferredName}
                    disabled
                    readOnly
                  />
                </div>
                <div className="dw-form-grid-2">
                  <TextField
                    label={t("prefs.account.email")}
                    type="email"
                    value={email}
                    disabled
                    readOnly
                  />
                  <TextField
                    label={t("prefs.account.timezone")}
                    value={timezone}
                    onChange={(e) => {
                      setTimezone(e.currentTarget.value);
                    }}
                    required
                  />
                </div>
                <div className="dw-form-actions">
                  <CapsuleButton
                    type="submit"
                    variant="Prominent"
                    size="MD"
                    disabled={accountSaving}
                  >
                    {accountSaving ? t("common.saving") : t("common.save")}
                  </CapsuleButton>
                </div>
              </form>
            )}
          </div>
        )}

        {settingsSection === "security" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.security")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.security.subtitle")}</p>
            </header>
            {securityMessage && (
              <InlineAlert tone="Warning" title={t("common.notice")} body={securityMessage} />
            )}
            <SettingsGroup>
              <SettingsRow
                icon="Face ID"
                tile="indigo"
                label={t("prefs.security.passkeys")}
                description={t("prefs.security.passkeysCount", {
                  count: owner?.passkeys.length ?? 0,
                })}
                control={
                  <StatusBadge
                    status={(owner?.passkeys.length ?? 0) > 0 ? "Done" : "Queued"}
                    label={
                      (owner?.passkeys.length ?? 0) > 0
                        ? t("prefs.security.enabled")
                        : t("prefs.security.none")
                    }
                  />
                }
              />
              <SettingsRow
                icon="Shield"
                tile="green"
                label={t("prefs.security.twoStep")}
                description={t("prefs.security.twoStepDesc")}
                control={
                  <StatusBadge
                    status={owner?.twoStepEnabled ? "Done" : "Queued"}
                    label={
                      owner?.twoStepEnabled ? t("prefs.security.enabled") : t("prefs.security.off")
                    }
                  />
                }
              />
              <SettingsRow
                icon="Key"
                tile="orange"
                label={t("prefs.security.recoveryCodes")}
                description={t("prefs.security.recoveryCodesDesc")}
                separator={false}
                control={
                  <CapsuleButton
                    variant="Glass"
                    size="MD"
                    disabled={securityBusy}
                    onClick={() => void handleGenerateRecoveryCodes()}
                  >
                    {t("prefs.security.regenerate")}
                  </CapsuleButton>
                }
              />
            </SettingsGroup>
            {owner && owner.passkeys.length > 0 && (
              <SettingsGroup>
                {owner.passkeys.map((pk) => (
                  <KeyValueRow
                    key={pk.id}
                    label={pk.name}
                    value={`${pk.deviceType} · ${new Intl.DateTimeFormat(intl).format(new Date(pk.createdAt))}`}
                  />
                ))}
              </SettingsGroup>
            )}
          </div>
        )}

        {settingsSection === "devices" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.devices")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.devices.subtitle")}</p>
            </header>
            {devicesError !== null && (
              <InlineAlert
                tone="Error"
                title={t("common.error")}
                body={t(devicesError)}
                primary={{ label: t("controlPlane.action.retry"), onClick: loadDevices }}
              />
            )}
            <div className="dw-stack-10">
              {(devices ?? []).map((device) => {
                const seen = new Intl.DateTimeFormat(intl, {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(device.lastSeenAt));
                const statusLabel =
                  device.revokedAt !== null
                    ? t("prefs.devices.revoked")
                    : device.confirmedAt !== null
                      ? t("prefs.devices.confirmed")
                      : t("prefs.devices.pending");
                const kind =
                  device.platform === "ios"
                    ? "mobile"
                    : device.platform === "web"
                      ? "web"
                      : "desktop";
                return (
                  <DeviceSessionRow
                    key={device.id}
                    name={device.name}
                    kind={kind}
                    detail={`${statusLabel} · ${seen}`}
                    current={device.confirmedAt !== null && device.revokedAt === null}
                    currentLabel={statusLabel}
                    {...(device.revokedAt === null
                      ? {
                          actionLabel:
                            device.confirmedAt === null
                              ? t("prefs.devices.confirmAction")
                              : t("prefs.devices.revokeAction"),
                          onAction: () => {
                            if (device.confirmedAt === null) {
                              void api.confirmDevice(device.id).then(loadDevices);
                            } else {
                              void api.revokeDevice(device.id).then(loadDevices);
                            }
                          },
                        }
                      : {})}
                  />
                );
              })}
            </div>
          </div>
        )}

        {settingsSection === "shortcuts" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.shortcuts")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.shortcuts.subtitle")}</p>
            </header>
            <SettingsGroup>
              {[
                { key: "⌘ K", label: t("shortcuts.commandPalette") },
                { key: "⌘ J", label: t("shortcuts.askAssistant") },
                { key: "⌘ \\", label: t("shortcuts.toggleSidebar") },
                { key: "⌘ ⇧ P", label: t("shortcuts.pauseAll") },
                { key: "⌘ N", label: t("shortcuts.newProject") },
                { key: "⌘ ,", label: t("shortcuts.openSettings") },
              ].map((row, idx, arr) => (
                <SettingsRow
                  key={row.key}
                  icon="Terminal"
                  tile="indigo"
                  label={row.label}
                  separator={idx < arr.length - 1}
                  control={<Kbd>{row.key}</Kbd>}
                />
              ))}
            </SettingsGroup>
          </div>
        )}

        {settingsSection === "terminal" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.terminal")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.terminal.subtitle")}</p>
            </header>
            <SettingsGroup>
              <SettingsRow
                icon="Terminal"
                tile="teal"
                label={t("prefs.terminal.fontFamily")}
                description={t("prefs.terminal.fontFamilyDesc")}
                control={
                  <select
                    className="dw-select"
                    aria-label={t("prefs.terminal.fontFamily")}
                    value={prefs.fontTerminal}
                    onChange={(e) => {
                      void setUiPrefs({ fontTerminal: e.target.value as TerminalFontPreference });
                    }}
                  >
                    {TERMINAL_FONTS.map((slug) => (
                      <option key={slug} value={slug}>
                        {fontOptions[`terminal/${slug}`].value}
                      </option>
                    ))}
                  </select>
                }
              />
              <SettingsRow
                icon="Terminal"
                tile="indigo"
                label={t("prefs.terminal.fontSize")}
                description={t("prefs.terminal.fontSizeDesc")}
                separator={false}
                control={
                  <div className="dw-row-gap-8">
                    <CapsuleButton
                      variant="Glass"
                      size="MD"
                      onClick={() =>
                        void setUiPrefs({
                          terminalFontSize: Math.max(10, prefs.terminalFontSize - 1),
                        })
                      }
                    >
                      −
                    </CapsuleButton>
                    <span className="dw-type-mono-m dw-ltr">{prefs.terminalFontSize} px</span>
                    <CapsuleButton
                      variant="Glass"
                      size="MD"
                      onClick={() =>
                        void setUiPrefs({
                          terminalFontSize: Math.min(24, prefs.terminalFontSize + 1),
                        })
                      }
                    >
                      +
                    </CapsuleButton>
                  </div>
                }
              />
            </SettingsGroup>
          </div>
        )}

        {settingsSection === "machines" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.machines")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.machines.subtitle")}</p>
            </header>
            <div className="dw-row-gap-8">
              <CapsuleButton
                variant="Prominent"
                size="MD"
                icon="Plus"
                onClick={() => void handleCreateEnrollment()}
              >
                {t("machines.addMachine")}
              </CapsuleButton>
            </div>
            {enrollment !== null && (
              <InlineAlert
                tone="Info"
                title={t("machines.enrollmentCreated")}
                body={enrollment.token}
              />
            )}
            <SettingsGroup>
              {runners.map((runner, idx) => (
                <SettingsRow
                  key={runner.id}
                  icon={runner.os === "macos" ? "Laptop" : "Server"}
                  tile={runner.state === "online" ? "teal" : "gray"}
                  label={runner.name}
                  description={`${runner.os} · ${runner.state}`}
                  separator={idx < runners.length - 1}
                  control={
                    <CapsuleButton
                      variant="Glass"
                      size="MD"
                      onClick={() => void api.revokeRunner(runner.id).then(refresh)}
                    >
                      {t("prefs.devices.revokeAction")}
                    </CapsuleButton>
                  }
                />
              ))}
            </SettingsGroup>
          </div>
        )}

        {settingsSection === "provider-accounts" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.providerAccounts")}</h3>
              <p className="dw-type-body-m dw-text-secondary">
                {t("prefs.providerAccounts.subtitle")}
              </p>
            </header>
            <SettingsGroup>
              {accounts.map((acc, idx) => {
                const agent = agentOfProvider(acc.provider);
                return (
                  <SettingsRow
                    key={acc.id}
                    icon="Coins"
                    tile={acc.state === "active" ? "green" : "orange"}
                    label={`${agent.name} · ${acc.label}`}
                    description={`${acc.kind} · ${acc.state}`}
                    separator={idx < accounts.length - 1}
                    control={
                      <StatusBadge
                        status={
                          acc.state === "active"
                            ? "Active"
                            : acc.state === "cooling"
                              ? "Cooling"
                              : "Failed"
                        }
                        label={acc.state}
                      />
                    }
                  />
                );
              })}
            </SettingsGroup>
          </div>
        )}

        {settingsSection === "projects" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.projects")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.projects.subtitle")}</p>
            </header>
            <SettingsGroup>
              {workspaces.map((ws, idx) => (
                <SettingsRow
                  key={ws.id}
                  icon="Folder"
                  tile="indigo"
                  label={ws.name}
                  description={ws.defaultPresetId}
                  separator={idx < workspaces.length - 1}
                  control={
                    <CapsuleButton
                      variant="Glass"
                      size="MD"
                      onClick={() => {
                        setSettingsOpen(false);
                        navigate({ page: "workspaces" });
                      }}
                    >
                      {t("common.open")}
                    </CapsuleButton>
                  }
                />
              ))}
            </SettingsGroup>
          </div>
        )}

        {settingsSection === "autonomy" && (
          <div className="dw-settings-pane">
            <header className="dw-settings-pane__head">
              <h3 className="dw-type-title-l">{t("prefs.nav.autonomy")}</h3>
              <p className="dw-type-body-m dw-text-secondary">{t("prefs.autonomy.subtitle")}</p>
            </header>
            <InlineAlert tone="Info" title={t("prefs.policyReadonlyNotice")} />
            <div className="dw-preset-grid" role="radiogroup" aria-label={t("prefs.nav.autonomy")}>
              {(
                [
                  {
                    id: "supervised",
                    icon: "Eye" as const,
                    level: 1 as const,
                    shortcut: "1",
                    titleKey: "prefs.autonomy.supervised",
                    descKey: "prefs.autonomy.supervisedDesc",
                  },
                  {
                    id: "balanced",
                    icon: "Sliders" as const,
                    level: 2 as const,
                    shortcut: "2",
                    titleKey: "prefs.autonomy.balanced",
                    descKey: "prefs.autonomy.balancedDesc",
                  },
                  {
                    id: "autopilot",
                    icon: "Rocket" as const,
                    level: 3 as const,
                    shortcut: "3",
                    titleKey: "prefs.autonomy.autopilot",
                    descKey: "prefs.autonomy.autopilotDesc",
                  },
                ] as const
              ).map((preset) => (
                <PresetTile
                  key={preset.id}
                  name="autonomy-preset"
                  value={preset.id}
                  checked={(activeWorkspace?.defaultPresetId ?? "balanced") === preset.id}
                  disabled
                  onChange={() => undefined}
                  title={t(preset.titleKey)}
                  description={t(preset.descKey)}
                  level={preset.level}
                  icon={preset.icon}
                  shortcut={preset.shortcut}
                />
              ))}
            </div>
          </div>
        )}

        {(settingsSection === "assistant" ||
          settingsSection === "notch" ||
          settingsSection === "preview") && (
          <>
            <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
            <MoreSettingsExamples key={settingsSection} section={settingsSection} />
          </>
        )}
        {settingsSection === "rules" && (
          <>
            <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
            <PolicyRulesExamples />
          </>
        )}
        {settingsSection === "activity" && (
          <>
            <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
            <WorkspaceSettingsExamples
              section="activity"
              onBrowse={() => {
                openSettings("extensions");
              }}
            />
          </>
        )}

        {(settingsSection === "approvals" ||
          settingsSection === "notifications" ||
          settingsSection === "channels" ||
          settingsSection === "agents" ||
          settingsSection === "extensions" ||
          settingsSection === "privacy") && (
          <SettingsPreviewPanel
            section={settingsSection}
            onLeave={() => {
              setSettingsOpen(false);
            }}
          />
        )}
      </UiSettingsModal>

      <ModalShell
        open={newCodes !== null}
        onOpenChange={(open) => {
          if (!open) setNewCodes(null);
        }}
        size="568"
        title={t("prefs.security.newCodesTitle")}
        subtitle={t("prefs.security.newCodesSubtitle")}
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("common.done"),
          onClick: () => {
            setNewCodes(null);
          },
        }}
      >
        {newCodes !== null && (
          <RecoveryCodes
            codes={newCodes}
            label={t("prefs.security.recoveryCodes")}
            downloadLabel={t("firstRun.codes.download")}
            copyLabel={t("firstRun.codes.copy")}
            onCopy={() => {
              void desktop.dialog.copyText(newCodes.join("\n"));
              showToast(t("firstRun.codes.copied"));
            }}
            onDownload={() => {
              void desktop.dialog.saveText("diwan-recovery-codes.txt", newCodes.join("\n"));
            }}
          />
        )}
      </ModalShell>
    </>
  );
}
