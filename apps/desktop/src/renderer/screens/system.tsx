import type { Health, RunnerEnrollment } from "@diwan/contracts";
import {
  CapsuleButton,
  EmptyState,
  InlineAlert,
  KeyValueRow,
  LicenceCard,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  StatusBadge,
  Tabs,
  Tag,
  TextField,
} from "@diwan/ui";
import { type SyntheticEvent, useCallback, useEffect, useState } from "react";

import { api, problemKey, useConnection } from "../api.js";
import { useT } from "../i18n.js";
import { AppShell } from "../shell/app-shell.js";
import { useShell } from "../shell/shell-context.js";

export type SystemTab = "status" | "workspaces" | "machines" | "members" | "licences";

/** S26–S28 · System status, workspaces, machines, single-owner members, licences. */
export function SystemScreen({
  initialTab = "status",
}: Readonly<{ initialTab?: SystemTab }>): React.JSX.Element {
  const { t, intl } = useT();
  const { owner, ownerName, workspaces, runners, setActiveWorkspaceId, refresh, showToast } =
    useShell();
  const connection = useConnection();

  const [tab, setTab] = useState<SystemTab>(initialTab);
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [wsName, setWsName] = useState("");
  const [wsBusy, setWsBusy] = useState(false);
  const [enrollment, setEnrollment] = useState<RunnerEnrollment | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadHealth = useCallback(() => {
    setHealthError(null);
    void api.getHealth().then(
      (res) => {
        setHealth(res);
      },
      (err: unknown) => {
        setHealthError(problemKey(err));
      },
    );
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const handleCreateWorkspace = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (wsBusy || wsName.trim() === "") return;
    setWsBusy(true);
    try {
      const created = await api.createWorkspace({
        name: wsName.trim(),
        color: "tile/indigo",
        icon: "Folder",
        defaultPresetId: "balanced",
      });
      setActiveWorkspaceId(created.id);
      setWsName("");
      refresh();
      showToast(t("wizard.workspaceCreated"));
    } catch (err) {
      showToast(t(problemKey(err)));
    } finally {
      setWsBusy(false);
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
    <AppShell trail={[{ id: "system", content: t("nav.system") }]} current="system">
      <div className="dw-system-page">
        <header className="dw-agents-page__head">
          <div className="dw-row-gap-12">
            <h1 className="dw-type-title-l">{t("nav.system")}</h1>
            <Tabs
              idPrefix="system-tab"
              label={t("nav.system")}
              selected={tab}
              onSelect={(val) => {
                setTab(val);
              }}
              items={[
                { id: "status", label: t("system.tab.status") },
                { id: "workspaces", label: t("nav.workspaces") },
                { id: "machines", label: t("shell.machines") },
                { id: "members", label: t("nav.members") },
                { id: "licences", label: t("system.tab.licences") },
              ]}
            />
          </div>
        </header>

        {tab === "status" && (
          <section className="dw-overview__section">
            <SectionHeader
              label={t("system.healthTitle")}
              action={{ label: t("controlPlane.action.retry"), onClick: loadHealth }}
            />
            {healthError !== null && (
              <InlineAlert
                tone="Error"
                title={t("common.error")}
                body={t(healthError)}
                primary={{ label: t("controlPlane.action.retry"), onClick: loadHealth }}
              />
            )}
            <SettingsGroup>
              <KeyValueRow
                label={t("system.apiStatus")}
                value={health ? health.status : t("common.loading")}
              />
              <KeyValueRow label={t("system.database")} value={health ? health.database : "—"} />
              <KeyValueRow label={t("system.version")} value={health ? health.version : "—"} />
              <KeyValueRow
                label={t("system.eventStream")}
                value={connection.connected ? t("system.connected") : t("system.offline")}
              />
            </SettingsGroup>
          </section>
        )}

        {tab === "workspaces" && (
          <section className="dw-overview__section">
            <SectionHeader label={t("nav.workspaces")} />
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
                    <Tag tone={ws.archivedAt !== null ? "warning" : "neutral"}>
                      {ws.archivedAt !== null
                        ? new Intl.DateTimeFormat(intl).format(new Date(ws.archivedAt))
                        : t("prefs.security.enabled")}
                    </Tag>
                  }
                />
              ))}
            </SettingsGroup>

            <form className="dw-inline-create-form" onSubmit={(e) => void handleCreateWorkspace(e)}>
              <TextField
                label={t("wizard.basics.nameLabel")}
                value={wsName}
                onChange={(e) => {
                  setWsName(e.currentTarget.value);
                }}
                placeholder={t("wizard.basics.namePlaceholder")}
                required
              />
              <CapsuleButton type="submit" variant="Prominent" size="MD" disabled={wsBusy}>
                {wsBusy ? t("common.saving") : t("workspace.create")}
              </CapsuleButton>
            </form>
          </section>
        )}

        {tab === "machines" && (
          <section className="dw-overview__section">
            <div className="dw-row-gap-8">
              <SectionHeader label={t("shell.machines")} />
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
            {runners.length === 0 ? (
              <EmptyState
                icon="Server"
                title={t("machines.empty")}
                body={t("prefs.machines.subtitle")}
              />
            ) : (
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
            )}
          </section>
        )}

        {tab === "members" && (
          <section className="dw-overview__section">
            <SectionHeader label={t("nav.members")} />
            <SettingsGroup>
              <SettingsRow
                icon="User"
                tile="indigo"
                label={owner?.fullName ?? ownerName}
                description={owner?.email ?? ""}
                separator={false}
                control={<StatusBadge status="Done" label={t("account.ownerRole")} />}
              />
            </SettingsGroup>
            <InlineAlert tone="Info" title={t("system.singleOwnerCommunity")} />
          </section>
        )}

        {tab === "licences" && (
          <section className="dw-overview__section">
            <SectionHeader label={t("system.tab.licences")} />
            <LicenceCard
              name={t("system.communityEdition")}
              edition="Community · Apache-2.0"
              status={t("prefs.security.enabled")}
              ends={t("system.perpetual")}
              unlocks={t("system.communityUnlocks")}
            />
          </section>
        )}
      </div>
    </AppShell>
  );
}
