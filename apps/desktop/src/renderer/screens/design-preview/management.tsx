import {
  AgentChip,
  Avatar,
  CapsuleButton,
  ModalShell,
  Progress,
  RunRow,
  type AvatarProvider,
  InlineAlert,
  SectionHeader,
  SideSheetShell,
  Tabs,
  Tag,
  TextArea,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { InstallationTable } from "../system.js";
import { PreviewHeading } from "./lifecycle.js";

const agentTabs = [
  "live",
  "profiles",
  "accounts",
  "runners",
  "automations",
  "performance",
] as const;
type AgentTab = (typeof agentTabs)[number];

interface Profile {
  instructions: string;
  concurrency: string;
  budget: string;
  skills: boolean;
  primary: string;
  fallbacks: readonly string[];
  scope: "project" | "workspace";
}

const defaultProfile: Profile = {
  instructions: "",
  concurrency: "2",
  budget: "20",
  skills: true,
  primary: "Codex",
  fallbacks: ["Claude"],
  scope: "project",
};

const initialProfiles = {
  planner: {
    ...defaultProfile,
    primary: "Claude",
    fallbacks: ["Codex"],
    concurrency: "1",
    budget: "5",
    scope: "workspace",
  },
  builder: {
    ...defaultProfile,
    fallbacks: ["Claude", "Gemini"],
    concurrency: "3",
    budget: "25",
    scope: "workspace",
  },
  reviewer: {
    ...defaultProfile,
    primary: "Claude",
    fallbacks: ["Codex"],
    budget: "10",
    scope: "workspace",
  },
  qa: { ...defaultProfile, primary: "Gemini", fallbacks: ["Codex"], budget: "8" },
  security: {
    ...defaultProfile,
    primary: "Claude",
    fallbacks: [],
    concurrency: "1",
    budget: "6",
    scope: "workspace",
  },
  docs: {
    ...defaultProfile,
    primary: "Gemini",
    fallbacks: [],
    concurrency: "1",
    budget: "3",
    scope: "workspace",
  },
} satisfies Record<string, Profile>;

const skillsByRole: Partial<Record<string, number>> = {
  planner: 3,
  builder: 6,
  reviewer: 4,
  qa: 2,
  security: 3,
  docs: 1,
};
const sampleAccounts = [
  {
    id: "Claude",
    name: "Claude Max · personal",
    provider: "Claude",
    auth: "subscription",
    state: "active",
    slots: 2,
    usage: "subscription",
    share: 0.42,
  },
  {
    id: "Codex",
    name: "Codex · ChatGPT Pro",
    provider: "Codex",
    auth: "subscription",
    state: "cooling",
    slots: 2,
    usage: "cooling",
    share: 1,
  },
  {
    id: "Gemini",
    name: "Gemini API",
    provider: "Gemini",
    auth: "key",
    state: "active",
    slots: 4,
    usage: "api",
    share: 0.21,
  },
  {
    id: "OpenCode",
    name: "OpenCode · local",
    provider: "OpenCode",
    auth: "key",
    state: "failed",
    slots: 1,
    usage: "failed",
    share: 0,
  },
  {
    id: "Claude API",
    name: "Claude API · work",
    provider: "Claude",
    auth: "key",
    state: "active",
    disabled: true,
    slots: 0,
    usage: "new",
    share: 0,
  },
] as const;

type Account = Readonly<{
  id: string;
  name: string;
  provider: AvatarProvider;
  auth: "subscription" | "key";
  state: "active" | "cooling" | "failed";
  disabled?: boolean;
  slots: number;
  usage: string;
  share: number;
}>;

const accountTone = {
  active: "success",
  cooling: "warning",
  failed: "danger",
  disabled: "neutral",
} as const satisfies Record<Account["state"] | "disabled", string>;

const newAccount = { auth: "key", provider: "Gemini", storage: "mac" } as const;

function machineStatus(online: boolean, draining: boolean): string {
  if (draining) return "installation.draining";
  return online ? "runner.state.online" : "runner.state.offline";
}

const runs = [
  {
    role: "builder",
    id: "AJR-147",
    title: "referencePreview.refundRules",
    activity: "workPreview.writingTests",
    met: 3,
    total: 5,
    cost: "$0.42",
  },
  {
    role: "builder",
    id: "DW-24",
    title: "agentScenes.telegram",
    activity: "workPreview.readFiles",
    met: 1,
    total: 5,
    cost: "$0.06",
  },
  {
    role: "reviewer",
    id: "AJR-139",
    title: "workPreview.pagination",
    activity: "agentScenes.fixingReview",
    met: 4,
    total: 5,
    cost: "$0.18",
  },
  {
    role: "qa",
    id: "AJR-144",
    title: "referencePreview.guestCheckout",
    activity: "agentScenes.collecting",
    met: 4,
    total: 5,
    cost: "$0.58",
  },
] as const;

const machines = [
  {
    id: "mac",
    system: "macOS 27 · M3 Pro",
    adapters: ["claude 2.1", "codex 0.9", "gemini 1.3"],
    slots: "2 / 4",
    repos: 6,
    online: true,
    heartbeat: "2 s",
  },
  {
    id: "mini",
    system: "macOS 27 · M2",
    adapters: ["claude 2.1", "codex 0.9"],
    slots: "1 / 2",
    repos: 4,
    online: true,
    heartbeat: "4 s",
  },
  {
    id: "build",
    system: "Ubuntu 24.04",
    adapters: ["claude 2.0", "codex 0.8"],
    slots: "0 / 6",
    repos: 9,
    online: false,
    heartbeat: "3 h",
  },
] as const;

function openRun(): void {
  navigateWithinWorkflow("run");
}

export function AgentsPreview({
  initialTab = "live",
}: Readonly<{ initialTab?: AgentTab }> = {}): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<AgentTab>(initialTab);
  const [role, setRole] = useState<string>();
  const [profiles, setProfiles] = useState<Record<string, Profile>>(initialProfiles);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [profileName, setProfileName] = useState("");
  const [draft, setDraft] = useState(defaultProfile);
  const [accounts, setAccounts] = useState<readonly Account[]>(sampleAccounts);
  const [checkedAccount, setCheckedAccount] = useState<string>();
  const [auth, setAuth] = useState<Account["auth"]>(newAccount.auth);
  const [provider, setProvider] = useState<AvatarProvider>(newAccount.provider);
  const [accountName, setAccountName] = useState("");
  const [secretPresent, setSecretPresent] = useState(false);
  const [secretVisible, setSecretVisible] = useState(false);
  const [addStep, setAddStep] = useState(0);
  const [paused, setPaused] = useState<readonly string[]>([]);
  const [draining, setDraining] = useState<readonly string[]>([]);
  const [upgraded, setUpgraded] = useState<readonly string[]>([]);
  const [storage, setStorage] = useState<string>(newAccount.storage);

  const label = (id: string) => profileNames[id] ?? t(`agentScenes.role.${id}`);
  function profileRole(id: string): string {
    if (id === "builder") return t("agentScenes.implementer");
    return t(`agentScenes.role.${profileNames[id] ? "builder" : id}`);
  }
  function toggleRunPause(runId: string): void {
    setPaused((items) =>
      items.includes(runId) ? items.filter((id) => id !== runId) : [...items, runId],
    );
  }
  const providerFor = (id: string): AvatarProvider =>
    accounts.find((item) => item.id === id)?.provider ?? "Codex";
  const accountOptions = accounts.map(({ id, name }) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));
  const resetAccount = () => {
    setAddStep(0);
    setAccountName("");
    setAuth(newAccount.auth);
    setProvider(newAccount.provider);
    setStorage(newAccount.storage);
    setSecretPresent(false);
    setSecretVisible(false);
  };
  const saveAccount = () => {
    const name = accountName.trim();
    if (!name || accounts.some((item) => item.name === name)) return;
    setAccounts([
      ...accounts,
      { id: name, name, provider, auth, state: "active", slots: 1, usage: "new", share: 0 },
    ]);
    resetAccount();
  };

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.agents")}>
        {tab === "profiles" && (
          <CapsuleButton
            variant="Prominent"
            icon="Plus"
            onClick={() => {
              setRole("new");
              setDraft(defaultProfile);
              setProfileName("");
            }}
          >
            {t("agentScenes.createProfile")}
          </CapsuleButton>
        )}
        {tab === "accounts" && (
          <CapsuleButton
            icon="Plus"
            onClick={() => {
              resetAccount();
              setAddStep(1);
            }}
          >
            {t("management.accountAdd")}
          </CapsuleButton>
        )}
      </PreviewHeading>
      <Tabs
        items={agentTabs.map((id) => ({
          id,
          label: t(`management.agents.${id}`),
          ...(id === "live" ? { count: String(runs.length - paused.length) } : {}),
        }))}
        selected={tab}
        idPrefix="agents-preview"
        label={t("nav.agents")}
        onSelect={setTab}
      />
      <div
        className="dw-review-section"
        role="tabpanel"
        id={`agents-preview-panel-${tab}`}
        aria-labelledby={`agents-preview-tab-${tab}`}
      >
        {tab === "profiles" && (
          <InstallationTable
            label={t("management.agents.profiles")}
            columns={[
              t("agentScenes.profile"),
              t("agentScenes.profileRole"),
              t("agentScenes.chain"),
              t("management.profile.skills"),
              t("management.profile.concurrency"),
              t("agentScenes.dailyBudget"),
              t("management.profile.scope"),
            ]}
            rows={Object.entries(profiles).map(([id, profile]) => ({
              id,
              cells: [
                <button
                  key="profile"
                  type="button"
                  className="dw-member-name"
                  onClick={() => {
                    setRole(id);
                    setDraft(profile);
                    setProfileName(profileNames[id] ?? "");
                  }}
                >
                  <AgentChip provider={providerFor(profile.primary)} agentName={label(id)} />
                </button>,
                profileRole(id),
                <fieldset
                  key="chain"
                  className="dw-agent-preview-chain"
                  aria-label={t("agentScenes.chain")}
                >
                  {[profile.primary, ...profile.fallbacks].map((account, index) => (
                    <span key={account} title={account}>
                      {index > 0 && <span aria-hidden="true">›</span>}
                      <Avatar provider={providerFor(account)} size="SM" />
                      <span className="dw-visually-hidden">{account}</span>
                    </span>
                  ))}
                </fieldset>,
                <bdi key="routing">{profile.skills ? (skillsByRole[id] ?? 1) : 0}</bdi>,
                <bdi key="approval">{profile.concurrency}</bdi>,
                <bdi key="limit" dir="ltr">{`$${profile.budget}`}</bdi>,
                profile.scope === "project" ? (
                  <>
                    {t("management.profile.project")} · <bdi>Ajrly</bdi>
                  </>
                ) : (
                  t("management.profile.workspace")
                ),
              ],
            }))}
          />
        )}
        {tab === "accounts" && (
          <div className="dw-installation-table">
            <ul className="dw-agent-preview-accounts">
              {accounts.map((item) => {
                const state = item.disabled === true ? "disabled" : item.state;
                return (
                  <li key={item.id}>
                    <div className="dw-agent-preview-account">
                      <Avatar provider={item.provider} />
                      <div className="dw-agent-preview-meta">
                        <strong>
                          <bdi>{item.name}</bdi>
                        </strong>
                        <Tag>{t(`agentFrames.auth.${item.auth}`)}</Tag>
                      </div>
                    </div>
                    <div>
                      <Tag tone={accountTone[state]}>{t(`agentScenes.account.${state}`)}</Tag>
                    </div>
                    <div className="dw-agent-preview-meta">
                      {(state === "active" || state === "cooling") && (
                        <Progress
                          value={item.share}
                          tone={state === "cooling" ? "Warning" : "Running"}
                        />
                      )}
                      <span>
                        {t(
                          `agentScenes.accountNote.${state === "disabled" ? "disabled" : item.usage}`,
                        )}
                      </span>
                    </div>
                    <span>
                      {state === "disabled" ? "—" : t("agentScenes.slots", { count: item.slots })}
                    </span>
                    <div className="dw-review-actions">
                      <CapsuleButton
                        disabled={state === "disabled"}
                        onClick={() => {
                          setCheckedAccount(item.id);
                        }}
                      >
                        {t("agentScenes.test")}
                      </CapsuleButton>
                      <CapsuleButton
                        variant="Plain"
                        onClick={() => {
                          setCheckedAccount(undefined);
                          setAccounts((all) =>
                            all.map((account) =>
                              account.id === item.id
                                ? { ...account, disabled: account.disabled !== true }
                                : account,
                            ),
                          );
                        }}
                      >
                        {t(state === "disabled" ? "agentFrames.enable" : "agentFrames.disable")}
                      </CapsuleButton>
                    </div>
                    {checkedAccount === item.id && (
                      <InlineAlert
                        tone={state === "failed" ? "Error" : "Info"}
                        title={t(
                          state === "failed"
                            ? "agentScenes.accountNote.failed"
                            : "agentScenes.testDone",
                        )}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {tab === "live" && (
          <>
            {(["builder", "reviewer", "qa"] as const).map((group) => (
              <section className="dw-review-fields" key={group}>
                <div className="dw-review-actions">
                  <strong>{label(group)}</strong>
                  <span className="dw-type-caption dw-text-secondary">
                    {t("agentScenes.runningCount", {
                      count: runs.filter((run) => run.role === group && !paused.includes(run.id))
                        .length,
                    })}
                  </span>
                </div>
                {runs
                  .filter((run) => run.role === group)
                  .map((run) => (
                    <RunRow
                      key={run.id}
                      taskKey={run.id}
                      title={t(run.title)}
                      activity={t(
                        paused.includes(run.id) ? "workPreview.run.paused" : run.activity,
                      )}
                      state={paused.includes(run.id) ? "Paused" : "Running"}
                      agent={
                        <AgentChip
                          provider="Claude"
                          agentName={label(group)}
                          role={t(
                            group === "builder"
                              ? "agentScenes.implementer"
                              : `agentScenes.role.${group}`,
                          )}
                        />
                      }
                      criteria={{ met: run.met, total: run.total }}
                      cost={run.cost}
                      onOpen={openRun}
                      control={{
                        label: t(
                          paused.includes(run.id) ? "run.action.resume" : "run.action.pause",
                        ),
                        onClick: () => {
                          toggleRunPause(run.id);
                        },
                      }}
                    />
                  ))}
              </section>
            ))}
            <section className="dw-review-fields">
              <strong>{t("agentScenes.idle")}</strong>
              <div className="dw-preview-metrics">
                {(["planner", "security", "docs", "architect"] as const).map((id) => (
                  <div className="dw-review-card dw-agent-preview-meta" key={id}>
                    <AgentChip
                      provider={id === "docs" ? "Gemini" : "Claude"}
                      agentName={label(id)}
                    />
                    <span>{t(`agentScenes.last.${id}`)}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === "runners" && (
          <div className="dw-review-section">
            {machines.map((item) => (
              <article className="dw-review-card dw-review-fields" key={item.id}>
                <div className="dw-review-actions dw-preview-split">
                  <div className="dw-review-actions">
                    <div className="dw-agent-preview-meta">
                      <strong>{t(`agentScenes.machine.${item.id}`)}</strong>
                      <bdi dir="ltr">{item.system}</bdi>
                    </div>
                    <Tag tone={item.online ? "success" : "neutral"}>
                      {t(machineStatus(item.online, draining.includes(item.id)))}
                    </Tag>
                  </div>
                  <div className="dw-review-actions">
                    <CapsuleButton
                      disabled={!item.online}
                      onClick={() => {
                        setDraining((all) =>
                          all.includes(item.id)
                            ? all.filter((id) => id !== item.id)
                            : [...all, item.id],
                        );
                      }}
                    >
                      {t(draining.includes(item.id) ? "run.action.resume" : "agentScenes.drain")}
                    </CapsuleButton>
                    <CapsuleButton
                      disabled={!item.online || upgraded.includes(item.id)}
                      onClick={() => {
                        setUpgraded([...upgraded, item.id]);
                      }}
                    >
                      {t(
                        upgraded.includes(item.id) ? "agentScenes.updated" : "agentScenes.upgrade",
                      )}
                    </CapsuleButton>
                  </div>
                </div>
                <div className="dw-review-actions dw-type-caption dw-text-secondary">
                  {item.adapters.map((adapter) => (
                    <Tag key={adapter} mono>
                      {adapter}
                    </Tag>
                  ))}
                  <bdi dir="ltr">{item.slots}</bdi>
                  <span>{t("agentScenes.availableRepos", { count: item.repos })}</span>
                  <span data-stale={!item.online || undefined}>
                    {t("agentScenes.heartbeat", { age: item.heartbeat })}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
        {(tab === "automations" || tab === "performance") && (
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              navigateWithinWorkflow(tab);
            }}
          >
            {t(`management.agents.${tab}`)}
          </CapsuleButton>
        )}
      </div>
      {role !== undefined && (
        <SideSheetShell
          open
          title={role === "new" ? t("agentScenes.createProfile") : label(role)}
          closeLabel={t("common.close")}
          onClose={() => {
            setRole(undefined);
          }}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              if (role === "new") {
                const name = profileName.trim();
                if (!name || Object.values(profileNames).includes(name)) return;
                const id = `custom-${String(Object.keys(profileNames).length + 1)}`;
                setProfiles({ ...profiles, [id]: draft });
                setProfileNames({ ...profileNames, [id]: name });
              } else {
                setProfiles({ ...profiles, [role]: draft });
              }
              setRole(undefined);
            }}
          >
            {role === "new" && (
              <TextField
                label={t("agentScenes.profileName")}
                value={profileName}
                required
                onChange={(event) => {
                  setProfileName(event.currentTarget.value);
                }}
              />
            )}
            <TextArea
              label={t("management.profile.instructions")}
              rows={4}
              value={draft.instructions}
              onChange={(event) => {
                setDraft({ ...draft, instructions: event.target.value });
              }}
            />
            <Toggle
              label={t("management.profile.repoSkills")}
              checked={draft.skills}
              onChange={(skills) => {
                setDraft({ ...draft, skills });
              }}
            />
            <div className="dw-review-field-pair">
              <TextField
                label={t("management.profile.concurrency")}
                type="number"
                min="1"
                max="24"
                required
                value={draft.concurrency}
                onChange={(event) => {
                  setDraft({ ...draft, concurrency: event.target.value });
                }}
              />
              <TextField
                label={t("management.profile.budget")}
                type="number"
                min="0"
                required
                value={draft.budget}
                onChange={(event) => {
                  setDraft({ ...draft, budget: event.target.value });
                }}
              />
            </div>
            <label>
              {t("management.profile.primary")}{" "}
              <select
                value={draft.primary}
                onChange={(event) => {
                  const primary = event.target.value;
                  setDraft({
                    ...draft,
                    primary,
                    fallbacks: draft.fallbacks.filter((name) => name !== primary),
                  });
                }}
              >
                {accountOptions}
              </select>
            </label>
            <SectionHeader label={t("agentFrames.fallbacks")} />
            {draft.fallbacks.map((name, index) => (
              <div className="dw-review-actions" key={name}>
                <bdi>
                  {String(index + 1)}. {name}
                </bdi>
                <CapsuleButton
                  variant="Plain"
                  disabled={index === 0}
                  onClick={() => {
                    const fallbacks = [...draft.fallbacks];
                    fallbacks.splice(index, 1);
                    fallbacks.splice(index - 1, 0, name);
                    setDraft({ ...draft, fallbacks });
                  }}
                >
                  {t("agentFrames.moveEarlier")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setDraft({
                      ...draft,
                      fallbacks: draft.fallbacks.filter((item) => item !== name),
                    });
                  }}
                >
                  {t("agentFrames.remove")}
                </CapsuleButton>
              </div>
            ))}
            <label className="dw-select-field">
              <span>{t("agentFrames.addFallback")}</span>
              <select
                value=""
                onChange={(event) => {
                  if (event.currentTarget.value !== "")
                    setDraft({
                      ...draft,
                      fallbacks: [...draft.fallbacks, event.currentTarget.value],
                    });
                }}
              >
                <option value="">{t("agentFrames.selectAccount")}</option>
                {accounts
                  .filter(({ id }) => id !== draft.primary && !draft.fallbacks.includes(id))
                  .map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t("management.profile.scope")}{" "}
              <select
                value={draft.scope}
                onChange={(event) => {
                  setDraft({
                    ...draft,
                    scope: event.target.value === "project" ? "project" : "workspace",
                  });
                }}
              >
                <option value="project">{t("management.profile.project")}</option>
                <option value="workspace">{t("management.profile.workspace")}</option>
              </select>
            </label>
            <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
          </form>
        </SideSheetShell>
      )}
      <ModalShell
        open={addStep > 0}
        title={t("management.accountAdd")}
        subtitle={t("wizard.stepOf", { current: addStep, total: 3 })}
        closeLabel={t("common.close")}
        onOpenChange={(open) => {
          if (!open) resetAccount();
        }}
        secondaryAction={{
          label: t(addStep > 1 ? "common.back" : "common.cancel"),
          onClick: () => {
            if (addStep <= 1) resetAccount();
            else {
              setAddStep(addStep - 1);
              setSecretPresent(false);
              setSecretVisible(false);
            }
          },
        }}
        primaryAction={{
          label: t(addStep === 3 ? "agentScenes.saveAccount" : "common.continue"),
          disabled:
            addStep === 2
              ? !accountName.trim() || accounts.some((item) => item.name === accountName.trim())
              : addStep === 3 && auth === "key" && !secretPresent,
          onClick: () => {
            if (addStep === 3) saveAccount();
            else setAddStep(addStep + 1);
          },
        }}
      >
        <div className="dw-review-fields">
          {addStep > 0 && (
            <label className="dw-select-field">
              <span>{t("management.provider")}</span>
              <select
                aria-label={t("management.provider")}
                value={provider}
                disabled={addStep > 1}
                onChange={(event) => {
                  const next = (["Codex", "Claude", "Gemini", "OpenCode"] as const).find(
                    (item) => item === event.currentTarget.value,
                  );
                  if (next) setProvider(next);
                }}
              >
                <option>Codex</option>
                <option>Claude</option>
                <option>Gemini</option>
                <option>OpenCode</option>
              </select>
            </label>
          )}
          {addStep === 2 && (
            <>
              <label className="dw-select-field">
                <span>{t("agentFrames.authMethod")}</span>
                <select
                  aria-label={t("agentFrames.authMethod")}
                  value={auth}
                  onChange={(event) => {
                    setAuth(event.currentTarget.value === "key" ? "key" : "subscription");
                  }}
                >
                  <option value="subscription">{t("agentFrames.auth.subscription")}</option>
                  <option value="key">{t("agentFrames.auth.key")}</option>
                </select>
              </label>
              <TextField
                label={t("management.accountName")}
                value={accountName}
                onChange={(event) => {
                  setAccountName(event.currentTarget.value);
                }}
              />
            </>
          )}
          {addStep === 3 && (
            <>
              {auth === "key" ? (
                <TextField
                  label={t("agentFrames.auth.key")}
                  type={secretVisible ? "text" : "password"}
                  autoComplete="off"
                  dir="ltr"
                  helper={t("agentScenes.sampleKey")}
                  onChange={(event) => {
                    setSecretPresent(Boolean(event.currentTarget.value.trim()));
                  }}
                  trailing={
                    <CapsuleButton
                      variant="Plain"
                      onClick={() => {
                        setSecretVisible(!secretVisible);
                      }}
                    >
                      {t(secretVisible ? "agentScenes.hide" : "agentScenes.show")}
                    </CapsuleButton>
                  }
                />
              ) : (
                <InlineAlert tone="Info" title={t("agentScenes.sampleSubscription")} />
              )}
              <label className="dw-select-field">
                <span>{t("agentScenes.storage")}</span>
                <select
                  aria-label={t("agentScenes.storage")}
                  value={storage}
                  onChange={(event) => {
                    setStorage(event.currentTarget.value);
                  }}
                >
                  <option value="mac">{t("agentScenes.machine.mac")}</option>
                  <option value="mini">{t("agentScenes.machine.mini")}</option>
                </select>
              </label>
            </>
          )}
        </div>
      </ModalShell>
    </div>
  );
}
