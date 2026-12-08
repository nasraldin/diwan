import {
  BudgetMeter,
  CapsuleButton,
  ConfirmationCard,
  EmptyState,
  InlineAlert,
  ModalShell,
  Tabs,
  Tag,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const appLevelTabs = ["workspaces", "machines", "usage"] as const;
type AppLevelTab = (typeof appLevelTabs)[number];

export function AppLevelPreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<AppLevelTab>("workspaces");
  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("appPreview.title")} />
      <Tabs
        idPrefix="app-preview"
        label={t("appPreview.title")}
        selected={tab}
        onSelect={setTab}
        items={appLevelTabs.map((id) => ({
          id,
          label: t(id === "machines" ? "shell.machines" : `nav.${id}`),
        }))}
      />
      <div
        role="tabpanel"
        id={`app-preview-panel-${tab}`}
        aria-labelledby={`app-preview-tab-${tab}`}
      >
        {tab === "workspaces" && <WorkspacesExample />}
        {tab === "machines" && <MachinesExample />}
        {tab === "usage" && <AppUsageExample />}
      </div>
    </div>
  );
}

function WorkspacesExample(): React.JSX.Element {
  const { t } = useT();
  const [workspaces, setWorkspaces] = useState(["Work", "Home", "Experiments"]);
  const [empty, setEmpty] = useState(false);
  const [paused, setPaused] = useState<ReadonlySet<string>>(new Set());
  const [selection, setSelection] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const validDraft = draft.trim() !== "" && !workspaces.includes(draft.trim());

  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("nav.workspaces")} body={t("installation.workspacesLead")}>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setEmpty(!empty);
          }}
        >
          {t(empty ? "designPreview.reset" : "lifecycle.emptyView")}
        </CapsuleButton>
        <CapsuleButton
          icon="Plus"
          onClick={() => {
            setCreating(true);
          }}
        >
          {t("appPreview.newWorkspace")}
        </CapsuleButton>
      </PreviewHeading>
      {empty ? (
        <EmptyState
          icon="Folder"
          title={t("installation.noWorkspaces")}
          body={t("installation.noWorkspacesLead")}
        />
      ) : (
        <PreviewRows
          title={t("nav.workspaces")}
          rows={workspaces.map((name) => ({
            title: <bdi>{name}</bdi>,
            description: t(
              name === "Work"
                ? "prefs.autonomy.balanced"
                : name === "Experiments"
                  ? "prefs.autonomy.autopilot"
                  : "prefs.autonomy.supervised",
            ),
            end: (
              <div className="dw-review-actions">
                <Tag tone={paused.has(name) ? "warning" : "success"}>
                  {t(paused.has(name) ? "dashboardPreview.state.paused" : "installation.active")}
                </Tag>
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    if (paused.has(name)) {
                      setPaused(new Set([...paused].filter((item) => item !== name)));
                    } else setSelection(name);
                  }}
                >
                  {t(paused.has(name) ? "appPreview.resume" : "appPreview.pause")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    navigate({ page: "design", screen: "workspace-setup" });
                  }}
                >
                  {t("common.open")}
                </CapsuleButton>
              </div>
            ),
          }))}
        />
      )}
      {selection !== undefined && (
        <ConfirmationCard
          title={t("appPreview.pauseTitle", { workspace: selection })}
          description={t("appPreview.pauseBody")}
          confirmLabel={t("appPreview.pause")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => {
            setPaused(new Set([...paused, selection]));
            setSelection(undefined);
          }}
          onCancel={() => {
            setSelection(undefined);
          }}
        />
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
            if (!validDraft) return;
            setWorkspaces([...workspaces, draft.trim()]);
            setEmpty(false);
            setDraft("");
            setCreating(false);
          }}
        >
          <TextField
            required
            label={t("installation.workspace")}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          <CapsuleButton type="submit" disabled={!validDraft}>
            {t("common.save")}
          </CapsuleButton>
        </form>
      </ModalShell>
    </section>
  );
}

function MachinesExample(): React.JSX.Element {
  const { t } = useT();
  const [adding, setAdding] = useState(false);
  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("shell.machines")} body={t("installation.machinesLead")}>
        <CapsuleButton
          icon="Plus"
          onClick={() => {
            setAdding(true);
          }}
        >
          {t("machines.addMachine")}
        </CapsuleButton>
      </PreviewHeading>
      <PreviewRows
        title={t("shell.machines")}
        rows={[
          { title: "MacBook Pro", description: t("runner.state.online"), end: <bdi>macOS</bdi> },
          { title: "studio-server", description: t("runner.state.busy"), end: <bdi>Linux</bdi> },
          { title: "Mac mini", description: t("runner.state.offline"), end: <bdi>macOS</bdi> },
        ]}
      />
      <ModalShell
        open={adding}
        onOpenChange={setAdding}
        title={t("machines.addMachine")}
        size="568"
        closeLabel={t("common.close")}
      >
        <div className="dw-review-section">
          <p>{t("appPreview.joinBody")}</p>
          <code dir="ltr" className="dw-review-card dw-mono">
            runner join --token EXAMPLE
          </code>
          <CapsuleButton
            onClick={() => {
              setAdding(false);
            }}
          >
            {t("common.done")}
          </CapsuleButton>
        </div>
      </ModalShell>
    </section>
  );
}

function AppUsageExample(): React.JSX.Element {
  const { t } = useT();
  const [limit, setLimit] = useState(145);
  const [editing, setEditing] = useState(false);
  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("nav.usage")} body={t("appPreview.usageLead")}>
        <CapsuleButton
          onClick={() => {
            setEditing(true);
          }}
        >
          {t("appPreview.setLimits")}
        </CapsuleButton>
      </PreviewHeading>
      {limit > 0 && limit <= 148.2 && (
        <InlineAlert
          tone="Warning"
          title={t("appPreview.limit")}
          body={t("appPreview.limitBody")}
        />
      )}
      <div className="dw-preview-kpis">
        <BudgetMeter
          title="Work"
          percent={limit === 0 ? 0 : (148.2 / limit) * 100}
          consumedAndLimit={`$148.20 / $${limit.toFixed(2)}`}
        />
        <BudgetMeter title="Home" percent={61.75} consumedAndLimit="$61.75 / $100.00" />
        <BudgetMeter title="Experiments" percent={4.9} consumedAndLimit="$2.45 / $50.00" />
      </div>
      <ModalShell
        open={editing}
        onOpenChange={setEditing}
        title={t("appPreview.setLimits")}
        size="358"
        closeLabel={t("common.close")}
      >
        <form
          className="dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            setLimit(Number(new FormData(event.currentTarget).get("limit")));
            setEditing(false);
          }}
        >
          <TextField
            name="limit"
            type="number"
            min="0"
            step="0.01"
            required
            defaultValue={limit}
            label={t("management.usage.budget")}
          />
          <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
        </form>
      </ModalShell>
    </section>
  );
}
