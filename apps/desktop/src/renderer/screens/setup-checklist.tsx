import type { ProviderAccount, Runner, RunnerToolStatus } from "@diwan/contracts";
import {
  CapsuleButton,
  ChecklistItem,
  HelpCard,
  Icon,
  InlineAlert,
  PathField,
  SetupProgress,
  Tag,
  type TagTone,
  TreeRow,
} from "@diwan/ui";
import { useEffect, useState } from "react";

import type { ConnectionState } from "../../main/api.js";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { agentOf, agentOfProvider, greetingKey, toolLabel } from "../present.js";
import { useShell } from "../shell/shell-context.js";
import { AddMachineDialog } from "./add-machine-dialog.js";
import {
  type SetupItem,
  type SetupItemId,
  lastSeen,
  scannedMachine,
  setupChecklist,
  setupTools,
} from "./overview-setup.js";

const TOOL_TAG: Record<RunnerToolStatus, { key: string; tone: TagTone }> = {
  signed_in: { key: "setup.tool.signedIn", tone: "success" },
  signed_out: { key: "setup.tool.signedOut", tone: "warning" },
  ready: { key: "setup.tool.ready", tone: "success" },
  outdated: { key: "setup.tool.outdated", tone: "warning" },
  missing: { key: "setup.tool.missing", tone: "neutral" },
};

const ACCOUNT_TAG: Record<ProviderAccount["state"], { key: string; tone: TagTone }> = {
  active: { key: "usage.account.state.active", tone: "success" },
  cooling: { key: "glossary.cooling", tone: "warning" },
  exhausted: { key: "usage.account.state.exhausted", tone: "warning" },
  disabled: { key: "usage.account.state.disabled", tone: "neutral" },
  error: { key: "usage.account.state.error", tone: "danger" },
};

const DEFAULT_HOME_FOLDER = "~/Diwan";

const AGENT_TOOLS = ["claude-code", "codex", "gemini-cli", "opencode"];

/** Where this Mac's Diwan runs, kept current. */
function useConnectionState(): ConnectionState | null {
  const [state, setState] = useState<ConnectionState | null>(null);
  useEffect(() => {
    let active = true;
    void desktop.connection.get().then(
      (next) => {
        if (active) setState(next);
      },
      () => undefined,
    );
    const off = desktop.connection.onChange(setState);
    return () => {
      active = false;
      off();
    };
  }, []);
  return state;
}

function MachineRow({ runner }: Readonly<{ runner: Runner }>): React.JSX.Element {
  const { t, intl } = useT();
  let meta = t("runner.state.online");
  if (runner.state === "draining") meta = t("setup.machines.draining");
  else if (runner.state === "offline") {
    meta =
      runner.lastHeartbeatAt === null
        ? t("runner.state.offline")
        : t("setup.machines.lastSeen", {
            time: lastSeen(runner.lastHeartbeatAt, Date.now(), intl),
          });
  }
  return (
    <li className="dw-setup__row">
      <Icon name={runner.os === "macos" ? "Laptop" : "Server"} size={16} />
      <span className="dw-setup__row-text">
        <span className="dw-type-body-s-strong">{runner.name}</span>
        <span className="dw-type-caption dw-text-secondary">{meta}</span>
      </span>
      <span className="dw-setup__dot" data-state={runner.state} aria-hidden="true" />
    </li>
  );
}

/**
 * S14 · the setup checklist (Figma 00b, `66:2718` and `67:1882`): the steps of docs/17 §5 with
 * their inline forms, and the help column. Each step reads the node's own data; what Diwan
 * cannot do yet is locked and says why.
 */
export function SetupChecklist({
  onShowDashboard,
}: Readonly<{ onShowDashboard?: (() => void) | undefined }>): React.JSX.Element {
  const { t, intl } = useT();
  const { ownerName, runners, accounts, activeWorkspace } = useShell();
  const connection = useConnectionState();
  const list = setupChecklist(runners, accounts);
  const [open, setOpen] = useState<SetupItemId | null>(list.active);
  const [addMachineOpen, setAddMachineOpen] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [setupFailed, setSetupFailed] = useState(false);

  useEffect(() => {
    setOpen(list.active);
  }, [list.active]);

  const workspace = activeWorkspace?.name ?? t("glossary.workspace");
  const machine = scannedMachine(runners);
  const homeFolder = machine?.homeFolder ?? runners[0]?.homeFolder ?? DEFAULT_HOME_FOLDER;
  const thisMac = connection?.kind === "this_mac";
  const serverUrl = connection?.kind === "server" ? connection.url : null;
  const and = new Intl.ListFormat(intl, { type: "conjunction" });
  const or = new Intl.ListFormat(intl, { type: "disjunction" });

  const toggle = (id: SetupItemId) => {
    setOpen((current) => (current === id ? null : id));
  };
  const next = (after: SetupItemId) => {
    const index = list.items.findIndex((item) => item.id === after);
    const following = list.items
      .slice(index + 1)
      .find((item) => item.state === "active" || item.state === "pending");
    setOpen(following?.id ?? null);
  };
  const setUpThisMac = () => {
    setSettingUp(true);
    setSetupFailed(false);
    desktop.controlPlane
      .enableRunner()
      .then(
        (ok) => {
          setSetupFailed(!ok);
        },
        () => {
          setSetupFailed(true);
        },
      )
      .finally(() => {
        setSettingUp(false);
      });
  };

  const addMachineButton = (labelKey: string, prominent: boolean) =>
    serverUrl === null ? null : (
      <CapsuleButton
        variant={prominent ? "Prominent" : "Glass"}
        size="MD"
        icon="Plus"
        onClick={() => {
          setAddMachineOpen(true);
        }}
      >
        {t(labelKey)}
      </CapsuleButton>
    );

  const machineBody = () => {
    if (machine !== null) {
      return (
        <>
          <p className="dw-type-body-m dw-text-secondary">
            {t("setup.machine.found", { machine: machine.name })}
          </p>
          <ul className="dw-setup__list">
            {setupTools(machine).map((tool) => (
              <li key={tool.name} className="dw-setup__row">
                <span className="dw-setup__row-text dw-setup__row-text--inline">
                  <span className="dw-type-body-m-strong">{toolLabel(tool.name)}</span>
                  {tool.version !== null && (
                    <span className="dw-type-mono-s dw-ltr dw-text-tertiary">{tool.version}</span>
                  )}
                </span>
                <Tag tone={TOOL_TAG[tool.status].tone}>{t(TOOL_TAG[tool.status].key)}</Tag>
              </li>
            ))}
          </ul>
          <div className="dw-setup__field">
            <PathField label={t("glossary.homeFolder")} value={machine.homeFolder} readOnly />
            <p className="dw-type-caption dw-text-tertiary">{t("setup.machine.folderHint")}</p>
          </div>
          <div className="dw-row-gap-8">
            <CapsuleButton
              variant="Prominent"
              size="MD"
              onClick={() => {
                next("machine");
              }}
            >
              {t("common.continue")}
            </CapsuleButton>
          </div>
        </>
      );
    }
    if (runners.length > 0) {
      return (
        <p className="dw-type-body-m dw-text-secondary">
          <output>{t("setup.machine.scanning", { machine: runners[0]?.name ?? "" })}</output>
        </p>
      );
    }
    if (connection === null) {
      return (
        <p className="dw-type-body-m dw-text-secondary">
          <output>{t("common.loading")}</output>
        </p>
      );
    }
    if (!thisMac) {
      return (
        <>
          <p className="dw-type-body-m dw-text-secondary">{t("setup.machine.server")}</p>
          <div className="dw-row-gap-8">{addMachineButton("machines.addMachine", true)}</div>
        </>
      );
    }
    return (
      <>
        <p className="dw-type-body-m dw-text-secondary">{t("setup.machine.none")}</p>
        <div className="dw-setup__field">
          <PathField label={t("glossary.homeFolder")} value={DEFAULT_HOME_FOLDER} readOnly />
          <p className="dw-type-caption dw-text-tertiary">{t("setup.machine.folderHint")}</p>
        </div>
        {setupFailed && <p className="dw-form-error">{t("start.machineSetupFailed")}</p>}
        <div className="dw-row-gap-8">
          <CapsuleButton
            variant="Prominent"
            size="MD"
            icon="Folder"
            loading={settingUp}
            onClick={setUpThisMac}
          >
            {t("setup.machine.setUp")}
          </CapsuleButton>
        </div>
      </>
    );
  };

  const machinesBody = () => {
    const offline = runners.find((runner) => runner.state === "offline");
    return (
      <>
        {runners.length > 0 && (
          <ul className="dw-setup__list">
            {runners.map((runner) => (
              <MachineRow key={runner.id} runner={runner} />
            ))}
          </ul>
        )}
        {offline !== undefined && (
          <InlineAlert
            tone="Warning"
            title={t("setup.machines.offlineTitle", { name: offline.name })}
            body={t("setup.machines.offlineBody")}
          />
        )}
        <div className="dw-row-gap-8">
          {runners.length > 0 && (
            <CapsuleButton
              variant="Prominent"
              size="MD"
              onClick={() => {
                next("machines");
              }}
            >
              {t("common.continue")}
            </CapsuleButton>
          )}
          {addMachineButton("setup.machines.add", false)}
          {thisMac && (
            <CapsuleButton variant="Glass" size="MD" icon="Lock" disabled>
              {t("setup.machines.add")}
            </CapsuleButton>
          )}
        </div>
        {thisMac && (
          <p className="dw-type-caption dw-text-tertiary">{t("setup.machines.addLocked")}</p>
        )}
      </>
    );
  };

  const accountsBody = () => (
    <>
      <p className="dw-type-body-m dw-text-secondary">{t("setup.accounts.body")}</p>
      {accounts.length > 0 ? (
        <ul className="dw-setup__list">
          {accounts.map((account) => (
            <li key={account.id} className="dw-setup__row">
              <span className="dw-setup__row-text">
                <span className="dw-type-body-s-strong">
                  {agentOfProvider(account.provider).name}
                </span>
                <span className="dw-type-caption dw-text-secondary">{account.label}</span>
              </span>
              <Tag tone={ACCOUNT_TAG[account.state].tone}>{t(ACCOUNT_TAG[account.state].key)}</Tag>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dw-type-body-s dw-text-tertiary">
          {t("setup.accounts.empty", {
            agents: or.format(AGENT_TOOLS.map((tool) => agentOf(tool).name)),
          })}
        </p>
      )}
      <div className="dw-row-gap-8">
        <CapsuleButton variant="Glass" size="MD" icon="Lock" disabled>
          {t("setup.accounts.addKey")}
        </CapsuleButton>
      </div>
      <p className="dw-type-caption dw-text-tertiary">{t("setup.accounts.addKeyLocked")}</p>
    </>
  );

  const describe = (item: SetupItem): string => {
    switch (item.id) {
      case "machine": {
        if (item.state !== "done" || machine === null) return t("setup.machine.description");
        const found = setupTools(machine)
          .filter((tool) => tool.status !== "missing")
          .map((tool) => toolLabel(tool.name));
        return found.length === 0
          ? t("setup.machine.summaryNone", { folder: machine.homeFolder })
          : t("setup.machine.summary", { tools: and.format(found), folder: machine.homeFolder });
      }
      case "machines":
        return item.state === "done"
          ? t("setup.machines.summary", {
              machines: and.format(runners.map((runner) => runner.name)),
              online: runners.filter((runner) => runner.state === "online").length,
            })
          : t("setup.machines.description", { workspace });
      case "accounts": {
        const active = accounts.filter((account) => account.state === "active").length;
        return item.state === "done"
          ? t("setup.accounts.summary", { count: active })
          : t("setup.accounts.description");
      }
      case "hosts":
      case "project":
      case "mobile":
        return t(`setup.${item.id}.description`);
    }
  };

  const bodies: Partial<Record<SetupItemId, () => React.JSX.Element>> = {
    machine: machineBody,
    machines: machinesBody,
    accounts: accountsBody,
  };

  return (
    <div className="dw-setup">
      <div className="dw-setup__main">
        <header className="dw-setup__head">
          <div className="dw-setup__titles">
            <h1 className="dw-type-title-xl">{t(greetingKey(new Date()), { name: ownerName })}</h1>
            <p className="dw-type-body-l dw-text-secondary">{t("setup.intro", { workspace })}</p>
          </div>
          {onShowDashboard !== undefined && (
            <CapsuleButton variant="Glass" size="MD" onClick={onShowDashboard}>
              {t("setup.showDashboard")}
            </CapsuleButton>
          )}
        </header>
        <SetupProgress
          title={t("setup.title", { workspace })}
          completed={list.completed}
          total={list.total}
          meta={t("setup.progress", {
            completed: list.completed,
            total: list.total,
            minutes: list.minutesLeft,
          })}
        />
        <div className="dw-setup__items">
          {list.items.map((item) => {
            const body = item.state === "pending" ? undefined : bodies[item.id];
            return (
              <ChecklistItem
                key={item.id}
                step={item.step}
                title={t(`setup.${item.id}.title`)}
                description={describe(item)}
                state={item.state}
                expanded={open === item.id}
                onToggle={
                  body === undefined
                    ? undefined
                    : () => {
                        toggle(item.id);
                      }
                }
                action={
                  item.state === "done" && open !== item.id
                    ? {
                        label: t("setup.change"),
                        onClick: () => {
                          setOpen(item.id);
                        },
                      }
                    : undefined
                }
                why={
                  item.state === "locked"
                    ? { label: t("setup.why"), reason: t(`setup.${item.id}.why`) }
                    : undefined
                }
              >
                {body?.()}
              </ChecklistItem>
            );
          })}
        </div>
      </div>
      <aside className="dw-setup__aside">
        <HelpCard title={t("setup.help.title")} body={t("setup.help.body")} />
        <section className="dw-setup__folders" aria-labelledby="setup-folders">
          <h2 id="setup-folders" className="dw-type-title-s">
            {t("setup.folders.title")}
          </h2>
          <p className="dw-type-caption dw-text-secondary">{t("setup.folders.body")}</p>
          <div className="dw-setup__tree">
            <TreeRow name={homeFolder} kind="folder" expanded />
            <TreeRow name={workspace} kind="folder" depth={1} meta={t("setup.folders.workspace")} />
            <TreeRow name=".diwan" kind="folder" depth={1} meta={t("setup.folders.internal")} />
          </div>
        </section>
      </aside>
      {serverUrl !== null && (
        <AddMachineDialog
          open={addMachineOpen}
          onClose={() => {
            setAddMachineOpen(false);
          }}
          serverUrl={serverUrl}
          runners={runners}
        />
      )}
    </div>
  );
}
