import { WorkspaceName } from "@diwan/contracts";
import {
  CapsuleButton,
  EmptyState,
  GlassIconButton,
  InlineAlert,
  KpiTile,
  ModalShell,
  Tag,
  TextField,
} from "@diwan/ui";
import { useState, type ReactNode } from "react";

import { enrollCommand } from "../overview-setup.js";
import { useT } from "../../i18n.js";
import { navigate, navigateWithinWorkflow, parseRoute } from "../../route.js";
import { PreviewHeading } from "./lifecycle.js";

const workspaces = [
  {
    name: "Work",
    preset: "balanced",
    members: 3,
    projects: 2,
    agents: 3,
    attention: 2,
    spent: 148.2,
    limit: 250,
    runs: 204,
  },
  {
    name: "Home",
    preset: "supervised",
    members: 1,
    projects: 4,
    agents: 2,
    attention: 0,
    spent: 61.75,
    limit: 100,
    runs: 102,
  },
  {
    name: "Experiments",
    preset: "autopilot",
    members: 1,
    projects: 1,
    agents: 0,
    attention: 0,
    spent: 2.45,
    limit: 50,
    runs: 12,
  },
];

const machines = [
  {
    name: "MacBook Pro",
    description: "macOS",
    version: "0.1.0",
    workspaces: "Work · Home · Experiments",
    agents: 3,
    online: true,
  },
  {
    name: "studio-server",
    description: "Linux · 32 GB",
    version: "0.1.0",
    workspaces: "Work",
    agents: 2,
    online: true,
  },
  {
    name: "Mac mini",
    description: "macOS",
    version: "0.0.9",
    workspaces: "Home",
    agents: 0,
    online: false,
  },
];

function DataTable({
  columns,
  label,
  children,
}: Readonly<{
  columns: readonly string[];
  label: string;
  children: ReactNode;
}>): React.JSX.Element {
  return (
    <div className="dw-review-card dw-preview-table dw-app-preview-table">
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function ReviewControls({ children }: Readonly<{ children?: ReactNode }>): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-review-actions dw-app-preview-controls">
      {parseRoute(window.location.hash).page === "design" && (
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            navigate({ page: "design" });
          }}
        >
          {t("designPreview.title")}
        </CapsuleButton>
      )}
      {children}
    </div>
  );
}

export function AppLevelPreview(): React.JSX.Element {
  const { t, intl } = useT();
  const [names, setNames] = useState<string[]>([]);
  const [empty, setEmpty] = useState(false);
  const [paused, setPaused] = useState<ReadonlySet<string>>(new Set(["Experiments"]));
  const [selected, setSelected] = useState<string>();
  const [menu, setMenu] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const data = empty
    ? []
    : [
        ...workspaces,
        ...names.map((name) => ({
          name,
          preset: "balanced",
          members: 1,
          projects: 0,
          agents: 0,
          attention: 0,
          spent: 0,
          limit: 0,
          runs: 0,
        })),
      ];
  const proposed = WorkspaceName.safeParse(draft);
  const existing = [...workspaces.map(({ name }) => name), ...names];
  const availableName =
    proposed.success && existing.every((name) => name.toLowerCase() !== proposed.data.toLowerCase())
      ? proposed.data
      : null;
  const usd = new Intl.NumberFormat(intl, { style: "currency", currency: "USD" });
  const totalAgents = data.reduce(
    (sum, item) => sum + (paused.has(item.name) ? 0 : item.agents),
    0,
  );
  const projects = data.reduce((sum, item) => sum + item.projects, 0);
  const create = () => {
    setDraft("");
    setCreating(true);
  };

  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("nav.workspaces")} body={t("appFrames.workspaceLead")}>
        <CapsuleButton icon="Plus" variant="Prominent" onClick={create}>
          {t("appPreview.newWorkspace")}
        </CapsuleButton>
      </PreviewHeading>
      {data.length === 0 ? (
        <EmptyState
          className="dw-app-preview-empty"
          icon="Inbox"
          title={t("installation.noWorkspaces")}
          body={t("appFrames.emptyLead")}
          action={
            <CapsuleButton variant="Prominent" onClick={create}>
              {t("appPreview.newWorkspace")}
            </CapsuleButton>
          }
        />
      ) : (
        <>
          <div className="dw-preview-kpis">
            <KpiTile
              label={t("nav.workspaces")}
              value={String(data.length)}
              caption={t("appFrames.paused", { count: paused.size })}
            />
            <KpiTile
              label={t("installation.projects")}
              value={String(projects)}
              caption={t("appFrames.recentProjects")}
            />
            <KpiTile
              label={t("installation.running")}
              value={String(totalAgents)}
              caption={t("appFrames.twoMachines")}
            />
            <KpiTile label={t("home.needsYou")} value="2" caption={t("appFrames.inWork")} />
          </div>
          <DataTable
            label={t("nav.workspaces")}
            columns={[
              "installation.workspace",
              "installation.projects",
              "installation.running",
              "home.needsYou",
              "installation.spend",
              "installation.state",
              "installation.actions",
            ].map((key) => t(key))}
          >
            {data.map((item) => {
              const stopped = paused.has(item.name);
              return (
                <tr key={item.name}>
                  <th scope="row">
                    <button
                      type="button"
                      className="dw-app-preview-row-link"
                      onClick={() => {
                        navigateWithinWorkflow("workspace-setup");
                      }}
                    >
                      <bdi>{item.name}</bdi>
                    </button>
                    <div className="dw-type-caption dw-text-secondary">
                      {t(`prefs.autonomy.${item.preset}`)} ·{" "}
                      {item.members > 1
                        ? t("appFrames.members", { count: item.members })
                        : t("appFrames.onlyYou")}
                    </div>
                  </th>
                  <td>
                    <bdi>{item.projects}</bdi>
                  </td>
                  <td>
                    <bdi>{stopped ? 0 : item.agents}</bdi>
                  </td>
                  <td>
                    <bdi>{item.attention}</bdi>
                  </td>
                  <td>
                    <bdi>{usd.format(item.spent)}</bdi>
                  </td>
                  <td>
                    <Tag tone={stopped ? "neutral" : "success"}>
                      {t(stopped ? "workPreview.run.paused" : "installation.active")}
                    </Tag>
                  </td>
                  <td>
                    <div className="dw-app-preview-row-actions">
                      <GlassIconButton
                        icon="More"
                        size="SM"
                        label={t("appFrames.workspaceActions", { workspace: item.name })}
                        aria-expanded={menu === item.name}
                        onClick={() => {
                          setMenu(menu === item.name ? undefined : item.name);
                        }}
                      />
                      {menu === item.name && (
                        <div className="dw-review-card dw-app-preview-menu">
                          <CapsuleButton
                            variant="Plain"
                            onClick={() => {
                              setMenu(undefined);
                              if (stopped)
                                setPaused(
                                  new Set([...paused].filter((name) => name !== item.name)),
                                );
                              else setSelected(item.name);
                            }}
                          >
                            {t(stopped ? "appPreview.resume" : "appPreview.pause")}
                          </CapsuleButton>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
          <p className="dw-type-caption dw-text-secondary">{t("appFrames.switchHint")}</p>
        </>
      )}
      <ReviewControls>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setEmpty(!empty);
          }}
        >
          {t(empty ? "designPreview.reset" : "lifecycle.emptyView")}
        </CapsuleButton>
      </ReviewControls>
      {selected !== undefined && (
        <ModalShell
          open
          size="520"
          className="dw-app-preview-pause"
          title={t("appPreview.pauseTitle", { workspace: selected })}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
          secondaryAction={{
            label: t("common.cancel"),
            onClick: () => {
              setSelected(undefined);
            },
          }}
          primaryAction={{
            label: t("appPreview.pause"),
            onClick: () => {
              setPaused(new Set([...paused, selected]));
              setSelected(undefined);
            },
          }}
        >
          <p>{t("appPreview.pauseBody")}</p>
        </ModalShell>
      )}
      <ModalShell
        open={creating}
        onOpenChange={setCreating}
        title={t("appPreview.newWorkspace")}
        size="358"
        closeLabel={t("common.close")}
      >
        <form
          className="dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            if (availableName === null) return;
            setNames((current) => [...current, availableName]);
            setEmpty(false);
            setCreating(false);
          }}
        >
          <TextField
            required
            label={t("installation.workspace")}
            value={draft}
            onChange={(event) => {
              setDraft(event.currentTarget.value);
            }}
          />
          <CapsuleButton type="submit" disabled={availableName === null}>
            {t("common.save")}
          </CapsuleButton>
        </form>
      </ModalShell>
    </section>
  );
}

export function AppMachinesPreview(): React.JSX.Element {
  const { t } = useT();
  const [adding, setAdding] = useState(false);
  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("shell.machines")} body={t("appFrames.machineLead")}>
        <CapsuleButton
          variant="Prominent"
          icon="Plus"
          onClick={() => {
            setAdding(true);
          }}
        >
          {t("machines.addMachine")}
        </CapsuleButton>
      </PreviewHeading>
      <div className="dw-preview-kpis">
        <KpiTile
          label={t("installation.online")}
          value={t("appFrames.onlineValue")}
          caption={t("appFrames.offlineCaption")}
        />
        <KpiTile
          label={t("installation.running")}
          value="5"
          caption={t("appFrames.capacityCaption")}
        />
        <KpiTile
          label={t("appFrames.environments")}
          value="1"
          caption={t("appFrames.environmentCaption")}
        />
        <KpiTile
          label={t("appFrames.runnerVersion")}
          value="0.1.0"
          caption={t("appFrames.runnerUpdate")}
        />
      </div>
      <DataTable
        label={t("shell.machines")}
        columns={[
          "installation.machine",
          "appFrames.runner",
          "nav.workspaces",
          "nav.agents",
          "installation.lastSeen",
          "installation.state",
        ].map((key) => t(key))}
      >
        {machines.map((machine) => (
          <tr key={machine.name}>
            <th scope="row">
              <bdi>{machine.name}</bdi>
              <div className="dw-type-caption dw-text-secondary">
                <bdi>{machine.description}</bdi>
              </div>
            </th>
            <td>
              <bdi>{machine.version}</bdi>
            </td>
            <td>
              <bdi>{machine.workspaces}</bdi>
            </td>
            <td>
              <bdi>{machine.agents}</bdi>
            </td>
            <td>{t(machine.online ? "lifecycle.discussion.now" : "taskFrames.yesterday")}</td>
            <td>
              <Tag tone={machine.online ? "success" : "neutral"}>
                {t(machine.online ? "runner.state.online" : "runner.state.offline")}
              </Tag>
            </td>
          </tr>
        ))}
      </DataTable>
      <ReviewControls />
      <ModalShell
        open={adding}
        onOpenChange={setAdding}
        title={t("machines.addMachine")}
        subtitle={t("appFrames.joinSubtitle")}
        size="520"
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("common.done"),
          icon: "Check",
          onClick: () => {
            setAdding(false);
          },
        }}
      >
        <TextField
          dir="ltr"
          readOnly
          label={t("appFrames.command")}
          value={enrollCommand("https://diwan.example.com", "dwe_example")}
          helper={t("appFrames.joinHint")}
        />
      </ModalShell>
    </section>
  );
}

export function AppUsagePreview(): React.JSX.Element {
  const { t, intl } = useT();
  const [thresholds, setThresholds] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<string>();
  const [demoLimit, setDemoLimit] = useState(false);
  const usd = new Intl.NumberFormat(intl, { style: "currency", currency: "USD" });
  const data = workspaces.map((item) => ({ ...item, limit: thresholds[item.name] ?? item.limit }));
  const reached = data.find(({ spent, limit }) => limit > 0 && spent >= limit);
  const warning = demoLimit ? data[0] : reached;
  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("nav.usage")} body={t("appFrames.usageLead")}>
        <CapsuleButton
          icon="Sliders"
          onClick={() => {
            setEditing("Work");
          }}
        >
          {t("appPreview.setLimits")}
        </CapsuleButton>
      </PreviewHeading>
      {warning && (
        <InlineAlert
          tone="Error"
          title={t("appFrames.limitTitle", { workspace: warning.name })}
          body={t("appPreview.limitBody")}
          primary={{
            label: t("appPreview.setLimits"),
            onClick: () => {
              setEditing(warning.name);
            },
          }}
        />
      )}
      <div className="dw-preview-kpis">
        <KpiTile
          label={t("installation.spend")}
          value={usd.format(212.4)}
          caption={t("appFrames.totalLimit", {
            limit: usd.format(data.reduce((sum, item) => sum + item.limit, 0)),
          })}
        />
        <KpiTile label={t("usage.kpi.runs")} value="318" caption={t("appFrames.runTrend")} />
        <KpiTile label={t("usage.kpi.tokens")} value="41.2 M" caption={t("appFrames.providers")} />
        <KpiTile label={t("usageFrames.accounts")} value="4" caption={t("appFrames.cooldown")} />
      </div>
      <DataTable
        label={t("appFrames.usageByWorkspace")}
        columns={[
          "installation.workspace",
          "appFrames.spent",
          "appFrames.limit",
          "appFrames.share",
          "usage.kpi.runs",
          "installation.actions",
        ].map((key) => t(key))}
      >
        {data.map((item) => (
          <tr key={item.name}>
            <th scope="row">
              <bdi>{item.name}</bdi>
            </th>
            <td>
              <bdi>{usd.format(item.spent)}</bdi>
            </td>
            <td>
              <bdi>{item.limit > 0 ? usd.format(item.limit) : "—"}</bdi>
            </td>
            <td>
              {item.limit > 0 && (
                <meter
                  className="dw-app-preview-meter"
                  min={0}
                  max={item.limit}
                  value={Math.min(item.limit, item.spent)}
                  aria-label={t("appFrames.share")}
                />
              )}
            </td>
            <td>
              <bdi>{item.runs}</bdi>
            </td>
            <td>
              <GlassIconButton
                icon="More"
                size="SM"
                label={t("appFrames.workspaceActions", { workspace: item.name })}
                onClick={() => {
                  setEditing(item.name);
                }}
              />
            </td>
          </tr>
        ))}
      </DataTable>
      <ReviewControls>
        <CapsuleButton
          variant="Plain"
          aria-pressed={demoLimit}
          onClick={() => {
            setDemoLimit(!demoLimit);
          }}
        >
          {t("appFrames.limitExample")}
        </CapsuleButton>
      </ReviewControls>
      {editing !== undefined && (
        <ModalShell
          open
          onOpenChange={(open) => {
            if (!open) setEditing(undefined);
          }}
          title={t("appPreview.setLimits")}
          subtitle={editing}
          size="358"
          closeLabel={t("common.close")}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              setThresholds({
                ...thresholds,
                [editing]: Number(new FormData(event.currentTarget).get("limit")),
              });
              setDemoLimit(false);
              setEditing(undefined);
            }}
          >
            <TextField
              name="limit"
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={data.find(({ name }) => name === editing)?.limit ?? 0}
              label={t("management.usage.budget")}
            />
            <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
          </form>
        </ModalShell>
      )}
    </section>
  );
}
