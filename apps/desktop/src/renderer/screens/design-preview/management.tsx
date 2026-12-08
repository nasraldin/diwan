import {
  ActivityHeatmap,
  BarChart,
  BudgetMeter,
  CapsuleButton,
  DonutChart,
  EmptyState,
  InlineAlert,
  KpiTile,
  LibraryItem,
  SideSheetShell,
  Tabs,
  TextField,
  Toggle,
  type ChartState,
  type IconName,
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
  scope: "project" | "workspace";
}

const defaultProfile: Profile = {
  instructions: "",
  concurrency: "2",
  budget: "20",
  skills: true,
  primary: "Codex",
  scope: "project",
};

export function AgentsPreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<AgentTab>("profiles");
  const [role, setRole] = useState<ProfileRole>();
  const [profiles, setProfiles] = useState<Partial<Record<ProfileRole, Profile>>>({});
  const [draft, setDraft] = useState(defaultProfile);
  const [accounts, setAccounts] = useState(["Codex", "Claude"]);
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
              description: t("management.accountConnected"),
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
          <PreviewRows
            title={t("management.agents.runners")}
            rows={[
              { title: "Studio Mac", description: t("runner.state.online") },
              { title: "MacBook Pro", description: t("runner.state.offline") },
            ]}
          />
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
            <label>
              {t("management.profile.instructions")}
              <textarea
                rows={4}
                value={draft.instructions}
                onChange={(event) => {
                  setDraft({ ...draft, instructions: event.target.value });
                }}
              />
            </label>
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
                  setDraft({ ...draft, primary: event.target.value });
                }}
              >
                {accounts.map((name) => (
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
const activity = Array.from({ length: 13 }, (_, week) =>
  Array.from({ length: 7 }, (_, day) => ({
    level: ([0, 1, 2, 3, 4] as const)[(week * 3 + day * 2) % 5] ?? 0,
  })),
);

export function UsagePreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<UsageTab>("overview");
  const [period, setPeriod] = useState(7);
  const [state, setState] = useState<ChartState>("ready");
  const [display, setDisplay] = useState<"daily" | "cumulative" | "table">("daily");
  const [limit, setLimit] = useState(150);
  const [edit, setEdit] = useState(false);
  const samples =
    period === 30
      ? [...charges, ...charges, ...charges, ...charges.slice(0, 2)]
      : charges.slice(-period);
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
                  value={state === "zero" ? "0" : "41.2M"}
                />
                <KpiTile
                  label={t("usage.kpi.runs")}
                  value={state === "zero" ? "0" : String(samples.length * 6)}
                />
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
        {tab === "activity" && (
          <ActivityHeatmap
            {...frame}
            title={t("management.usage.activity")}
            weeks={
              state === "zero" ? activity.map((week) => week.map(() => ({ level: 0 }))) : activity
            }
            lessLabel={t("management.usage.less")}
            moreLabel={t("management.usage.more")}
          />
        )}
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

const libraryTabs = ["all", "docs", "images", "exports", "favourites", "skills"] as const;
type LibraryTab = (typeof libraryTabs)[number];
const libraryItems = [
  { name: "refund-rules.md", kind: "docs", icon: "File Code", origin: "AJR-147", size: "4.2 KB" },
  {
    name: "checkout-flow.png",
    kind: "images",
    icon: "File Code",
    origin: "AJR-120",
    size: "128 KB",
  },
  {
    name: "AJR-147 run.html",
    kind: "exports",
    icon: "File Code",
    origin: "RUN-132",
    size: "38 KB",
  },
  {
    name: "release-checklist.md",
    kind: "docs",
    icon: "File Code",
    origin: "AJR-191",
    size: "6.1 KB",
  },
] as const satisfies readonly {
  name: string;
  kind: LibraryTab;
  icon: IconName;
  origin: string;
  size: string;
}[];
type LibrarySample = (typeof libraryItems)[number];

export function LibraryPreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<LibraryTab>("all");
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(true);
  const [favourites, setFavourites] = useState<ReadonlySet<string>>(new Set(["refund-rules.md"]));
  const [active, setActive] = useState<LibrarySample>();
  const [menu, setMenu] = useState<LibrarySample>();
  const visible = libraryItems.filter(
    ({ name, kind }) =>
      (tab === "all" || tab === kind || (tab === "favourites" && favourites.has(name))) &&
      name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function toggleFavourite(name: string): void {
    const next = new Set(favourites);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setFavourites(next);
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.library")}>
        <TextField
          type="search"
          label={t("management.library.search")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setGrid(!grid);
          }}
        >
          {t(grid ? "management.library.list" : "management.library.grid")}
        </CapsuleButton>
      </PreviewHeading>
      <Tabs
        items={libraryTabs.map((id) => ({ id, label: t(`management.library.${id}`) }))}
        selected={tab}
        onSelect={setTab}
        idPrefix="library-preview"
        label={t("nav.library")}
      />
      <div role="tabpanel" id={`library-preview-panel-${tab}`} className="dw-review-section">
        {tab === "skills" ? (
          <PreviewRows
            title={t("library.tab.skills")}
            rows={[
              {
                title: t("library.builtInEnAr"),
                description: t("library.builtInEnArDesc"),
                end: (
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      navigate({ page: "design", screen: "languages" });
                    }}
                  >
                    {t("common.open")}
                  </CapsuleButton>
                ),
              },
            ]}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon="File Code"
            title={t("management.library.noMatch")}
            body={t("management.library.noMatchBody")}
          />
        ) : grid ? (
          <div className="dw-preview-library-grid">
            {visible.map((sample) => (
              <LibraryItem
                key={sample.name}
                name={sample.name}
                details={`${sample.origin} · ${sample.size}`}
                icon={sample.icon}
                favourite={favourites.has(sample.name)}
                onOpen={() => {
                  setActive(sample);
                }}
                onMore={() => {
                  setMenu(sample);
                }}
                moreLabel={t("management.library.itemMenu")}
              />
            ))}
          </div>
        ) : (
          <PreviewRows
            title={t("library.artifactsSection")}
            rows={visible.map((sample) => ({
              id: sample.name,
              title: <bdi>{sample.name}</bdi>,
              description: <bdi>{sample.size}</bdi>,
              end: (
                <div className="dw-review-actions">
                  <CapsuleButton
                    variant="Plain"
                    onClick={() => {
                      setActive(sample);
                    }}
                  >
                    {t("common.open")}
                  </CapsuleButton>
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setMenu(sample);
                    }}
                  >
                    {t("management.library.itemMenu")}
                  </CapsuleButton>
                </div>
              ),
            }))}
          />
        )}
      </div>
      {menu !== undefined && (
        <SideSheetShell
          open
          title={menu.name}
          closeLabel={t("common.close")}
          onClose={() => {
            setMenu(undefined);
          }}
        >
          <div className="dw-review-actions">
            <CapsuleButton
              onClick={() => {
                setActive(menu);
                setMenu(undefined);
              }}
            >
              {t("common.open")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                toggleFavourite(menu.name);
                setMenu(undefined);
              }}
            >
              {t(
                favourites.has(menu.name)
                  ? "management.library.unfavourite"
                  : "management.library.favourite",
              )}
            </CapsuleButton>
          </div>
        </SideSheetShell>
      )}
      {active !== undefined && (
        <SideSheetShell
          open
          title={active.name}
          closeLabel={t("common.close")}
          onClose={() => {
            setActive(undefined);
          }}
        >
          <div className="dw-review-section">
            <div className="dw-review-actions">
              <bdi className="dw-mono">{active.origin}</bdi>
              <bdi className="dw-mono">{active.size}</bdi>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  toggleFavourite(active.name);
                }}
              >
                {t(
                  favourites.has(active.name)
                    ? "management.library.unfavourite"
                    : "management.library.favourite",
                )}
              </CapsuleButton>
            </div>
            {active.kind === "docs" ? (
              <article className="dw-review-card dw-review-section">
                <h2>
                  {t(
                    active.name === "refund-rules.md"
                      ? "management.library.refunds"
                      : "management.library.release",
                  )}
                </h2>
                <p>
                  {t(
                    active.name === "refund-rules.md"
                      ? "management.library.refundBody"
                      : "management.library.releaseBody",
                  )}
                </p>
              </article>
            ) : active.kind === "images" ? (
              <div className="dw-review-card dw-review-section">
                <h2>{t("management.library.checkout")}</h2>
                <ol className="dw-checkout-flow">
                  {(["order", "payment", "receipt"] as const).map((id) => (
                    <li key={id}>{t(`management.library.checkout.${id}`)}</li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="dw-review-card dw-review-section">
                <h2>{t("workPreview.exportTitle")}</h2>
                <p>{t("management.library.exportBody")}</p>
                <CapsuleButton
                  onClick={() => {
                    navigate({ page: "design", screen: "run" });
                  }}
                >
                  {t("workPreview.runTitle")}
                </CapsuleButton>
              </div>
            )}
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}
