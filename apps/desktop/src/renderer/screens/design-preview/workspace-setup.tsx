import {
  AgentChip,
  CapsuleButton,
  ChatBubble,
  ChecklistItem,
  ChoiceCard,
  ChoiceCardGroup,
  Composer,
  HelpCard,
  Icon,
  InlineAlert,
  ModalShell,
  SegmentedControl,
  SetupProgress,
  SidePanelShell,
  SuggestionChip,
  Tag,
  TextField,
  Toggle,
  TreeRow,
} from "@diwan/ui";
import { useEffect, useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { useShell } from "../../shell/shell-context.js";
import { type ProjectDraft, type ProjectStep, emptyDraft } from "../new-project-draft.js";
import { NewProjectWizardScreen } from "../new-project.js";
import { countdown, enrollCommand } from "../overview-setup.js";
import { reviewDraft } from "./project-frames.js";
import { ProvisioningPreview } from "./provisioning.js";
import { WorkspaceDashboard } from "./workspace-dashboard.js";

const steps = ["machine", "machines", "accounts", "hosts", "project", "mobile"] as const;
const hosts = ["github", "gitlab", "local"] as const;
type Step = (typeof steps)[number];

function checklistState(locked: boolean, done: boolean, expanded: boolean) {
  if (locked) return "locked";
  if (done) return "done";
  return expanded ? "active" : "pending";
}

function hostActionLabel(failed: boolean, provider: (typeof hosts)[number], useToken: boolean) {
  if (failed) return "management.retry";
  return provider === "github" && !useToken ? "workspaceFrames.installGitHub" : "common.continue";
}

const tools = [
  { name: "Claude Code", version: "2.1.4", status: "signedIn", tone: "success" },
  { name: "Codex", version: "0.48.0", status: "signedIn", tone: "success" },
  { name: "Gemini CLI", version: null, status: "missing", tone: "neutral" },
  { name: "Git", version: "2.47.1", status: "ready", tone: "success" },
] as const;
const sampleCode = "EXAMPLE-OPS";
const sampleCommand = enrollCommand("https://diwan.example.com", "dwe_example");

function openExample(screen: string): void {
  navigateWithinWorkflow(screen);
}

function SampleEnrollment({
  expired,
  onClose,
  onExpire,
  onRenew,
}: Readonly<{
  expired: boolean;
  onClose: () => void;
  onExpire: () => void;
  onRenew: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const [deadline, setDeadline] = useState(() => Date.now() + 10 * 60_000);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState<string>();
  useEffect(() => {
    if (expired) return;
    const timer = globalThis.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      globalThis.clearInterval(timer);
    };
  }, [expired]);
  useEffect(() => {
    if (!expired && now >= deadline) onExpire();
  }, [expired, now, deadline, onExpire]);

  const copy = (text: string) => (
    <button
      type="button"
      className="dw-add-machine__copy"
      disabled={expired}
      onClick={() => {
        void desktop.dialog.copyText(text).then((ok) => {
          if (ok) setCopied(text);
        });
      }}
    >
      <Icon name={copied === text ? "Check" : "Copy"} size={13} />
      {t(copied === text ? "firstRun.codes.copied" : "setup.addMachine.copy")}
    </button>
  );

  return (
    <ModalShell
      open
      size="568"
      title={t("machines.addMachine")}
      eyebrow={t("setup.addMachine.eyebrow")}
      subtitle={t("setup.addMachine.body")}
      closeLabel={t("common.close")}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      secondaryAction={{ label: t("common.close"), onClick: onClose }}
      {...(expired
        ? {
            primaryAction: {
              label: t("setup.addMachine.newCode"),
              onClick: () => {
                const renewed = Date.now();
                setNow(renewed);
                setDeadline(renewed + 10 * 60_000);
                setCopied(undefined);
                onRenew();
              },
            },
          }
        : {})}
    >
      <div className="dw-add-machine">
        <div className="dw-add-machine__command">
          <code className="dw-mono dw-ltr" dir="ltr">
            {sampleCommand}
          </code>
          {copy(sampleCommand)}
        </div>
        <div className="dw-add-machine__code" aria-label={t("setup.addMachine.code")}>
          <Icon name="Key" size={14} />
          <code className="dw-mono dw-ltr" dir="ltr">
            {sampleCode}
          </code>
          <span className="dw-add-machine__timer dw-ltr">{countdown(deadline - now)}</span>
          {copy(sampleCode)}
        </div>
        {expired ? (
          <InlineAlert
            tone="Error"
            title={t("setup.addMachine.expiredTitle")}
            body={t("setup.addMachine.expiredBody", { minutes: 10 })}
          />
        ) : (
          <output className="dw-add-machine__status">
            <Icon name="Retry" size={13} className="dw-add-machine__spin" />
            {t("setup.addMachine.waiting")}
          </output>
        )}
      </div>
    </ModalShell>
  );
}

function WorkspaceSetupConversation({
  ownerName,
  draftPrompt,
  message,
  drafted,
  ask,
  onOpenDraft,
}: Readonly<{
  ownerName: string;
  draftPrompt: string;
  message: string;
  drafted: boolean;
  ask: (text: string, draft?: boolean) => void;
  onOpenDraft: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const adviceKey =
    message === t("workspaceFrames.askBalanced")
      ? "workspaceFrames.balancedAnswer"
      : "workspaceFrames.githubAnswer";
  return (
    <div className="dw-review-fields dw-workspace-setup-dock__conversation">
      {!message && (
        <ChatBubble sender="assistant">
          {t("workspaceFrames.assistantWelcome", { name: ownerName })}
        </ChatBubble>
      )}
      {message && (
        <>
          <ChatBubble sender="owner">{message}</ChatBubble>
          <ChatBubble sender="assistant">
            {drafted ? t("workspaceFrames.assistantDraft", { template: "Next.js" }) : t(adviceKey)}
          </ChatBubble>
          {drafted && (
            <CapsuleButton onClick={onOpenDraft}>{t("projectFrames.openDraft")}</CapsuleButton>
          )}
        </>
      )}
      {!drafted && (
        <>
          <SuggestionChip
            label={t("workspaceFrames.askProject")}
            onClick={() => {
              ask(draftPrompt);
            }}
          />
          <SuggestionChip
            label={t("workspaceFrames.askBalanced")}
            onClick={() => {
              ask(t("workspaceFrames.askBalanced"), false);
            }}
          />
          <SuggestionChip
            label={t("workspaceFrames.askGitHub")}
            onClick={() => {
              ask(t("workspaceFrames.askGitHub"), false);
            }}
          />
        </>
      )}
    </div>
  );
}

function WorkspaceSetupScenarios({
  active,
  machine,
  provider,
  hostError,
  onShowDashboard,
  onExpireEnrollment,
  onToggleMachine,
  onShowHostError,
}: Readonly<{
  active: Step | undefined;
  machine: "online" | "offline";
  provider: (typeof hosts)[number];
  hostError: boolean;
  onShowDashboard: () => void;
  onExpireEnrollment: () => void;
  onToggleMachine: () => void;
  onShowHostError: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-review-actions dw-workspace-preview-controls">
      <CapsuleButton variant="Plain" onClick={onShowDashboard}>
        {t("setup.showDashboard")}
      </CapsuleButton>
      {active === "machines" && (
        <>
          <CapsuleButton variant="Plain" onClick={onExpireEnrollment}>
            {t("workspaceFrames.expired")}
          </CapsuleButton>
          <CapsuleButton variant="Plain" onClick={onToggleMachine}>
            {t(machine === "online" ? "runner.state.offline" : "runner.state.online")}
          </CapsuleButton>
        </>
      )}
      {active === "hosts" && provider !== "local" && !hostError && (
        <CapsuleButton variant="Plain" onClick={onShowHostError}>
          {t("dashboardPreview.hostFailure")}
        </CapsuleButton>
      )}
    </div>
  );
}

export function WorkspaceSetupPreview({
  accountDraft = false,
}: Readonly<{ accountDraft?: boolean }> = {}): React.JSX.Element {
  const { t, intl } = useT();
  const { ownerName, activeWorkspace, showToast } = useShell();
  const [active, setActive] = useState<Step | undefined>(accountDraft ? "accounts" : "machine");
  const [complete, setComplete] = useState<readonly Step[]>(
    accountDraft ? ["machine", "machines"] : [],
  );
  const [folder, setFolder] = useState("~/Projects");
  const [provider, setProvider] = useState<(typeof hosts)[number]>("github");
  const [machine, setMachine] = useState<"online" | "offline">("online");
  const [assigned, setAssigned] = useState(true);
  const [thisMacAssigned, setThisMacAssigned] = useState(true);
  const [enrollment, setEnrollment] = useState<"waiting" | "expired">();
  const [credential, setCredential] = useState<"subscription" | "apiKey">(
    accountDraft ? "apiKey" : "subscription",
  );
  const [accountProvider, setAccountProvider] = useState("Gemini");
  const [showKey, setShowKey] = useState(false);
  const [tested, setTested] = useState(false);
  const [owner, setOwner] = useState("example");
  const [branch, setBranch] = useState("main");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [hostError, setHostError] = useState(false);
  const [token, setToken] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [assistantMode, setAssistantMode] = useState<"quick" | "deep">("quick");
  const [message, setMessage] = useState("");
  const [drafted, setDrafted] = useState(false);
  const [input, setInput] = useState("");
  const [dashboard, setDashboard] = useState(false);
  const [calm, setCalm] = useState(false);
  const [wizard, setWizard] = useState<{ draft: ProjectDraft; step: ProjectStep }>();
  const [provision, setProvision] = useState<ProjectDraft>();
  const workspace = activeWorkspace?.name ?? t("projectFrames.workspaceName");
  const draftPrompt = t("workspaceFrames.assistantPrompt", { template: "Next.js" });

  function finish(item: Step): void {
    setComplete((previous) => (previous.includes(item) ? previous : [...previous, item]));
    setActive(steps[steps.indexOf(item) + 1]);
    if (item === "machine" && !complete.includes(item)) {
      setAssistant(true);
      showToast(t("workspaceFrames.assistantReady"));
    }
    if (item === "mobile") setDashboard(true);
  }

  function ask(text: string, draft = true): void {
    setMessage(text);
    setDrafted(draft);
    setInput("");
  }

  const continueButton = (item: Step) => (
    <CapsuleButton
      variant="Prominent"
      onClick={() => {
        finish(item);
      }}
    >
      {t("common.continue")}
    </CapsuleButton>
  );
  const newProject = () => {
    setWizard({ draft: emptyDraft, step: "mode" });
  };
  const body: Record<Step, React.ReactNode> = {
    machine: (
      <div className="dw-review-fields">
        <p className="dw-type-body-m dw-text-secondary">
          {t("setup.machine.found", { machine: t("signIn.thisMac") })}
        </p>
        <ul className="dw-setup__list">
          {tools.map(({ name, version, status, tone }) => (
            <li key={name} className="dw-setup__row">
              <span className="dw-setup__row-text dw-setup__row-text--inline">
                <strong>{name}</strong>
                {version && <bdi className="dw-type-mono-s dw-text-tertiary">{version}</bdi>}
              </span>
              <Tag tone={tone}>{t(`setup.tool.${status}`)}</Tag>
            </li>
          ))}
        </ul>
        <div className="dw-setup__field">
          <div className="dw-workspace-folder-field">
            <TextField
              label={t("glossary.homeFolder")}
              value={folder}
              dir="ltr"
              onChange={(event) => {
                setFolder(event.target.value);
              }}
            />
            <CapsuleButton
              variant="Glass"
              icon="Folder"
              onClick={() => {
                void desktop.dialog.chooseFolder().then(
                  (path) => {
                    if (path) setFolder(path);
                  },
                  () => {
                    showToast(t("wizard.code.pickerError"));
                  },
                );
              }}
            >
              {t("startRun.chooseFolder")}
            </CapsuleButton>
          </div>
          <p className="dw-type-caption dw-text-tertiary">{t("setup.machine.folderHint")}</p>
        </div>
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Prominent"
            disabled={!folder.trim()}
            onClick={() => {
              finish("machine");
            }}
          >
            {t("workspaceFrames.saveContinue")}
          </CapsuleButton>
          <CapsuleButton
            variant="Glass"
            icon="Retry"
            onClick={() => {
              showToast(t("dashboardPreview.setup.devicesSummary"));
            }}
          >
            {t("workspaceFrames.scan")}
          </CapsuleButton>
        </div>
      </div>
    ),
    machines: (
      <div className="dw-review-fields">
        <ul className="dw-setup__list">
          <li className="dw-setup__row">
            <span className="dw-setup__dot" data-state="online" />
            <span className="dw-setup__row-text">
              <strong>{t("signIn.thisMac")}</strong>
              <small>{t("runner.state.online")}</small>
            </span>
            <Toggle
              label={t("workspaceFrames.assign")}
              checked={thisMacAssigned}
              onChange={setThisMacAssigned}
            />
          </li>
          {machine === "offline" && (
            <li className="dw-setup__row">
              <span className="dw-setup__dot" data-state="offline" />
              <span className="dw-setup__row-text">
                <strong>Mac mini</strong>
                <small>
                  {t("setup.machines.lastSeen", {
                    time: new Intl.RelativeTimeFormat(intl, { numeric: "always" }).format(
                      -2,
                      "hour",
                    ),
                  })}
                </small>
              </span>
              <Toggle
                label={t("workspaceFrames.assign")}
                checked={assigned}
                onChange={setAssigned}
              />
            </li>
          )}
        </ul>
        {machine === "offline" && (
          <InlineAlert
            tone="Warning"
            title={t("setup.machines.offlineTitle", { name: "Mac mini" })}
            body={t("setup.machines.offlineBody")}
          />
        )}
        <div className="dw-review-actions">
          {continueButton("machines")}
          <CapsuleButton
            variant="Glass"
            icon="Plus"
            onClick={() => {
              setEnrollment("waiting");
            }}
          >
            {t("setup.machines.add")}
          </CapsuleButton>
        </div>
      </div>
    ),
    accounts: (
      <div className="dw-review-fields">
        <p className="dw-type-body-m dw-text-secondary">{t("setup.accounts.body")}</p>
        <ul className="dw-setup__list">
          <li className="dw-setup__row">
            <AgentChip provider="Claude" agentName="Claude Max" role={t("signIn.thisMac")} />
            <Tag tone="success">{t("installation.active")}</Tag>
          </li>
          <li className="dw-setup__row">
            <AgentChip provider="Codex" agentName="Codex" role={t("signIn.thisMac")} />
            <Tag tone="success">{t("installation.active")}</Tag>
          </li>
        </ul>
        <SegmentedControl
          name="workspace-credential"
          label={t("workspaceFrames.credentialType")}
          value={credential}
          onChange={(value) => {
            setCredential(value);
            setShowKey(false);
            setTested(false);
          }}
          options={[
            { value: "subscription", label: t("usage.billing.subscriptions") },
            { value: "apiKey", label: t("workspaceFrames.apiKey") },
          ]}
        />
        {credential === "apiKey" && (
          <>
            <div className="dw-review-actions">
              <label className="dw-setup__field">
                {t("management.provider")}
                <select
                  value={accountProvider}
                  onChange={(event) => {
                    setAccountProvider(event.target.value);
                    setTested(false);
                  }}
                >
                  <option>Gemini</option>
                  <option>Claude</option>
                  <option>Codex</option>
                </select>
              </label>
              <label className="dw-setup__field">
                {t("installation.machine")}
                <select>
                  <option>
                    {t("workspaceFrames.keychainLocation", { machine: t("signIn.thisMac") })}
                  </option>
                  {machine === "offline" && <option disabled>Mac mini</option>}
                </select>
              </label>
            </div>
            <div className="dw-review-card dw-review-fields">
              <div className="dw-workspace-folder-field">
                <TextField
                  label={t("workspaceFrames.apiKey")}
                  type={showKey ? "text" : "password"}
                  dir="ltr"
                  value="DIWAN-EXAMPLE"
                  readOnly
                />
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setShowKey(!showKey);
                  }}
                >
                  {t(showKey ? "workspaceFrames.hideKey" : "workspaceFrames.showKey")}
                </CapsuleButton>
              </div>
              <p className="dw-type-caption dw-text-secondary">
                {t("workspaceFrames.keychain", { machine: t("signIn.thisMac") })}
              </p>
            </div>
            {tested && <InlineAlert tone="Info" title={t("management.accountConnected")} />}
          </>
        )}
        <div className="dw-review-actions">
          {credential === "subscription" ? (
            continueButton("accounts")
          ) : (
            <>
              <CapsuleButton
                variant="Prominent"
                disabled={!tested}
                onClick={() => {
                  finish("accounts");
                }}
              >
                {t("workspaceFrames.saveAccount")}
              </CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setTested(true);
                }}
              >
                {t("workspaceFrames.test")}
              </CapsuleButton>
            </>
          )}
        </div>
      </div>
    ),
    hosts: (
      <div className="dw-review-fields">
        <p className="dw-type-body-m dw-text-secondary">{t("dashboardPreview.hostLead")}</p>
        <ChoiceCardGroup>
          {hosts.map((id) => (
            <ChoiceCard
              key={id}
              name="workspace-code-host"
              value={id}
              checked={provider === id}
              icon={id === "local" ? "Folder" : "Globe"}
              title={t(`dashboardPreview.provider.${id}`)}
              description={t(`workspaceFrames.host.${id}`)}
              tag={id === "github" ? t("firstRun.tag.recommended") : undefined}
              onChange={() => {
                setProvider(id);
                setHostError(false);
                setToken(false);
              }}
            />
          ))}
        </ChoiceCardGroup>
        {hostError && (
          <InlineAlert
            tone="Error"
            title={t("dashboardPreview.hostError")}
            body={t("dashboardPreview.hostErrorBody")}
          />
        )}
        {provider !== "local" && (
          <>
            <div className="dw-review-actions">
              <label className="dw-setup__field">
                {t("wizard.code.owner")}
                <select
                  dir="ltr"
                  value={owner}
                  onChange={(event) => {
                    setOwner(event.target.value);
                  }}
                >
                  <option value="example">example</option>
                  <option value="example-team">example-team</option>
                </select>
              </label>
              <TextField
                label={t("dashboardPreview.defaultBranch")}
                value={branch}
                onChange={(event) => {
                  setBranch(event.target.value);
                }}
                dir="ltr"
              />
              <SegmentedControl
                name="workspace-repo-visibility"
                label={t("wizard.code.visibility")}
                value={visibility}
                options={[
                  { value: "private", label: t("wizard.visibility.private") },
                  { value: "public", label: t("wizard.visibility.public") },
                ]}
                onChange={setVisibility}
              />
            </div>
            {token && (
              <TextField
                label={t("workspaceFrames.hostToken")}
                type="password"
                dir="ltr"
                value="DIWAN-EXAMPLE"
                readOnly
              />
            )}
          </>
        )}
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Prominent"
            disabled={provider !== "local" && !branch.trim()}
            onClick={() => {
              setHostError(false);
              finish("hosts");
            }}
          >
            {t(hostActionLabel(hostError, provider, token))}
          </CapsuleButton>
          {provider !== "local" && (
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setToken(!token);
              }}
            >
              {t("workspaceFrames.hostToken")}
            </CapsuleButton>
          )}
        </div>
      </div>
    ),
    project: (
      <div className="dw-review-fields">
        <p className="dw-type-body-m dw-text-secondary">{t("workspaceFrames.firstProject")}</p>
        <div className="dw-review-actions">
          <CapsuleButton variant="Prominent" onClick={newProject}>
            {t("wizard.createAction")}
          </CapsuleButton>
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setWizard({ draft: { ...emptyDraft, mode: "import" }, step: "code" });
            }}
          >
            {t("wizard.mode.importTitle")}
          </CapsuleButton>
          <CapsuleButton
            variant="Glass"
            icon="Sparkle"
            onClick={() => {
              setAssistant(true);
              ask(draftPrompt);
            }}
          >
            {t("assistant.ask")}
          </CapsuleButton>
        </div>
      </div>
    ),
    mobile: (
      <CapsuleButton
        variant="Glass"
        onClick={() => {
          finish("mobile");
        }}
      >
        {t("setup.showDashboard")}
      </CapsuleButton>
    ),
  };

  const descriptions: Record<Step, string> = {
    machine: complete.includes("machine")
      ? t("setup.machine.summary", { tools: "Claude Code, Codex, Git", folder })
      : t("setup.machine.description"),
    machines: complete.includes("machines")
      ? t("setup.machines.summary", { machines: t("signIn.thisMac"), online: 1 })
      : t("setup.machines.description", { workspace }),
    accounts: complete.includes("accounts")
      ? t("setup.accounts.summary", { count: 2 })
      : t("setup.accounts.description"),
    hosts: complete.includes("hosts")
      ? t(`dashboardPreview.provider.${provider}`)
      : t("setup.hosts.description"),
    project: complete.includes("hosts")
      ? t("workspaceFrames.firstProject")
      : t("setup.project.description"),
    mobile: t("setup.mobile.description"),
  };

  return (
    <>
      {dashboard ? (
        <WorkspaceDashboard
          calm={calm}
          onChangeCalm={() => {
            setCalm(!calm);
          }}
          onSetup={() => {
            setDashboard(false);
          }}
          onNewProject={newProject}
        />
      ) : (
        <div className="dw-workspace-setup-preview" data-assistant={assistant || undefined}>
          <div className="dw-setup">
            <main className="dw-setup__main">
              <header className="dw-setup__head">
                <div className="dw-setup__titles">
                  <h1 className="dw-type-title-xl">
                    {t("home.greeting.afternoon", { name: ownerName })}
                  </h1>
                  <p className="dw-type-body-l dw-text-secondary">
                    {t("setup.intro", { workspace })}
                  </p>
                </div>
              </header>
              <SetupProgress
                title={t("setup.title", { workspace })}
                completed={complete.length}
                total={steps.length}
                meta={t("setup.progress", {
                  completed: complete.length,
                  total: steps.length,
                  minutes: Math.max(0, 10 - complete.length * 2),
                })}
              />
              <div className="dw-setup__items">
                {steps.map((item, index) => {
                  const locked = item === "project" && !complete.includes("hosts");
                  const done = complete.includes(item);
                  const expanded = active === item && !locked;
                  const skip = item === "mobile" && !done;
                  const toggle = () => {
                    setActive(expanded ? undefined : item);
                  };
                  const skipStep = () => {
                    finish(item);
                  };
                  const action = skip
                    ? { label: t("firstRun.touchId.skip"), onClick: skipStep }
                    : undefined;
                  const changeAction =
                    done && !expanded ? { label: t("setup.change"), onClick: toggle } : undefined;
                  return (
                    <ChecklistItem
                      key={item}
                      step={index + 1}
                      title={t(`setup.${item}.title`)}
                      description={descriptions[item]}
                      state={checklistState(locked, done, expanded)}
                      expanded={expanded}
                      onToggle={toggle}
                      className={item === "hosts" && hostError ? "dw-workspace-setup-error" : ""}
                      action={action ?? changeAction}
                      why={
                        locked
                          ? { label: t("setup.why"), reason: t("setup.project.why") }
                          : undefined
                      }
                    >
                      {body[item]}
                    </ChecklistItem>
                  );
                })}
              </div>
              <WorkspaceSetupScenarios
                active={active}
                machine={machine}
                provider={provider}
                hostError={hostError}
                onShowDashboard={() => {
                  setDashboard(true);
                }}
                onExpireEnrollment={() => {
                  setEnrollment("expired");
                }}
                onToggleMachine={() => {
                  setMachine((current) => (current === "online" ? "offline" : "online"));
                }}
                onShowHostError={() => {
                  setHostError(true);
                }}
              />
            </main>
            <aside className="dw-setup__aside">
              <HelpCard title={t("setup.help.title")} body={t("setup.help.body")} />
              <section className="dw-setup__folders" aria-labelledby="workspace-example-folders">
                <h2 id="workspace-example-folders" className="dw-type-title-s">
                  {t("setup.folders.title")}
                </h2>
                <p className="dw-type-caption dw-text-secondary">{t("setup.folders.body")}</p>
                <div className="dw-setup__tree">
                  <TreeRow name={folder} kind="folder" expanded />
                  <TreeRow
                    name={workspace}
                    kind="folder"
                    depth={1}
                    meta={t("setup.folders.workspace")}
                  />
                  <TreeRow
                    name=".diwan"
                    kind="folder"
                    depth={1}
                    meta={t("setup.folders.internal")}
                  />
                </div>
              </section>
            </aside>
          </div>
          {assistant && (
            <div className="dw-workspace-setup-dock">
              <SidePanelShell
                activeTab="assistant"
                onSelectTab={(tab) => {
                  if (tab === "inbox") openExample("inbox");
                }}
                inboxLabel={t("inbox.title")}
                inboxCount={5}
                assistantLabel={t("assistant.title")}
                closeLabel={t("common.close")}
                onClose={() => {
                  setAssistant(false);
                }}
                header={
                  <div className="dw-workspace-setup-dock__header">
                    <AgentChip
                      provider="Claude"
                      agentName={t("assistant.name")}
                      role={t(
                        assistantMode === "quick"
                          ? "assistantScenes.quick"
                          : "assistantPreview.choice.deep",
                      )}
                    />
                    <SegmentedControl
                      name="workspace-assistant-mode"
                      label={t("assistantPreview.control.effort")}
                      options={[
                        { value: "quick", label: t("assistantScenes.quick") },
                        { value: "deep", label: t("assistantPreview.choice.deep") },
                      ]}
                      value={assistantMode}
                      onChange={setAssistantMode}
                    />
                  </div>
                }
                footer={
                  <Composer
                    value={input}
                    onChange={setInput}
                    onSubmit={(text) => {
                      ask(text);
                    }}
                    label={t("assistant.title")}
                    placeholder={t("assistant.placeholder")}
                    sendLabel={t("assistant.send")}
                  />
                }
              >
                <WorkspaceSetupConversation
                  ownerName={ownerName}
                  draftPrompt={draftPrompt}
                  message={message}
                  drafted={drafted}
                  ask={ask}
                  onOpenDraft={() => {
                    setWizard({ draft: reviewDraft, step: "review" });
                  }}
                />
              </SidePanelShell>
            </div>
          )}
        </div>
      )}
      {enrollment && (
        <SampleEnrollment
          expired={enrollment === "expired"}
          onClose={() => {
            setEnrollment(undefined);
          }}
          onExpire={() => {
            setEnrollment("expired");
          }}
          onRenew={() => {
            setEnrollment("waiting");
          }}
        />
      )}
      {wizard && (
        <NewProjectWizardScreen
          open
          onClose={() => {
            setWizard(undefined);
          }}
          preview={{
            initialDraft: wizard.draft,
            initialStep: wizard.step,
            workspace,
            onCreate: (draft) => {
              setWizard(undefined);
              finish("project");
              setProvision(draft);
            },
          }}
        />
      )}
      {provision && (
        <ProvisioningPreview
          draft={provision}
          onBoard={() => {
            openExample("board");
          }}
        />
      )}
    </>
  );
}
