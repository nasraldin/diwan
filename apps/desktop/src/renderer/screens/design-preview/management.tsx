import {
  CapsuleButton,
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
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const profileRoles = ["planner", "builder", "reviewer", "qa", "releaser", "assistant"] as const;
type ProfileRole = (typeof profileRoles)[number];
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

export function AgentsPreview({
  initialTab = "profiles",
}: Readonly<{ initialTab?: AgentTab }> = {}): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<AgentTab>(initialTab);
  const [role, setRole] = useState<ProfileRole>();
  const [profiles, setProfiles] = useState<Partial<Record<ProfileRole, Profile>>>({});
  const [draft, setDraft] = useState(defaultProfile);
  const [accounts, setAccounts] = useState(["Codex", "Claude", "Gemini"]);
  const [disabledAccounts, setDisabledAccounts] = useState<readonly string[]>([]);
  const [limitedAccounts, setLimitedAccounts] = useState<readonly string[]>(["Claude"]);
  const [auth, setAuth] = useState("subscription");
  const [accountDetails, setAccountDetails] = useState<
    Record<string, { provider: string; auth: string }>
  >({});
  const [provider, setProvider] = useState("Codex");
  const [accountName, setAccountName] = useState("");
  const [add, setAdd] = useState(false);

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.agents")}>
        {tab === "accounts" && (
          <CapsuleButton
            icon="Plus"
            onClick={() => {
              setAdd(true);
            }}
          >
            {t("management.accountAdd")}
          </CapsuleButton>
        )}
      </PreviewHeading>
      <Tabs
        items={agentTabs.map((id) => ({ id, label: t(`management.agents.${id}`) }))}
        selected={tab}
        idPrefix="agents-preview"
        label={t("nav.agents")}
        onSelect={setTab}
      />
      <div className="dw-review-section" role="tabpanel" id={`agents-preview-panel-${tab}`}>
        {tab === "profiles" && (
          <div className="dw-review-card dw-preview-table">
            <table>
              <thead>
                <tr>
                  {(["profiles", "skills", "concurrency", "budget", "scope"] as const).map(
                    (column) => (
                      <th scope="col" key={column}>
                        {t(
                          column === "profiles"
                            ? "management.agents.profiles"
                            : `management.profile.${column}`,
                        )}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {profileRoles.map((id) => {
                  const profile = profiles[id] ?? defaultProfile;
                  return (
                    <tr key={id}>
                      <th scope="row">
                        <CapsuleButton
                          variant="Plain"
                          onClick={() => {
                            setRole(id);
                            setDraft(profile);
                          }}
                        >
                          {t(`management.role.${id}`)}
                        </CapsuleButton>
                      </th>
                      <td>{profile.skills ? t("management.profile.repoSkills") : "—"}</td>
                      <td>
                        <bdi>{profile.concurrency}</bdi>
                      </td>
                      <td>
                        <bdi dir="ltr">${profile.budget}</bdi>
                      </td>
                      <td>{t(`management.profile.${profile.scope}`)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {tab === "accounts" && (
          <PreviewRows
            title={t("management.agents.accounts")}
            rows={accounts.map((title) => ({
              id: title,
              title,
              description: `${accountDetails[title]?.provider ?? title} · ${t(`agentFrames.auth.${accountDetails[title]?.auth ?? "subscription"}`)}`,
              end: (
                <div className="dw-review-actions">
                  <Tag
                    tone={
                      disabledAccounts.includes(title)
                        ? "neutral"
                        : limitedAccounts.includes(title)
                          ? "warning"
                          : "success"
                    }
                  >
                    {t(
                      disabledAccounts.includes(title)
                        ? "agentFrames.disabled"
                        : limitedAccounts.includes(title)
                          ? "agentFrames.limited"
                          : "management.accountConnected",
                    )}
                  </Tag>
                  {limitedAccounts.includes(title) && !disabledAccounts.includes(title) && (
                    <CapsuleButton
                      variant="Plain"
                      onClick={() => {
                        setLimitedAccounts(limitedAccounts.filter((name) => name !== title));
                      }}
                    >
                      {t("management.retry")}
                    </CapsuleButton>
                  )}
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setDisabledAccounts(
                        disabledAccounts.includes(title)
                          ? disabledAccounts.filter((name) => name !== title)
                          : [...disabledAccounts, title],
                      );
                    }}
                  >
                    {t(
                      disabledAccounts.includes(title)
                        ? "agentFrames.enable"
                        : "agentFrames.disable",
                    )}
                  </CapsuleButton>
                </div>
              ),
            }))}
          />
        )}
        {tab === "live" && (
          <PreviewRows
            title={t("management.agents.live")}
            rows={[
              {
                title: <bdi>RUN-132</bdi>,
                description: t("management.liveRun"),
                end: (
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      navigate({ page: "design", screen: "run" });
                    }}
                  >
                    {t("common.open")}
                  </CapsuleButton>
                ),
              },
            ]}
          />
        )}
        {tab === "runners" && (
          <div className="dw-review-card dw-preview-table">
            <table>
              <thead>
                <tr>
                  {["machine", "status", "capabilities", "currentRun", "slots"].map((id) => (
                    <th scope="col" key={id}>
                      {t(`agentFrames.runner.${id}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Studio Mac</th>
                  <td>
                    <Tag tone="success">{t("runner.state.online")}</Tag>
                  </td>
                  <td>
                    <bdi>Codex · Claude · Git</bdi>
                  </td>
                  <td>
                    <CapsuleButton
                      variant="Plain"
                      onClick={() => {
                        navigate({ page: "design", screen: "run" });
                      }}
                    >
                      <bdi>RUN-132</bdi>
                    </CapsuleButton>
                  </td>
                  <td>
                    <bdi>1 / 4</bdi>
                  </td>
                </tr>
                <tr>
                  <th scope="row">MacBook Pro</th>
                  <td>
                    <Tag tone="neutral">{t("runner.state.offline")}</Tag>
                  </td>
                  <td>
                    <bdi>Codex · Git</bdi>
                  </td>
                  <td>—</td>
                  <td>
                    <bdi>0 / 2</bdi>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {(tab === "automations" || tab === "performance") && (
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              navigate({ page: "design", screen: tab });
            }}
          >
            {t(`management.agents.${tab}`)}
          </CapsuleButton>
        )}
      </div>
      {role !== undefined && (
        <SideSheetShell
          open
          title={t(`management.role.${role}`)}
          closeLabel={t("common.close")}
          onClose={() => {
            setRole(undefined);
          }}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              setProfiles({ ...profiles, [role]: draft });
              setRole(undefined);
            }}
          >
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
                {accounts.map((name) => (
                  <option key={name}>{name}</option>
                ))}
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
                  .filter((name) => name !== draft.primary && !draft.fallbacks.includes(name))
                  .map((name) => (
                    <option key={name}>{name}</option>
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
      {add && (
        <SideSheetShell
          open
          title={t("management.accountAdd")}
          closeLabel={t("common.close")}
          onClose={() => {
            setAdd(false);
          }}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const name = accountName.trim();
              if (name && !accounts.includes(name)) {
                setAccounts([...accounts, name]);
                setAccountDetails({ ...accountDetails, [name]: { provider, auth } });
                setAccountName("");
                setAdd(false);
              }
            }}
          >
            <label>
              {t("management.provider")}{" "}
              <select
                value={provider}
                onChange={(event) => {
                  setProvider(event.target.value);
                }}
              >
                <option>Codex</option>
                <option>Claude</option>
                <option>Gemini</option>
              </select>
            </label>
            <label className="dw-select-field">
              <span>{t("agentFrames.authMethod")}</span>
              <select
                value={auth}
                onChange={(event) => {
                  setAuth(event.currentTarget.value);
                }}
              >
                <option value="subscription">{t("agentFrames.auth.subscription")}</option>
                <option value="key">{t("agentFrames.auth.key")}</option>
              </select>
            </label>
            <InlineAlert tone="Info" title={t("designPreview.sample")} />
            <TextField
              required
              label={t("management.accountName")}
              value={accountName}
              onChange={(event) => {
                setAccountName(event.target.value);
              }}
            />
            <CapsuleButton
              type="submit"
              disabled={!accountName.trim() || accounts.includes(accountName.trim())}
            >
              {t("common.save")}
            </CapsuleButton>
          </form>
        </SideSheetShell>
      )}
    </div>
  );
}
