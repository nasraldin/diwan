import {
  CapsuleButton,
  InlineAlert,
  SettingsGroup,
  SettingsRow,
  SettingsModal,
  type SettingsSectionItem,
  TextField,
  Toggle,
  type IconName,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { SettingsSearch } from "../settings-search.js";
import { AppearanceExamples } from "./settings-appearance.js";
import { ExtensionExamples } from "./settings-extensions.js";
import {
  DataSettingsExamples,
  MoreSettingsExamples,
  SecuritySettingsExamples,
  ShortcutExamples,
} from "./settings-extras.js";
import { PolicyExamples, PolicyRulesExamples } from "./settings-policy.js";
import { TerminalSettingsExamples } from "./settings-terminal.js";

export const settingsPreviewSections = [
  "approvals",
  "notifications",
  "channels",
  "agents",
  "extensions",
  "privacy",
] as const;
type PreviewSection = (typeof settingsPreviewSections)[number];

type Field =
  | { kind: "choice"; id: string; options: readonly string[]; help?: true }
  | { kind: "toggle"; id: string; enabled: boolean; help?: true }
  | { kind: "time"; id: string; value: string; help?: true };

const fields: Partial<Record<PreviewSection, readonly Field[]>> = {
  approvals: [
    { kind: "choice", id: "wait", options: ["minutes30", "minutes60", "hours24"], help: true },
    { kind: "choice", id: "timeout", options: ["deny", "leave"], help: true },
    { kind: "choice", id: "externalRisk", options: ["low", "medium", "high"], help: true },
    { kind: "toggle", id: "touch", enabled: true, help: true },
  ],
  notifications: [
    { kind: "toggle", id: "quiet", enabled: true, help: true },
    { kind: "time", id: "quietFrom", value: "22:00" },
    { kind: "time", id: "quietUntil", value: "07:00" },
    { kind: "toggle", id: "away", enabled: false, help: true },
    { kind: "time", id: "summary", value: "08:30" },
  ],
  agents: [
    { kind: "choice", id: "stall", options: ["minutes10", "minutes30", "minutes60"], help: true },
    { kind: "choice", id: "builder", options: ["codex", "claude"], help: true },
    { kind: "choice", id: "reviewer", options: ["claude", "codex"], help: true },
  ],
  privacy: [
    { kind: "toggle", id: "telemetry", enabled: false, help: true },
    { kind: "toggle", id: "redact", enabled: true, help: true },
  ],
};

const sectionIcons: Record<PreviewSection, IconName> = {
  approvals: "Shield",
  notifications: "Bell",
  channels: "Message",
  agents: "Agent",
  extensions: "Package",
  privacy: "Lock",
};

const channelKeys = ["telegram", "whatsapp", "email", "webhook"] as const;
type Channel = (typeof channelKeys)[number];
const severities = ["critical", "needs", "updates", "info"] as const;
const delivery = ["inApp", "push", ...channelKeys.slice(0, 3)] as const;

export function SettingsPreviewPanel({
  section,
  onLeave,
}: Readonly<{ section: PreviewSection; onLeave?: () => void }>): React.JSX.Element {
  const { t } = useT();
  const [values, setValues] = useState<Record<string, string>>({});
  const [routes, setRoutes] = useState<ReadonlySet<string>>(
    new Set(["critical.inApp", "critical.push", "needs.inApp", "updates.inApp", "info.inApp"]),
  );
  const [connected, setConnected] = useState<ReadonlySet<Channel>>(new Set(["telegram", "email"]));
  const [configuration, setConfiguration] = useState<Channel>();
  const [test, setTest] = useState<Channel>();
  const [lockdown, setLockdown] = useState(false);
  const [confirmLockdown, setConfirmLockdown] = useState(false);

  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t(`prefs.nav.${section}`)}</h3>
        <p className="dw-type-body-m dw-text-secondary">
          {t(`settingsPreview.section.${section}`)}
        </p>
      </header>
      <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
      {section === "notifications" && (
        <SettingsGroup>
          {severities.map((id) => {
            const label = t(`settingsPreview.severity.${id}`);
            return (
              <SettingsRow
                key={id}
                icon="Bell"
                label={label}
                control={
                  <div className="dw-review-actions">
                    {delivery.map((channel) => {
                      const key = `${id}.${channel}`;
                      return (
                        <button
                          key={channel}
                          type="button"
                          className="dw-control-pill"
                          data-active={routes.has(key) ? "true" : undefined}
                          aria-pressed={routes.has(key)}
                          aria-label={`${label} · ${t(`settingsPreview.channel.${channel}`)}`}
                          onClick={() => {
                            const next = new Set(routes);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            setRoutes(next);
                          }}
                        >
                          {t(`settingsPreview.channel.${channel}`)}
                        </button>
                      );
                    })}
                  </div>
                }
              />
            );
          })}
        </SettingsGroup>
      )}
      {fields[section] !== undefined && (
        <SettingsGroup>
          {fields[section].map((field) => {
            const label = t(`settingsPreview.field.${field.id}`);
            const change = (value: string): void => {
              setValues({ ...values, [field.id]: value });
            };
            let control;
            switch (field.kind) {
              case "choice":
                control = (
                  <select
                    aria-label={label}
                    value={values[field.id] ?? field.options[0]}
                    onChange={(event) => {
                      change(event.target.value);
                    }}
                  >
                    {field.options.map((option) => (
                      <option key={option} value={option}>
                        {t(`settingsPreview.option.${option}`)}
                      </option>
                    ))}
                  </select>
                );
                break;
              case "time":
                control = (
                  <input
                    aria-label={label}
                    type="time"
                    dir="ltr"
                    value={values[field.id] ?? field.value}
                    onChange={(event) => {
                      change(event.target.value);
                    }}
                  />
                );
                break;
              case "toggle":
                control = (
                  <Toggle
                    label={label}
                    checked={
                      values[field.id] === undefined ? field.enabled : values[field.id] === "true"
                    }
                    onChange={(value) => {
                      change(String(value));
                    }}
                  />
                );
            }
            return (
              <SettingsRow
                key={field.id}
                icon={sectionIcons[section]}
                label={label}
                {...(field.help ? { description: t(`settingsPreview.help.${field.id}`) } : {})}
                control={control}
              />
            );
          })}
        </SettingsGroup>
      )}
      {section === "channels" && (
        <>
          <SettingsGroup>
            {channelKeys.map((channel) => (
              <SettingsRow
                key={channel}
                icon="Message"
                label={t(`settingsPreview.channel.${channel}`)}
                description={t(
                  connected.has(channel)
                    ? "management.accountConnected"
                    : "settingsPreview.disconnected",
                )}
                control={
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      if (connected.has(channel)) setTest(channel);
                      else setConfiguration(channel);
                    }}
                  >
                    {t(
                      connected.has(channel)
                        ? "settingsPreview.sendTest"
                        : "settingsPreview.connect",
                    )}
                  </CapsuleButton>
                }
              />
            ))}
          </SettingsGroup>
          {test !== undefined && (
            <InlineAlert tone="Info" title={t("settingsPreview.testPreview")} />
          )}
          {configuration !== undefined && (
            <form
              className="dw-review-fields dw-review-card"
              onSubmit={(event) => {
                event.preventDefault();
                setConnected(new Set([...connected, configuration]));
                setConfiguration(undefined);
              }}
            >
              <TextField label={t("settingsPreview.channelLabel")} required />
              <div className="dw-review-actions">
                <CapsuleButton type="submit">{t("settingsPreview.connect")}</CapsuleButton>
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setConfiguration(undefined);
                  }}
                >
                  {t("common.cancel")}
                </CapsuleButton>
              </div>
            </form>
          )}
        </>
      )}
      {section === "agents" && (
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            onLeave?.();
            navigate({ page: "design", screen: "agents" });
          }}
        >
          {t("management.agents.profiles")}
        </CapsuleButton>
      )}
      {section === "extensions" && (
        <SettingsGroup>
          <SettingsRow
            icon="Package"
            label="agent-handoff"
            description={t("settingsPreview.handoff")}
          />
          <SettingsRow
            icon="Shield"
            label="review-before-merge"
            description={t("settingsPreview.reviewRule")}
          />
          <SettingsRow icon="Globe" label="GitHub" description={t("settingsPreview.github")} />
          <SettingsRow
            icon="Terminal"
            label="agents status"
            description={t("settingsPreview.statusCommand")}
          />
        </SettingsGroup>
      )}
      {section === "privacy" && (
        <>
          <SettingsGroup>
            <SettingsRow
              icon="Lock"
              label={t("settingsPreview.lockdown")}
              description={t("settingsPreview.lockdownHelp")}
              control={
                <Toggle
                  checked={lockdown}
                  label={t("settingsPreview.lockdown")}
                  onChange={() => {
                    setConfirmLockdown(true);
                  }}
                />
              }
            />
          </SettingsGroup>
          {confirmLockdown && (
            <div className="dw-review-card dw-review-section">
              <h4>{t(lockdown ? "settingsPreview.unlock" : "settingsPreview.lock")}</h4>
              <div className="dw-review-actions">
                <CapsuleButton
                  onClick={() => {
                    setLockdown(!lockdown);
                    setConfirmLockdown(false);
                  }}
                >
                  {t(lockdown ? "settingsPreview.unlock" : "settingsPreview.lock")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setConfirmLockdown(false);
                  }}
                >
                  {t("common.cancel")}
                </CapsuleButton>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const exampleSections = [
  { id: "account", group: "you", icon: "User", key: "prefs.nav.account" },
  { id: "security", group: "you", icon: "Shield", key: "prefs.nav.security" },
  { id: "appearance", group: "you", icon: "Eye", key: "prefs.nav.appearance" },
  { id: "language", group: "you", icon: "Globe", key: "prefs.nav.language" },
  { id: "shortcuts", group: "you", icon: "Terminal", key: "prefs.nav.shortcuts" },
  { id: "terminal", group: "you", icon: "Terminal", key: "prefs.nav.terminal" },
  { id: "assistant", group: "you", icon: "Sparkle", key: "extraSettings.assistant" },
  { id: "notifications", group: "you", icon: "Bell", key: "prefs.nav.notifications" },
  { id: "notch", group: "you", icon: "Activity", key: "extraSettings.notch" },
  { id: "preview", group: "you", icon: "Eye", key: "extraSettings.preview" },
  { id: "autonomy", group: "workspace", icon: "Shield", key: "prefs.nav.autonomy" },
  { id: "rules", group: "workspace", icon: "List", key: "desktopPolicy.rules" },
  { id: "approvals", group: "workspace", icon: "Shield", key: "prefs.nav.approvals" },
  { id: "agents", group: "workspace", icon: "Agent", key: "prefs.nav.agents" },
  { id: "accounts", group: "workspace", icon: "User", key: "management.agents.accounts" },
  { id: "machines", group: "workspace", icon: "Laptop", key: "prefs.nav.machines" },
  { id: "extensions", group: "workspace", icon: "Package", key: "prefs.nav.extensions" },
  { id: "channels", group: "workspace", icon: "Message", key: "prefs.nav.channels" },
  { id: "projects", group: "workspace", icon: "Folder", key: "prefs.nav.projects" },
  { id: "privacy", group: "workspace", icon: "Lock", key: "prefs.nav.privacy" },
] as const satisfies readonly {
  id: string;
  group: SettingsSectionItem["group"];
  icon: IconName;
  key: string;
}[];

type ExampleSection = (typeof exampleSections)[number]["id"];

const linkedScreens = {
  account: "members",
  language: "languages",
  accounts: "agents",
  machines: "app-level",
  projects: "workspace-setup",
} as const;

function SettingsExampleContent({
  section,
}: Readonly<{ section: ExampleSection }>): React.JSX.Element {
  const { t } = useT();
  switch (section) {
    case "account":
    case "language":
    case "accounts":
    case "machines":
    case "projects": {
      const label = exampleSections.find(({ id }) => id === section)?.key ?? "nav.settings";
      return (
        <div className="dw-settings-pane">
          <h3 className="dw-type-title-l">{t(label)}</h3>
          <CapsuleButton
            onClick={() => { navigate({ page: "design", screen: linkedScreens[section] }); }}
          >
            {t("common.open")}
          </CapsuleButton>
        </div>
      );
    }
    case "appearance":
      return <AppearanceExamples />;
    case "terminal":
      return <TerminalSettingsExamples />;
    case "autonomy":
      return <PolicyExamples />;
    case "rules":
      return <PolicyRulesExamples />;
    case "extensions":
      return <ExtensionExamples />;
    case "security":
      return <SecuritySettingsExamples />;
    case "shortcuts":
      return <ShortcutExamples />;
    case "privacy":
      return <DataSettingsExamples />;
    case "assistant":
    case "notch":
    case "preview":
      return <MoreSettingsExamples section={section} />;
    case "approvals":
    case "notifications":
    case "agents":
    case "channels":
      return <SettingsPreviewPanel section={section} />;
    default:
      return <></>;
  }
}

export function SettingsPreview({
  initialSection = "appearance",
}: Readonly<{ initialSection?: ExampleSection }> = {}): React.JSX.Element {
  const { t } = useT();
  const [open, setOpen] = useState(true);
  const [section, setSection] = useState<ExampleSection>(initialSection);
  const [query, setQuery] = useState("");
  const items = exampleSections.map(({ id, group, icon, key }) => ({
    id,
    group,
    icon,
    label: t(key),
  }));
  function select(next: string): void {
    const item = exampleSections.find(({ id }) => id === next);
    if (item) {
      setSection(item.id);
      setQuery("");
    }
  }
  return (
    <>
      <CapsuleButton
        variant="Glass"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("nav.settings")}
      </CapsuleButton>
      <SettingsModal
        open={open}
        onOpenChange={setOpen}
        title={t("nav.settings")}
        youGroupLabel={t("prefs.group.you")}
        workspaceGroupLabel={t("prefs.group.workspace")}
        searchPlaceholder={t("prefs.searchPlaceholder")}
        searchQuery={query}
        onSearchChange={setQuery}
        sections={items}
        activeSectionId={section}
        onSelectSection={select}
        closeLabel={t("common.close")}
        searchResults={
          <SettingsSearch
            sections={items}
            query={query}
            onSelect={select}
            onClear={() => {
              setQuery("");
            }}
          />
        }
      >
        <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
        <SettingsExampleContent section={section} />
      </SettingsModal>
    </>
  );
}
