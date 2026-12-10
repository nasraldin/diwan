import { type Health, type Runner, WorkspaceName } from "@diwan/contracts";
import {
  CapsuleButton,
  EmptyState,
  InlineAlert,
  KeyValueRow,
  KpiTile,
  LicenceCard,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  StatusBadge,
  Tabs,
  Tag,
  TextField,
} from "@diwan/ui";
import { type ReactNode, type SyntheticEvent, useCallback, useEffect, useState } from "react";

import type { ConnectionState, ControlPlaneStatus } from "../../main/api.js";
import { api, problemKey, useConnection } from "../api.js";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { navigate } from "../route.js";
import { useShell } from "../shell/shell-context.js";
import { useUiPrefs } from "../ui-prefs.js";
import { AddMachineDialog } from "./add-machine-dialog.js";
import { lastSeen } from "./overview-setup.js";

import "./system.css";

type SystemTab = "processes" | "resources" | "licences" | "modules";
type InstallationPage = "workspaces" | "machines" | "members";

interface TableRow {
  id: string;
  cells: ReactNode[];
}

export function InstallationTable({
  label,
  columns,
  rows,
}: Readonly<{
  label: string;
  columns: readonly string[];
  rows: readonly TableRow[];
}>): React.JSX.Element {
  return (
    <div className="dw-installation-table">
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr key={id}>
              {cells.map((cell, index) =>
                index === 0 ? (
                  <th key={columns[index]} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={columns[index]}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InstallationHeading({
  title,
  description,
  action,
}: Readonly<{ title: string; description: string; action?: ReactNode }>): React.JSX.Element {
  return (
    <header className="dw-installation-heading">
      <div className="dw-heading">
        <h1 className="dw-title-xl">{title}</h1>
        <p className="dw-subtitle">{description}</p>
      </div>
      {action}
    </header>
  );
}

function useConnectionPlace(): ConnectionState | null {
  const [place, setPlace] = useState<ConnectionState | null>(null);
  useEffect(() => {
    let active = true;
    void desktop.connection.get().then(
      (value) => {
        if (active) setPlace(value);
      },
      () => {
        if (active) setPlace(null);
      },
    );
    const unsubscribe = desktop.connection.onChange((value) => {
      setPlace(value);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return place;
}

export function SystemScreen(): React.JSX.Element {
  const { t } = useT();
  const { runners, liveRunCount } = useShell();
  const connection = useConnection();
  const place = useConnectionPlace();
  const [tab, setTab] = useState<SystemTab>("processes");
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<ControlPlaneStatus | null>(null);

  const loadHealth = useCallback(() => {
    setError(null);
    void api.getHealth().then(setHealth, (error_: unknown) => {
      setError(problemKey(error_));
    });
  }, []);

  useEffect(loadHealth, [loadHealth]);

  useEffect(() => {
    if (place?.kind !== "this_mac") return;
    let active = true;
    void desktop.controlPlane.getStatus().then(
      (value) => {
        if (active) setStatus(value);
      },
      () => {
        if (active) setStatus(null);
      },
    );
    const unsubscribe = desktop.controlPlane.onStatus(setStatus);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [place?.kind]);

  const components = place?.kind === "this_mac" ? (status?.components ?? []) : [];
  const onlineRunners = runners.filter((runner) => runner.state === "online");
  const capacity = onlineRunners.reduce((total, runner) => total + runner.maxConcurrency, 0);
  const missing = t("installation.unavailable");
  const edition = (
    <LicenceCard
      name={t("system.communityEdition")}
      edition="Apache-2.0"
      status={t("prefs.security.enabled")}
      ends={t("system.perpetual")}
      unlocks={t("system.communityUnlocks")}
    />
  );

  return (
    <section className="dw-installation-page">
      <InstallationHeading title={t("nav.system")} description={t("installation.systemLead")} />
      <div className="dw-row-gap-8">
        <CapsuleButton
          variant="Glass"
          icon="Server"
          onClick={() => {
            navigate({ page: "workflow", screen: "system-controls", section: tab });
          }}
        >
          {t("desktopWorkflow.controls")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          icon="More"
          onClick={() => {
            navigate({ page: "workflow", screen: "service", section: "tray" });
          }}
        >
          {t("desktopWorkflow.tray")}
        </CapsuleButton>
      </div>
      <Tabs
        idPrefix="system"
        label={t("nav.system")}
        selected={tab}
        onSelect={setTab}
        items={[
          { id: "processes", label: t("installation.processes"), icon: "Activity" },
          { id: "resources", label: t("installation.resources"), icon: "Laptop" },
          { id: "licences", label: t("system.tab.licences"), icon: "Shield" },
          { id: "modules", label: t("installation.modules"), icon: "Package" },
        ]}
      />
      <div
        className="dw-installation-page"
        id={`system-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`system-tab-${tab}`}
      >
        {tab === "processes" && (
          <>
            <div className="dw-installation-metrics">
              <KpiTile
                label={t("nav.system")}
                value={connection.connected ? t("system.connected") : t("system.offline")}
              />
              <KpiTile label={t("installation.running")} value={String(liveRunCount)} />
              <KpiTile label={t("installation.cpu")} value="—" caption={missing} />
              <KpiTile label={t("installation.memory")} value="—" caption={missing} />
            </div>
            <SectionHeader
              label={t("installation.processes")}
              action={{ label: t("controlPlane.action.retry"), onClick: loadHealth }}
            />
            {error !== null && <InlineAlert tone="Error" title={t(error)} />}
            <InstallationTable
              label={t("installation.processes")}
              columns={[
                t("installation.name"),
                t("installation.version"),
                t("installation.state"),
                t("installation.cpu"),
                t("installation.memory"),
                t("installation.uptime"),
              ]}
              rows={[
                {
                  id: "node",
                  cells: [
                    t("system.apiStatus"),
                    <bdi key="version">{health?.version ?? "—"}</bdi>,
                    <Tag key="state" tone={connection.connected ? "success" : "neutral"}>
                      {t(connection.connected ? "system.connected" : "system.offline")}
                    </Tag>,
                    "—",
                    "—",
                    "—",
                  ],
                },
                ...components
                  .filter(({ name }) => name !== "server")
                  .map(({ name, state }) => ({
                    id: name,
                    cells: [
                      t(`controlPlane.component.${name}`),
                      "—",
                      <Tag key="state" tone={state === "ready" ? "success" : "neutral"}>
                        {t(`installation.process.${state}`)}
                      </Tag>,
                      "—",
                      "—",
                      "—",
                    ],
                  })),
              ]}
            />
          </>
        )}
        {tab === "resources" && (
          <>
            <div className="dw-installation-metrics">
              <KpiTile label={t("installation.cpu")} value="—" caption={missing} />
              <KpiTile label={t("installation.memory")} value="—" caption={missing} />
              <KpiTile label={t("installation.disk")} value="—" caption={missing} />
              <KpiTile label={t("installation.online")} value={String(onlineRunners.length)} />
            </div>
            <SectionHeader label={t("installation.capacity")} />
            <SettingsGroup>
              <KeyValueRow label={t("installation.slots")} value={String(capacity)} />
              <KeyValueRow label={t("installation.running")} value={String(liveRunCount)} />
            </SettingsGroup>
          </>
        )}
        {tab === "licences" && <div className="dw-installation-metrics">{edition}</div>}
        {tab === "modules" && (
          <EmptyState icon="Package" title={t("installation.modulesEmpty")} body={missing} />
        )}
      </div>
    </section>
  );
}

export function InstallationSettingsScreen(): React.JSX.Element {
  const { t } = useT();
  const { openSettings } = useUiPrefs();
  const place = useConnectionPlace();
  return (
    <section className="dw-installation-page">
      <InstallationHeading
        title={t("nav.settings")}
        description={t("installation.settingsLead")}
        action={
          <CapsuleButton
            onClick={() => {
              openSettings("appearance");
            }}
          >
            {t("prefs.nav.appearance")}
          </CapsuleButton>
        }
      />
      <SectionHeader label={t("nav.system")} />
      <SettingsGroup>
        <KeyValueRow
          label={t("installation.where")}
          value={
            place?.kind === "server"
              ? place.host
              : t(place?.kind === "this_mac" ? "installation.thisMachine" : "common.loading")
          }
        />
        <KeyValueRow label={t("system.communityEdition")} value="Apache-2.0" />
      </SettingsGroup>
    </section>
  );
}

export function InstallationScreen({
  page,
}: Readonly<{ page: InstallationPage }>): React.JSX.Element {
  if (page === "workspaces") return <WorkspacesPage />;
  if (page === "machines") return <MachinesPage />;
  return <MembersPage />;
}

function WorkspacesPage(): React.JSX.Element {
  const { t } = useT();
  const { workspaces, setActiveWorkspaceId, refresh, showToast, liveRunCount, needsYouRuns } =
    useShell();
  const [modal, setModal] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: SyntheticEvent): Promise<void> {
    event.preventDefault();
    const checked = WorkspaceName.safeParse(name);
    if (busy || !checked.success) return;
    setBusy(true);
    setError(null);
    try {
      const created = await api.createWorkspace({
        name: checked.data,
        color: "tile/indigo",
        icon: "Folder",
        defaultPresetId: "balanced",
      });
      setActiveWorkspaceId(created.id);
      setModal(false);
      setName("");
      refresh();
      showToast(t("installation.workspaceCreated"));
    } catch (error_) {
      setError(problemKey(error_));
    } finally {
      setBusy(false);
    }
  }

  const add = (
    <CapsuleButton
      icon="Plus"
      variant="Prominent"
      onClick={() => {
        setError(null);
        setModal(true);
      }}
    >
      {t("workspace.create")}
    </CapsuleButton>
  );

  return (
    <section className="dw-installation-page">
      <InstallationHeading
        title={t("nav.workspaces")}
        description={t("installation.workspacesLead")}
        action={add}
      />
      <div className="dw-installation-metrics">
        <KpiTile label={t("nav.workspaces")} value={String(workspaces.length)} />
        <KpiTile label={t("installation.running")} value={String(liveRunCount)} />
        <KpiTile label={t("status.needs_you")} value={String(needsYouRuns.length)} />
        <KpiTile
          label={t("installation.spend")}
          value="—"
          caption={t("installation.unavailable")}
        />
      </div>
      {workspaces.length === 0 ? (
        <EmptyState
          icon="Folder"
          title={t("installation.noWorkspaces")}
          body={t("installation.noWorkspacesLead")}
          action={add}
        />
      ) : (
        <InstallationTable
          label={t("nav.workspaces")}
          columns={[
            t("installation.workspace"),
            t("installation.projects"),
            t("installation.running"),
            t("status.needs_you"),
            t("installation.spend"),
            t("installation.state"),
          ]}
          rows={workspaces.map((workspace) => ({
            id: workspace.id,
            cells: [
              <button
                key="workspace"
                type="button"
                className="dw-installation-link"
                onClick={() => {
                  setActiveWorkspaceId(workspace.id);
                  navigate({ page: "overview" });
                }}
              >
                <bdi>{workspace.name}</bdi>
              </button>,
              "—",
              "—",
              "—",
              "—",
              <Tag key="state" tone={workspace.archivedAt === null ? "success" : "neutral"}>
                {t(workspace.archivedAt === null ? "installation.active" : "installation.archived")}
              </Tag>,
            ],
          }))}
        />
      )}
      <ModalShell
        open={modal}
        onOpenChange={(open) => {
          if (!busy) setModal(open);
        }}
        title={t("workspace.create")}
        closeLabel={t("common.close")}
      >
        <form className="dw-inline-create-form" onSubmit={(event) => void create(event)}>
          <TextField
            label={t("firstRun.workspace.name")}
            value={name}
            onChange={(event) => {
              setName(event.currentTarget.value);
            }}
            required
          />
          {error && <InlineAlert tone="Error" title={t(error)} />}
          <CapsuleButton
            type="submit"
            variant="Prominent"
            disabled={busy || !WorkspaceName.safeParse(name).success}
          >
            {t(busy ? "common.saving" : "workspace.create")}
          </CapsuleButton>
        </form>
      </ModalShell>
    </section>
  );
}

function MachinesPage(): React.JSX.Element {
  const { t, intl } = useT();
  const { workspaces, runners, runs, refresh, showToast } = useShell();
  const place = useConnectionPlace();
  const [connect, setConnect] = useState(false);
  const [revoke, setRevoke] = useState<Runner | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const serverUrl = place?.kind === "server" ? place.url : null;
  const online = runners.filter((runner) => runner.state === "online");

  async function remove(): Promise<void> {
    if (revoke === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.revokeRunner(revoke.id);
      refresh();
      setRevoke(null);
      showToast(t("installation.machineRemoved"));
    } catch (error_) {
      setError(problemKey(error_));
    } finally {
      setBusy(false);
    }
  }

  const add = (
    <CapsuleButton
      icon="Plus"
      variant="Prominent"
      onClick={() => {
        setConnect(true);
      }}
    >
      {t("machines.addMachine")}
    </CapsuleButton>
  );
  return (
    <section className="dw-installation-page">
      <InstallationHeading
        title={t("shell.machines")}
        description={t("installation.machinesLead")}
        action={add}
      />
      <div className="dw-installation-metrics">
        <KpiTile label={t("shell.machines")} value={String(runners.length)} />
        <KpiTile label={t("installation.online")} value={String(online.length)} />
        <KpiTile
          label={t("installation.slots")}
          value={String(online.reduce((total, runner) => total + runner.maxConcurrency, 0))}
        />
        <KpiTile
          label={t("installation.running")}
          value={String((runs ?? []).filter((run) => run.state === "running").length)}
        />
      </div>
      {runners.length === 0 ? (
        <EmptyState
          icon="Laptop"
          title={t("machines.empty")}
          body={t("prefs.machines.subtitle")}
          action={add}
        />
      ) : (
        <InstallationTable
          label={t("shell.machines")}
          columns={[
            t("installation.machine"),
            t("installation.platform"),
            t("nav.workspaces"),
            t("installation.slots"),
            t("installation.lastSeen"),
            t("installation.state"),
            t("installation.actions"),
          ]}
          rows={runners.map((runner) => ({
            id: runner.id,
            cells: [
              <bdi key="machine">{runner.name}</bdi>,
              <bdi key="platform">{runner.os}</bdi>,
              runner.workspaces
                .map((id) => workspaces.find((workspace) => workspace.id === id)?.name)
                .filter(Boolean)
                .join(", ") || "—",
              String(runner.maxConcurrency),
              runner.lastHeartbeatAt === null
                ? "—"
                : lastSeen(runner.lastHeartbeatAt, Date.now(), intl),
              <Tag key="state" tone={runner.state === "online" ? "success" : "neutral"}>
                {t(
                  runner.state === "draining"
                    ? "installation.draining"
                    : `runner.state.${runner.state}`,
                )}
              </Tag>,
              <CapsuleButton
                key="actions"
                variant="Plain"
                onClick={() => {
                  setError(null);
                  setRevoke(runner);
                }}
              >
                {t("prefs.devices.revokeAction")}
              </CapsuleButton>,
            ],
          }))}
        />
      )}
      {serverUrl !== null ? (
        <AddMachineDialog
          open={connect}
          runners={runners}
          serverUrl={serverUrl}
          onClose={() => {
            setConnect(false);
          }}
        />
      ) : (
        <ModalShell
          open={connect}
          onOpenChange={setConnect}
          title={t("machines.addMachine")}
          closeLabel={t("common.close")}
        >
          <InlineAlert tone="Info" title={t("installation.pairingRemote")} />
        </ModalShell>
      )}
      <ModalShell
        open={revoke !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setRevoke(null);
        }}
        title={t("installation.removeMachine")}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          disabled: busy,
          onClick: () => {
            setRevoke(null);
          },
        }}
        primaryAction={{
          label: t("prefs.devices.revokeAction"),
          tone: "danger",
          disabled: busy,
          onClick: () => void remove(),
        }}
      >
        {revoke && (
          <p>
            <bdi>{revoke.name}</bdi>
          </p>
        )}
        {error && <InlineAlert tone="Error" title={t(error)} />}
      </ModalShell>
    </section>
  );
}

function MembersPage(): React.JSX.Element {
  const { t } = useT();
  const { owner, ownerName } = useShell();
  return (
    <section className="dw-installation-page">
      <InstallationHeading title={t("nav.members")} description={t("installation.membersLead")} />
      <InstallationTable
        label={t("nav.members")}
        columns={[
          t("installation.person"),
          t("glossary.role"),
          t("installation.signInMethods"),
          t("prefs.nav.devices"),
          t("installation.lastSeen"),
        ]}
        rows={[
          {
            id: "owner",
            cells: [
              <bdi key="member">{owner?.fullName ?? ownerName}</bdi>,
              <StatusBadge key="role" status="Done" label={t("account.ownerRole")} />,
              "—",
              "—",
              "—",
            ],
          },
        ]}
      />
      <InlineAlert tone="Info" title={t("system.singleOwnerCommunity")} />
    </section>
  );
}
