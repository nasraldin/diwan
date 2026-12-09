import {
  CapsuleButton,
  Dialog,
  EmptyState,
  InlineAlert,
  ScopeSwitcher,
  SectionHeader,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  Tag,
  TextField,
  ThemeCard,
  type IconName,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { useUiPrefs } from "../../ui-prefs.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";
import { PolicyExamples, PolicyRulesExamples } from "./settings-policy.js";
import { SettingsPreviewPanel } from "./settings.js";

const sections = [
  { id: "autonomy", label: "prefs.nav.autonomy", icon: "Shield" },
  { id: "rules", label: "desktopPolicy.rules", icon: "Sliders" },
  { id: "approvals", label: "prefs.nav.approvals", icon: "Check" },
  { id: "notifications", label: "prefs.nav.notifications", icon: "Bell" },
  { id: "agents", label: "prefs.nav.agents", icon: "Agent" },
  { id: "skills", label: "systemFrames.skills", icon: "Sparkle" },
  { id: "projects", label: "prefs.nav.projects", icon: "Folder" },
  { id: "devices", label: "prefs.nav.devices", icon: "Laptop" },
  { id: "appearance", label: "languageScenes.appearance", icon: "Globe" },
  { id: "activity", label: "systemFrames.activity", icon: "List" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Section = (typeof sections)[number]["id"];
const scopes = ["global", "workspace", "project", "agent"] as const;
type Scope = (typeof scopes)[number];

export function SettingsPagePreview(): React.JSX.Element {
  const { t } = useT();
  const [section, setSection] = useState<Section>("autonomy");
  const [scope, setScope] = useState<Scope>("workspace");
  const [channelView, setChannelView] = useState(false);
  const level = (id: Scope) =>
    id === "workspace"
      ? "Work"
      : id === "project"
        ? "Ajrly"
        : t(id === "agent" ? "management.role.builder" : "desktopPolicy.scope.global");
  const scopePicker = (
    <ScopeSwitcher
      scopes={scopes.map((id) => ({ id, label: level(id) }))}
      activeId={scope}
      onSelect={(id) => {
        const next = scopes.find((entry) => entry === id);
        if (next) setScope(next);
      }}
    />
  );
  return (
    <div className="dw-settings-page-preview">
      <nav className="dw-review-card dw-system-preview-navigation" aria-label={t("nav.settings")}>
        {sections.map(({ id, label, icon }) => (
          <CapsuleButton
            key={id}
            variant="Plain"
            icon={icon}
            aria-current={section === id ? "page" : undefined}
            onClick={() => {
              setSection(id);
              setChannelView(false);
            }}
          >
            {t(label)}
          </CapsuleButton>
        ))}
        <CapsuleButton
          variant="Plain"
          icon="Settings"
          onClick={() => {
            navigate({ page: "design", screen: "settings" });
          }}
        >
          {t("settingsScenes.openModal")}
        </CapsuleButton>
      </nav>
      <section className="dw-review-section dw-settings-page-preview__surface">
        {section !== "autonomy" && (
          <PreviewHeading
            title={t(sections.find(({ id }) => id === section)?.label ?? "nav.settings")}
            body={t(`settingsScenes.description.${section}`)}
          >
            {section !== "appearance" && section !== "devices" && scopePicker}
            {section === "notifications" && (
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setChannelView(!channelView);
                }}
              >
                {t(channelView ? "prefs.nav.notifications" : "prefs.nav.channels")}
              </CapsuleButton>
            )}
          </PreviewHeading>
        )}
        {section === "autonomy" && <PolicyExamples page scope={scope} scopePicker={scopePicker} />}
        {section === "rules" && <PolicyRulesExamples page />}
        {(section === "approvals" || section === "agents" || section === "notifications") && (
          <SettingsPreviewPanel
            key={scope}
            section={section === "notifications" && channelView ? "channels" : section}
            page
          />
        )}
        {section === "skills" && <PageSkills />}
        {section === "projects" && <PageProject />}
        {section === "devices" && <PageDevices />}
        {section === "appearance" && <PageAppearance />}
        {section === "activity" && <PageActivity />}
      </section>
    </div>
  );
}

const exampleSkills = [
  { id: "agent-handoff", type: "skill", label: "handoff", version: "1.2.0" },
  { id: "review-before-merge", type: "rule", label: "review", version: "1.0.0" },
  { id: "github", type: "connector", label: "github", version: "2.3.1" },
  { id: "agents status", type: "command", label: "status", version: "1.0.0" },
] as const;

function PageSkills(): React.JSX.Element {
  const { t } = useT();
  const [names, setNames] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const valid =
    name.trim() !== "" &&
    !names.includes(name.trim()) &&
    !exampleSkills.some(({ id }) => id === name.trim());
  return (
    <div className="dw-review-section">
      <div className="dw-review-actions dw-settings-page-actions">
        <CapsuleButton
          variant="Prominent"
          icon="Plus"
          onClick={() => {
            setName("");
            setAdding(true);
          }}
        >
          {t("settingsScenes.addSkill")}
        </CapsuleButton>
      </div>
      {exampleSkills.map(({ id, type, label, version }) => (
        <article className="dw-review-card dw-review-fields" key={id}>
          <div className="dw-review-actions">
            <bdi className="dw-type-mono-s" dir="ltr">
              {id}
            </bdi>
            <Tag>{t(`settingsScenes.skillType.${type}`)}</Tag>
          </div>
          <span>{t(`settingsScenes.skillLead.${label}`)}</span>
          <div className="dw-type-caption dw-text-secondary">
            {t(label === "review" ? "desktopPolicy.scope.workspace" : "desktopPolicy.scope.global")}{" "}
            · <bdi dir="ltr">{version}</bdi>
          </div>
        </article>
      ))}
      {names.map((id) => (
        <div key={id} className="dw-review-card dw-review-actions">
          <bdi>{id}</bdi>
          <Tag>{t("settingsScenes.skillType.skill")}</Tag>
        </div>
      ))}
      <Dialog
        open={adding}
        icon="Sparkle"
        title={t("settingsScenes.addSkill")}
        onOpenChange={setAdding}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setAdding(false);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              disabled={!valid}
              onClick={() => {
                setNames([...names, name.trim()]);
                setAdding(false);
              }}
            >
              {t("common.save")}
            </CapsuleButton>
          </>
        }
      >
        <TextField
          label={t("settingsScenes.skillName")}
          value={name}
          onChange={(event) => {
            setName(event.currentTarget.value);
          }}
        />
      </Dialog>
    </div>
  );
}

function PageProject(): React.JSX.Element {
  const { t } = useT();
  const [limits, setLimits] = useState({
    key: "AJR",
    ready: "10",
    review: "4",
    qa: "4",
    daily: "25.00",
  });
  return (
    <div className="dw-review-section">
      <SectionHeader label={t("glossary.repo")} />
      <div className="dw-review-card dw-review-actions">
        <bdi dir="ltr">preview/ajrly</bdi>
        <Tag>{t("workPreview.private")}</Tag>
        <bdi>TypeScript</bdi>
      </div>
      <SectionHeader label={t("nav.board")} />
      <div className="dw-settings-page-grid">
        {(["key", "ready", "review", "qa"] as const).map((id) => (
          <TextField
            key={id}
            label={t(id === "key" ? "wizard.basics.key" : `settingsScenes.wip.${id}`)}
            dir="ltr"
            value={limits[id]}
            type={id === "key" ? "text" : "number"}
            min={id === "key" ? undefined : "1"}
            onChange={(event) => {
              setLimits({ ...limits, [id]: event.currentTarget.value });
            }}
          />
        ))}
      </div>
      <SectionHeader label={t("settingsScenes.budgetCi")} />
      <SettingsGroup>
        <SettingsRow
          label={t("agentScenes.dailyBudget")}
          control={
            <input
              type="number"
              className="dw-project-wizard__command"
              min="0"
              aria-label={t("agentScenes.dailyBudget")}
              value={limits.daily}
              onChange={(event) => {
                setLimits({ ...limits, daily: event.currentTarget.value });
              }}
            />
          }
        />
        <SettingsRow
          label={t("settingsScenes.checks")}
          control={
            <select aria-label={t("settingsScenes.checks")}>
              <option>GitHub Actions</option>
              <option>{t("settingsScenes.noChecks")}</option>
            </select>
          }
        />
        <SettingsRow
          label={t("settingsScenes.policyLabels")}
          control={
            <div className="dw-review-actions">
              {["security", "infra", "migration", "docs"].map((id) => (
                <Tag mono key={id}>
                  {id}
                </Tag>
              ))}
            </div>
          }
        />
      </SettingsGroup>
    </div>
  );
}

const devices = [
  { name: "MacBook Pro", seen: "current", active: true },
  { name: "iPhone 17 Pro", seen: "phone", active: false },
  { name: "Mac mini", seen: "mini", active: false },
  { name: "iPad Air", seen: "tablet", active: false },
] as const;

function PageDevices(): React.JSX.Element {
  const { t } = useT();
  const [pending, setPending] = useState<string>();
  const [revoked, setRevoked] = useState<readonly string[]>([]);
  return (
    <>
      <div className="dw-review-section">
        {devices
          .filter(({ name }) => !revoked.includes(name))
          .map(({ name, seen, active }) => (
            <div className="dw-review-card dw-review-actions dw-preview-split" key={name}>
              <div className="dw-agent-preview-meta">
                <strong>
                  <bdi>{name}</bdi>
                  {active && <> · {t("installation.thisMachine")}</>}
                </strong>
                <span>{t(`settingsScenes.deviceSeen.${seen}`)}</span>
              </div>
              {!active && (
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setPending(name);
                  }}
                >
                  {t("prefs.devices.revokeAction")}
                </CapsuleButton>
              )}
            </div>
          ))}
      </div>
      <Dialog
        open={pending !== undefined}
        icon="Laptop"
        title={t("settingsScenes.revokeTitle", { name: pending ?? "" })}
        body={t("settingsScenes.revokeHelp")}
        onOpenChange={(open) => {
          if (!open) setPending(undefined);
        }}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setPending(undefined);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                if (pending) setRevoked([...revoked, pending]);
                setPending(undefined);
              }}
            >
              {t("prefs.devices.revokeAction")}
            </CapsuleButton>
          </>
        }
      />
    </>
  );
}

function PageAppearance(): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  const { prefs, setUiPrefs } = useUiPrefs();
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  return (
    <div className="dw-review-section" data-density={density}>
      <SectionHeader label={t("settingsScenes.theme")} />
      <div className="dw-review-actions">
        {(["system", "light", "dark"] as const).map((id) => (
          <ThemeCard
            key={id}
            label={t(`languageScenes.theme.${id}`)}
            theme={id === "dark" ? "dark" : "light"}
            sampleText="Aa"
            selected={prefs.theme === id}
            onSelect={() => {
              void setUiPrefs({ theme: id });
            }}
          />
        ))}
      </div>
      <SettingsGroup>
        <SettingsRow
          label={t("languageScenes.density")}
          control={
            <SegmentedControl
              name="page-density"
              label={t("languageScenes.density")}
              value={density}
              onChange={setDensity}
              options={[
                { value: "comfortable", label: t("languageScenes.comfortable") },
                { value: "compact", label: t("languageScenes.compact") },
              ]}
            />
          }
        />
        <SettingsRow
          label={t("shell.language")}
          description={t("prefs.language.deviceDesc")}
          control={
            <SegmentedControl
              name="settings-page-language"
              label={t("shell.language")}
              value={locale}
              onChange={(next) => {
                void setLocale(next);
              }}
              options={[
                { value: "en", label: "EN", lang: "en" },
                { value: "ar", label: "العربية", lang: "ar" },
              ]}
            />
          }
        />
      </SettingsGroup>
    </div>
  );
}

const activity = [
  { id: "install", time: "14:20", revert: true },
  { id: "merge", time: "14:33", revert: false },
  { id: "approve", time: "14:03", revert: false },
  { id: "handoff", time: "14:02", revert: false },
  { id: "quiet", time: "23:00", revert: true },
] as const;

function PageActivity(): React.JSX.Element {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [reverted, setReverted] = useState<readonly string[]>([]);
  const [detail, setDetail] = useState<string>();
  const visible = activity.filter(({ id }) =>
    t(`settingsScenes.activity.${id}`).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className="dw-review-section">
      <TextField
        type="search"
        label={t("settingsScenes.searchActivity")}
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value);
        }}
      />
      {visible.length ? (
        <PreviewRows
          title={t("systemFrames.activity")}
          rows={visible.map(({ id, time, revert }) => ({
            id,
            title: (
              <>
                {t(`settingsScenes.activity.${id}`)}{" "}
                <bdi className="dw-type-caption dw-text-secondary" dir="ltr">
                  {time}
                </bdi>
              </>
            ),
            description: t(`settingsScenes.activityLead.${id}`),
            end: reverted.includes(id) ? (
              <Tag>{t("workspaceSettings.reverted")}</Tag>
            ) : revert ? (
              <CapsuleButton
                onClick={() => {
                  setReverted([...reverted, id]);
                }}
              >
                {t("workspaceSettings.revert")}
              </CapsuleButton>
            ) : (
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setDetail(id);
                }}
              >
                {t("desktopPolicy.explain")}
              </CapsuleButton>
            ),
          }))}
        />
      ) : (
        <EmptyState icon="Search" title={t("prefs.search.empty")} body={t("prefs.search.hint")} />
      )}
      {detail && (
        <InlineAlert
          tone="Info"
          title={t(`settingsScenes.activity.${detail}`)}
          body={t(`settingsScenes.activityLead.${detail}`)}
          primary={{
            label: t("common.close"),
            onClick: () => {
              setDetail(undefined);
            },
          }}
        />
      )}
    </div>
  );
}
