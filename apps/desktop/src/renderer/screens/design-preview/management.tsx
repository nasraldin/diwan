import {
  BarChart,
  BudgetMeter,
  CapsuleButton,
  DonutChart,
  InlineAlert,
  KpiTile,
  SectionHeader,
  SideSheetShell,
  Tabs,
  Tag,
  TextArea,
  TextField,
  Toggle,
  type ChartState,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";
import { UsageActivity } from "./usage-activity.js";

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

const chartStates = [
  "ready",
  "zero",
  "empty",
  "loading",
  "error",
  "unavailable",
] satisfies readonly ChartState[];
const periods = [1, 7, 30];
const charges = [12.2, 7.9, 17.13, 10.4, 19.34, 16.8, 18.4] as const;
const usageTabs = ["overview", "breakdown", "budget", "activity"] as const;
type UsageTab = (typeof usageTabs)[number];
export function UsagePreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<UsageTab>("overview");
  const [period, setPeriod] = useState(7);
  const [projectOnly, setProjectOnly] = useState(false);
  const [state, setState] = useState<ChartState>("ready");
  const [display, setDisplay] = useState<"daily" | "cumulative" | "table">("daily");
  const [limit, setLimit] = useState(150);
  const [edit, setEdit] = useState(false);
  const source =
    period === 30
      ? [...charges, ...charges, ...charges, ...charges, ...charges.slice(0, 2)]
      : charges.slice(-period);
  const samples = projectOnly ? source.map((charge) => Math.round(charge * 60) / 100) : source;
  const data = samples.map((charge, index) => {
    const amount = state === "zero" ? 0 : charge;
    return {
      label: String(index + 1),
      segments: [{ series: 1 as const, value: amount }],
      displayValue: `$${amount.toFixed(2)}`,
    };
  });
  const total = state === "zero" ? 0 : samples.reduce((sum, value) => sum + value, 0);
  const frame = {
    state,
    emptyTitle: t("usage.empty.title"),
    emptyBody: t("usage.empty.body"),
    errorTitle: t("usage.error.title"),
    unavailableMessage: t("usage.multiDayUnavailableBody"),
    retryLabel: t("management.retry"),
    onRetry: () => {
      setState("ready");
    },
  };

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.usage")}>
        <label className="dw-select-field">
          <span>{t("usageFrames.scope")}</span>
          <select
            value={projectOnly ? "project" : "workspace"}
            onChange={(event) => {
              setProjectOnly(event.target.value === "project");
            }}
          >
            <option value="workspace">{t("usageFrames.workspace")}</option>
            <option value="project">{t("projectFrames.workspaceName")}</option>
          </select>
        </label>
        <label>
          {t("usage.periodGroup")}{" "}
          <select
            value={period}
            onChange={(event) => {
              setPeriod(Number(event.target.value));
            }}
          >
            {periods.map((days) => (
              <option key={days} value={days}>
                {t(`management.usage.period${String(days)}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value as ChartState);
            }}
          >
            {chartStates.map((id) => (
              <option key={id} value={id}>
                {t(`management.usage.state.${id}`)}
              </option>
            ))}
          </select>
        </label>
      </PreviewHeading>
      <Tabs
        items={usageTabs.map((id) => ({ id, label: t(`management.usage.${id}`) }))}
        selected={tab}
        onSelect={setTab}
        idPrefix="usage-preview"
        label={t("nav.usage")}
      />
      <div className="dw-review-section" role="tabpanel" id={`usage-preview-panel-${tab}`}>
        {tab === "overview" && (
          <>
            {(state === "ready" || state === "zero") && (
              <div className="dw-preview-kpis">
                <KpiTile label={t("management.usage.cost")} value={`$${total.toFixed(2)}`} />
                <KpiTile
                  label={t("management.usage.tokens")}
                  value={state === "zero" ? "0" : `${(total * 0.404).toFixed(1)}M`}
                />
                <KpiTile
                  label={t("usage.kpi.runs")}
                  value={state === "zero" ? "0" : String(samples.length * (projectOnly ? 4 : 6))}
                />
                <KpiTile label={t("usageFrames.cache")} value={state === "zero" ? "0%" : "64%"} />
                <KpiTile label={t("usageFrames.accounts")} value={state === "zero" ? "0" : "2"} />
              </div>
            )}
            <div className="dw-review-actions">
              {(["daily", "cumulative", "table"] as const).map((id) => (
                <CapsuleButton
                  key={id}
                  variant={display === id ? "Prominent" : "Glass"}
                  onClick={() => {
                    setDisplay(id);
                  }}
                >
                  {t(`management.usage.${id}`)}
                </CapsuleButton>
              ))}
            </div>
            {display === "table" && (state === "ready" || state === "zero") ? (
              <PreviewRows
                title={t("management.usage.daily")}
                rows={data.map(({ label, displayValue }) => ({
                  id: label,
                  title: t("management.usage.day", { day: label }),
                  end: <bdi>{displayValue}</bdi>,
                }))}
              />
            ) : (
              <BarChart
                {...frame}
                title={t(
                  display === "cumulative"
                    ? "management.usage.cumulative"
                    : "management.usage.daily",
                )}
                data={
                  display === "cumulative"
                    ? data.map((datum, index) => {
                        const value =
                          state === "zero"
                            ? 0
                            : samples.slice(0, index + 1).reduce((sum, charge) => sum + charge, 0);
                        return {
                          ...datum,
                          segments: [{ series: 1, value }],
                          displayValue: `$${value.toFixed(2)}`,
                        };
                      })
                    : data
                }
              />
            )}
          </>
        )}
        {tab === "breakdown" && (
          <div className="dw-review-two-columns">
            <DonutChart
              {...frame}
              title={t("usage.chart.mix")}
              centerValue={`$${total.toFixed(2)}`}
              segments={[
                { series: 1, value: total * 0.62, label: "Codex" },
                { series: 2, value: total * 0.38, label: "Claude" },
              ]}
              series={[
                { key: "codex", label: "Codex", colorToken: 1 },
                { key: "claude", label: "Claude", colorToken: 2 },
              ]}
            />
            <BarChart
              {...frame}
              title={t("usageFrames.byRole")}
              data={(["builder", "planner", "reviewer"] as const).map((role, index) => {
                const value = total * ([0.6, 0.25, 0.15][index] ?? 0);
                return {
                  label: t(`taskFrames.role.${role}`),
                  segments: [{ series: 1, value }],
                  displayValue: `$${value.toFixed(2)}`,
                };
              })}
            />
          </div>
        )}
        {tab === "budget" && (
          <div className="dw-review-card dw-review-section">
            <BudgetMeter
              title={t("management.usage.budget")}
              percent={limit === 0 ? 0 : (total / limit) * 100}
              consumedAndLimit={`$${total.toFixed(2)} / $${String(limit)}`}
            />
            {limit > 0 && total > limit && (
              <InlineAlert tone="Warning" title={t("management.usage.exceeded")} />
            )}
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setEdit(true);
              }}
            >
              {t("management.usage.editBudget")}
            </CapsuleButton>
          </div>
        )}
        {tab === "activity" && <UsageActivity frame={frame} />}
      </div>
      {edit && (
        <SideSheetShell
          open
          title={t("management.usage.editBudget")}
          onClose={() => {
            setEdit(false);
          }}
          closeLabel={t("common.close")}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const nextLimit = new FormData(event.currentTarget).get("budget");
              setLimit(Math.max(0, Number(nextLimit)));
              setEdit(false);
            }}
          >
            <TextField
              label={t("management.usage.budget")}
              type="number"
              min="0"
              name="budget"
              defaultValue={limit}
              required
            />
            <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
          </form>
        </SideSheetShell>
      )}
    </div>
  );
}
