import {
  CapsuleButton,
  InlineAlert,
  KeyValueRow,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tag,
  TextArea,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";

type WorkspaceSection =
  "account" | "language" | "accounts" | "machines" | "projects" | "activity" | "connections";
const agentAccounts = ["Claude Max", "Codex"] as const;
const accountDialogTitles = {
  photo: "workspaceSettings.photo",
  signin: "extraSettings.signAgain",
  email: "prefs.account.email",
} as const;
const projectOptions = [
  { id: "ajr", name: "Ajrly", key: "AJR", budget: 120, limit: 3 },
  { id: "auv", name: "Auvra", key: "AUV", budget: 80, limit: 2 },
] as const;
const changes = [
  { id: "push", time: "14:02", revert: true },
  { id: "lockdown", time: "09:15", revert: true },
  { id: "passkey", time: "18:00", revert: false },
  { id: "machine", time: "10:30", revert: false },
] as const;

function PreviewLink({
  screen,
  label,
}: Readonly<{ screen: string; label: string }>): React.JSX.Element {
  return (
    <CapsuleButton
      variant="Glass"
      onClick={() => {
        navigateWithinWorkflow(screen);
      }}
    >
      {label}
    </CapsuleButton>
  );
}

export function WorkspaceSettingsExamples({
  section,
  onBrowse,
}: Readonly<{ section: WorkspaceSection; onBrowse: () => void }>): React.JSX.Element {
  const { t } = useT();
  const title = {
    account: "prefs.nav.account",
    language: "prefs.nav.language",
    accounts: "management.agents.accounts",
    machines: "prefs.nav.machines",
    projects: "prefs.nav.projects",
    activity: "extraSettings.activity",
    connections: "workspaceSettings.connections",
  }[section];
  return (
    <section className="dw-settings-pane">
      <div className="dw-heading">
        <h3 className="dw-type-title-l">{t(title)}</h3>
        <p className="dw-text-secondary">{t(`workspaceSettings.lead.${section}`)}</p>
      </div>
      {section === "account" && <AccountExample />}
      {section === "language" && <LanguageExample />}
      {section === "accounts" && <AccountsExample />}
      {section === "machines" && <MachinesExample />}
      {section === "projects" && <ProjectsExample />}
      {section === "activity" && <ActivityExample />}
      {section === "connections" && <ConnectionsExample onBrowse={onBrowse} />}
    </section>
  );
}

function AccountExample(): React.JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<keyof typeof accountDialogTitles>();
  const [photo, setPhoto] = useState("");
  const [photoError, setPhotoError] = useState(false);
  const [email, setEmail] = useState("owner@example.test");
  const [draft, setDraft] = useState(email);
  return (
    <>
      <SectionHeader label={t("workspaceSettings.profile")} />
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.photo")}
          description={photo || t("workspaceSettings.photoHelp")}
          control={
            <CapsuleButton
              onClick={() => {
                setView("photo");
              }}
            >
              {t("workspaceSettings.change")}
            </CapsuleButton>
          }
        />
        <KeyValueRow
          label={t("prefs.account.fullName")}
          value={t("workspaceSettings.sampleName")}
        />
        <KeyValueRow
          label={t("prefs.account.preferredName")}
          value={t("workspaceSettings.samplePreferred")}
        />
        <SettingsRow
          label={t("prefs.account.email")}
          description={<bdi>{email}</bdi>}
          control={
            <CapsuleButton
              onClick={() => {
                setView("signin");
              }}
            >
              {t("workspaceSettings.change")}
            </CapsuleButton>
          }
        />
        <SettingsRow
          label={t("prefs.account.timezone")}
          control={
            <select aria-label={t("prefs.account.timezone")} defaultValue="system">
              <option value="system">{t("workspaceSettings.followMac")}</option>
              <option>UTC</option>
              <option>Asia/Dubai</option>
            </select>
          }
        />
        <KeyValueRow
          label={t("firstRun.about.hours")}
          value={
            <>
              {t("firstRun.about.sunThu")} · <bdi>09:00–18:00</bdi>
            </>
          }
        />
      </SettingsGroup>
      <SectionHeader label={t("workspaceSettings.about")} />
      <SettingsGroup>
        <KeyValueRow
          label={t("workspaceSettings.edition")}
          value={t("workspaceSettings.community")}
        />
        <KeyValueRow label={t("about.version")} value={<bdi>0.0.1</bdi>} />
        <SettingsRow
          label={t("workspaceSettings.updateChannel")}
          control={
            <select aria-label={t("workspaceSettings.updateChannel")}>
              <option>{t("workspaceSettings.stable")}</option>
              <option>{t("extraSettings.preview")}</option>
            </select>
          }
        />
      </SettingsGroup>
      {view !== undefined && (
        <ModalShell
          open
          size="520"
          title={t(accountDialogTitles[view])}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setView(undefined);
          }}
        >
          {view === "photo" && (
            <TextField
              type="file"
              accept="image/png,image/jpeg,image/webp"
              label={t("workspaceSettings.photo")}
              helper={t("workspaceSettings.photoHelp")}
              error={photoError ? t("workspaceSettings.photoInvalid") : undefined}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                if (
                  file.size > 2_000_000 ||
                  !["image/png", "image/jpeg", "image/webp"].includes(file.type)
                ) {
                  setPhotoError(true);
                  return;
                }
                setPhotoError(false);
                setPhoto(file.name);
                setView(undefined);
              }}
            />
          )}
          {view === "signin" && (
            <div className="dw-review-fields">
              <p>{t("extraSettings.signAgainBody")}</p>
              <CapsuleButton
                onClick={() => {
                  setDraft(email);
                  setView("email");
                }}
              >
                {t("common.continue")}
              </CapsuleButton>
            </div>
          )}
          {view === "email" && (
            <form
              className="dw-review-fields"
              onSubmit={(event) => {
                event.preventDefault();
                setEmail(draft.trim());
                setView(undefined);
              }}
            >
              <TextField
                type="email"
                dir="ltr"
                label={t("prefs.account.email")}
                required
                value={draft}
                onChange={(event) => {
                  setDraft(event.currentTarget.value);
                }}
              />
              <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
            </form>
          )}
        </ModalShell>
      )}
    </>
  );
}

function LanguageExample(): React.JSX.Element {
  const { t, locale } = useT();
  const [language, setLanguage] = useState(locale);
  const [system, setSystem] = useState(false);
  const exampleLanguage = system ? locale : language;
  return (
    <>
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.appLanguage")}
          control={
            <select
              aria-label={t("workspaceSettings.appLanguage")}
              value={language}
              disabled={system}
              onChange={(event) => {
                setLanguage(event.currentTarget.value === "ar" ? "ar" : "en");
              }}
            >
              <option value="en" lang="en">
                English
              </option>
              <option value="ar" lang="ar">
                العربية
              </option>
            </select>
          }
        />
        <SettingsRow
          label={t("workspaceSettings.followMac")}
          control={
            <Toggle
              label={t("workspaceSettings.followMac")}
              checked={system}
              onChange={setSystem}
            />
          }
        />
        <SettingsRow
          label={t("workspaceSettings.exampleText")}
          description={
            exampleLanguage === "ar" ? (
              <bdi lang="ar">مرحبًا بك في ديوان</bdi>
            ) : (
              <bdi lang="en">Welcome to Diwan</bdi>
            )
          }
        />
      </SettingsGroup>
      <SectionHeader label={t("workspaceSettings.languagesAndText")} />
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.packs")}
          control={<PreviewLink screen="languages" label={t("workspaceSettings.manage")} />}
        />
        <SettingsRow
          label={t("workspaceSettings.customText")}
          control={<PreviewLink screen="languages" label={t("common.open")} />}
        />
      </SettingsGroup>
    </>
  );
}

function AccountsExample(): React.JSX.Element {
  const { t } = useT();
  const [stop, setStop] = useState(true);
  const [budget, setBudget] = useState("200");
  return (
    <>
      <SectionHeader label={t("management.agents.accounts")} />
      <SettingsGroup>
        {agentAccounts.map((name, index) => (
          <SettingsRow
            key={name}
            label={name}
            description={t(index === 0 ? "management.accountConnected" : "agentFrames.limited")}
            control={<PreviewLink screen="agents" label={t("workspaceSettings.manage")} />}
          />
        ))}
        <SettingsRow
          label={t("management.accountAdd")}
          control={<PreviewLink screen="agents" label={t("common.open")} />}
        />
      </SettingsGroup>
      <SectionHeader label={t("wizard.agents.budget")} />
      <SettingsGroup>
        <SettingsRow
          label={t("wizard.agents.monthly")}
          control={
            <input
              className="dw-text-field__input dw-preview-budget-input"
              type="number"
              aria-label={t("wizard.agents.monthly")}
              min={0}
              value={budget}
              onChange={(event) => {
                setBudget(event.currentTarget.value);
              }}
            />
          }
        />
        <SettingsRow
          label={t("workspaceSettings.stopAtBudget")}
          control={
            <Toggle label={t("workspaceSettings.stopAtBudget")} checked={stop} onChange={setStop} />
          }
        />
      </SettingsGroup>
    </>
  );
}

function MachinesExample(): React.JSX.Element {
  const { t } = useT();
  const [names, setNames] = useState(["this", "mini"]);
  const [removing, setRemoving] = useState<string>();
  const [pair, setPair] = useState(false);
  const machine = (name: string) => (name === "this" ? t("installation.thisMachine") : "Mac mini");
  return (
    <>
      <SectionHeader label={t("prefs.nav.machines")} />
      <SettingsGroup>
        {names.map((name) => (
          <SettingsRow
            key={name}
            label={machine(name)}
            description={
              <>
                {t("runner.state.online")} ·{" "}
                <bdi>{name === "this" ? "SHA256:example…a41b" : "SHA256:example…0c93"}</bdi>
              </>
            }
            control={
              <CapsuleButton
                onClick={() => {
                  setRemoving(name);
                }}
              >
                {t("agentFrames.remove")}
              </CapsuleButton>
            }
          />
        ))}
        <SettingsRow
          label={t("workspaceSettings.addMachine")}
          description={t("workspaceSettings.machineCode")}
          control={
            <CapsuleButton
              onClick={() => {
                setPair(true);
              }}
            >
              {t("extensionExamples.add")}
            </CapsuleButton>
          }
        />
      </SettingsGroup>
      <ModalShell
        open={pair}
        size="520"
        title={t("workspaceSettings.addMachine")}
        closeLabel={t("common.close")}
        onOpenChange={setPair}
      >
        <InlineAlert
          tone="Info"
          title={t("workspaceSettings.machineCode")}
          body={<bdi>7Q4-K2M</bdi>}
        />
      </ModalShell>
      {removing !== undefined && (
        <ModalShell
          open
          size="520"
          title={t("workspaceSettings.removeMachine")}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setRemoving(undefined);
          }}
          secondaryAction={{
            label: t("common.cancel"),
            onClick: () => {
              setRemoving(undefined);
            },
          }}
          primaryAction={{
            label: t("agentFrames.remove"),
            tone: "danger",
            onClick: () => {
              setNames(names.filter((item) => item !== removing));
              setRemoving(undefined);
            },
          }}
        >
          <p>{machine(removing)}</p>
        </ModalShell>
      )}
    </>
  );
}

function ProjectsExample(): React.JSX.Element {
  const { t } = useT();
  const [id, setId] = useState<string>(projectOptions[0].id);
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [types, setTypes] = useState<Record<string, string>>({});
  const [detail, setDetail] = useState<"types" | "secretNames" | "setupFiles">();
  const project = projectOptions.find((item) => item.id === id) ?? projectOptions[0];
  return (
    <>
      <SettingsGroup>
        <SettingsRow
          label={t("management.profile.project")}
          control={
            <select
              aria-label={t("management.profile.project")}
              value={id}
              onChange={(event) => {
                setId(event.currentTarget.value);
              }}
            >
              {projectOptions.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          }
        />
      </SettingsGroup>
      <SectionHeader label={t("workPreview.tasks")} />
      <SettingsGroup>
        <KeyValueRow label={t("wizard.basics.key")} value={<bdi>{project.key}</bdi>} />
        <SettingsRow
          label={t("workspaceSettings.wip")}
          control={
            <select
              aria-label={t("workspaceSettings.wip")}
              value={limits[id] ?? String(project.limit)}
              onChange={(event) => {
                setLimits({ ...limits, [id]: event.currentTarget.value });
              }}
            >
              {[1, 2, 3, 4, 5].map((limit) => (
                <option key={limit} value={limit}>
                  {limit}
                </option>
              ))}
            </select>
          }
        />
        <KeyValueRow
          label={t("wizard.agents.monthly")}
          value={<bdi>${String(project.budget)}</bdi>}
        />
        <SettingsRow
          label={t("workspaceSettings.types")}
          description={types[id] ?? t("workspaceSettings.defaultTypes")}
          control={
            <CapsuleButton
              onClick={() => {
                setDetail("types");
              }}
            >
              {t("wizard.review.edit")}
            </CapsuleButton>
          }
        />
      </SettingsGroup>
      <SectionHeader label={t("workPreview.environment")} />
      <SettingsGroup>
        {(["secretNames", "setupFiles"] as const).map((item) => (
          <SettingsRow
            key={item}
            label={t(`workspaceSettings.${item}`)}
            description={t(`workspaceSettings.help.${item}`)}
            control={
              <CapsuleButton
                onClick={() => {
                  setDetail(item);
                }}
              >
                {t("workspaceSettings.manage")}
              </CapsuleButton>
            }
          />
        ))}
      </SettingsGroup>
      {detail !== undefined && (
        <ModalShell
          open
          size="520"
          title={t(`workspaceSettings.${detail}`)}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setDetail(undefined);
          }}
        >
          {detail === "types" ? (
            <form
              className="dw-review-fields"
              onSubmit={(event) => {
                event.preventDefault();
                setDetail(undefined);
              }}
            >
              <TextArea
                label={t("workspaceSettings.types")}
                rows={3}
                value={types[id] ?? t("workspaceSettings.defaultTypes")}
                onChange={(event) => {
                  setTypes({ ...types, [id]: event.currentTarget.value });
                }}
              />
              <CapsuleButton type="submit">{t("common.done")}</CapsuleButton>
            </form>
          ) : (
            <ul className="dw-review-list">
              {(detail === "secretNames"
                ? ["API_ACCESS", "REPO_ACCESS", "SAMPLE_TOKEN_NAME"]
                : ["AGENTS.md", "docs/refunds.md"]
              ).map((name) => (
                <li key={name}>
                  <bdi>{name}</bdi>
                </li>
              ))}
            </ul>
          )}
        </ModalShell>
      )}
    </>
  );
}

function ActivityExample(): React.JSX.Element {
  const { t } = useT();
  const [onlyRevertible, setOnlyRevertible] = useState(false);
  const [reverted, setReverted] = useState<readonly string[]>([]);
  const [error, setError] = useState(false);
  const visible = changes.filter(({ revert }) => !onlyRevertible || revert);
  return (
    <>
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.activityFilter")}
          control={
            <select
              aria-label={t("workspaceSettings.activityFilter")}
              value={onlyRevertible ? "revertible" : "all"}
              onChange={(event) => {
                setOnlyRevertible(event.currentTarget.value === "revertible");
              }}
            >
              <option value="all">{t("workspaceSettings.allChanges")}</option>
              <option value="revertible">{t("workspaceSettings.revertible")}</option>
            </select>
          }
        />
      </SettingsGroup>
      <SettingsGroup>
        {visible.map(({ id, time, revert }) => {
          let control: React.JSX.Element | undefined;
          if (reverted.includes(id)) {
            control = <Tag tone="neutral">{t("workspaceSettings.reverted")}</Tag>;
          } else if (revert) {
            control = (
              <CapsuleButton
                onClick={() => {
                  setReverted((previous) => [...previous, id]);
                }}
              >
                {t("workspaceSettings.revert")}
              </CapsuleButton>
            );
          }
          return (
            <SettingsRow
              key={id}
              label={t(`workspaceSettings.event.${id}`)}
              description={<bdi>{time}</bdi>}
              control={control}
            />
          );
        })}
      </SettingsGroup>
      {error && <InlineAlert tone="Error" title={t("libraryFrames.saveError")} />}
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.exportLog")}
          control={
            <CapsuleButton
              onClick={() => {
                const log = visible
                  .map(({ id, time }) => {
                    const event = t(`workspaceSettings.event.${id}`);
                    return `${time} ${event}`;
                  })
                  .join("\n");
                void desktop.dialog.saveText("settings-activity.txt", log).catch(() => {
                  setError(true);
                });
              }}
            >
              {t("languagesPreview.export")}
            </CapsuleButton>
          }
        />
      </SettingsGroup>
    </>
  );
}

function ConnectionsExample({ onBrowse }: Readonly<{ onBrowse: () => void }>): React.JSX.Element {
  const { t } = useT();
  const [policy, setPolicy] = useState<Record<string, string>>({ lowRisk: "auto" });
  const options = ["off", "ask", "notify", "auto"] as const;
  const modeControl = (label: string, id: string): React.JSX.Element => (
    <select
      aria-label={label}
      value={policy[id] ?? "ask"}
      onChange={(event) => {
        setPolicy({ ...policy, [id]: event.currentTarget.value });
      }}
    >
      {(id === "lowRisk" ? options : options.slice(0, 3)).map((mode) => (
        <option key={mode} value={mode}>
          {t(`mode.${mode}`)}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <SectionHeader label={t("workspaceSettings.toolDefaults")} />
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.lowRisk")}
          control={modeControl(t("workspaceSettings.lowRisk"), "lowRisk")}
        />
        <SettingsRow
          label={t("workspaceSettings.otherTools")}
          control={modeControl(t("workspaceSettings.otherTools"), "otherTools")}
        />
      </SettingsGroup>
      <SectionHeader label={t("workspaceSettings.installed")} />
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.reviewSkill")}
          description={t("workspaceSettings.builtIn")}
        />
        {["GitHub", "Figma"].map((name) => (
          <SettingsRow
            key={name}
            label={name}
            description={t("workspaceSettings.reviewed")}
            control={modeControl(name, name)}
          />
        ))}
      </SettingsGroup>
      <SettingsGroup>
        <SettingsRow
          label={t("workspaceSettings.discover")}
          control={<CapsuleButton onClick={onBrowse}>{t("common.open")}</CapsuleButton>}
        />
        <SettingsRow
          label={t("workspaceSettings.addSource")}
          control={<CapsuleButton onClick={onBrowse}>{t("extensionExamples.add")}</CapsuleButton>}
        />
      </SettingsGroup>
    </>
  );
}
