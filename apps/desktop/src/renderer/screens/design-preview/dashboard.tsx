import {
  CapsuleButton,
  ConfirmationCard,
  DigestCard,
  EmptyState,
  InlineAlert,
  NotificationItem,
  SettingsGroup,
  SettingsRow,
  SideSheetShell,
  Tabs,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const inboxTabs = ["needsYou", "updates", "info"] as const;
type InboxTab = (typeof inboxTabs)[number];
const inboxStates = ["ready", "quiet", "offline", "empty"] as const;
const homeStates = ["ready", "clear", "paused", "offline"] as const;
type InboxState = (typeof inboxStates)[number];
type HomeState = (typeof homeStates)[number];

function QuestionPreview(): React.JSX.Element {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [answer, setAnswer] = useState("");
  return (
    <div className="dw-review-section">
      <NotificationItem
        severity="needs-you"
        title={t("dashboardPreview.questionTitle")}
        body={t("dashboardPreview.question")}
        timestamp="AJR-142"
        read={answer !== ""}
        {...(answer === "" && !editing
          ? {
              actionLabel: t("dashboardPreview.answer"),
              onAction: () => {
                setEditing(true);
              },
            }
          : {})}
      />
      {editing && (
        <form
          className="dw-review-card dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim()) return;
            setAnswer(draft.trim());
            setEditing(false);
          }}
        >
          <TextField
            label={t("dashboardPreview.yourAnswer")}
            autoFocus
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          <div className="dw-review-actions">
            <CapsuleButton type="submit" disabled={!draft.trim()}>
              {t("dashboardPreview.sendAnswer")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setEditing(false);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
          </div>
        </form>
      )}
      {answer && (
        <InlineAlert
          tone="Info"
          title={t("dashboardPreview.answerSaved")}
          body={<span dir="auto">{answer}</span>}
        />
      )}
    </div>
  );
}

export function HomePreview(): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<HomeState>("ready");
  const [confirm, setConfirm] = useState(false);
  const [retro, setRetro] = useState(false);

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.home")}>
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value as HomeState);
            }}
          >
            {homeStates.map((id) => (
              <option key={id} value={id}>
                {t(`dashboardPreview.state.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            if (state === "paused") setState("ready");
            else setConfirm(true);
          }}
        >
          {t(state === "paused" ? "shell.resumeAll" : "shell.pauseAll")}
        </CapsuleButton>
      </PreviewHeading>
      {state === "offline" && (
        <InlineAlert
          tone="Warning"
          title={t("home.offline.reconnecting")}
          body={t("home.offline.body")}
        />
      )}
      {state === "paused" && (
        <InlineAlert tone="Warning" title={t("home.paused.title")} body={t("home.paused.body")} />
      )}
      <div className="dw-review-two-columns">
        <section className="dw-review-section">
          <h2 className="dw-type-title-m">{t("home.needsYou")}</h2>
          {state === "clear" ? (
            <EmptyState
              icon="Check"
              title={t("home.allClear.title")}
              body={t("home.allClear.body", { agents: 0 })}
            />
          ) : (
            <>
              <NotificationItem
                severity="critical"
                title={t("dashboardPreview.merge")}
                body={t("dashboardPreview.mergeProof")}
                timestamp="AJR-142"
                actionLabel={t("common.open")}
                onAction={() => {
                  navigate({ page: "design", screen: "approval" });
                }}
              />
              {state === "offline" ? null : <QuestionPreview />}
            </>
          )}
        </section>
        <div className="dw-review-section">
          <PreviewRows
            title={t("home.runningNow")}
            rows={[
              {
                title: <bdi>AJR-147</bdi>,
                description: t("lifecycle.discussion.subject"),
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
              { title: <bdi>AJR-139</bdi>, description: t("workPreview.pagination") },
            ]}
          />
          <DigestCard
            summary={t("dashboardPreview.digest")}
            byline={t("dashboardPreview.byline")}
            actionLabel={t("dashboardPreview.retro")}
            onAction={() => {
              setRetro(true);
            }}
          />
        </div>
      </div>
      {confirm && (
        <ConfirmationCard
          title={t("shell.pauseAll")}
          description={t("systemPreview.stopBody")}
          confirmLabel={t("shell.pauseAll")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => {
            setConfirm(false);
            setState("paused");
          }}
          onCancel={() => {
            setConfirm(false);
          }}
        />
      )}
      {retro && (
        <SideSheetShell
          open
          title={t("dashboardPreview.retro")}
          closeLabel={t("common.close")}
          onClose={() => {
            setRetro(false);
          }}
        >
          <p>{t("dashboardPreview.retroBody")}</p>
        </SideSheetShell>
      )}
    </div>
  );
}

export function InboxPreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<InboxTab>("needsYou");
  const [state, setState] = useState<InboxState>("ready");
  const [thread, setThread] = useState(false);
  const [delivery, setDelivery] = useState(false);

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("inbox.title")}>
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value as InboxState);
            }}
          >
            {inboxStates.map((id) => (
              <option key={id} value={id}>
                {t(`dashboardPreview.state.${id}`)}
              </option>
            ))}
          </select>
        </label>
      </PreviewHeading>
      <Tabs
        items={inboxTabs.map((id) => ({ id, label: t(`inbox.filter.${id}`) }))}
        selected={tab}
        onSelect={setTab}
        idPrefix="inbox-preview"
        label={t("inbox.title")}
      />
      {state === "quiet" && (
        <InlineAlert
          tone="Info"
          title={t("settingsPreview.field.quiet")}
          body={t("dashboardPreview.quiet")}
        />
      )}
      {state === "offline" && <InlineAlert tone="Warning" title={t("home.offline.reconnecting")} />}
      <section id={`inbox-preview-panel-${tab}`} role="tabpanel" className="dw-review-section">
        {state === "empty" ? (
          <EmptyState
            icon="Bell"
            title={t(`inbox.empty.${tab}.title`)}
            body={t(`inbox.empty.${tab}.body`)}
          />
        ) : (
          <>
            {tab === "needsYou" && (
              <>
                <NotificationItem
                  severity="critical"
                  title={t("dashboardPreview.merge")}
                  body={t("dashboardPreview.mergeProof")}
                  timestamp="AJR-142"
                  actionLabel={t("common.open")}
                  onAction={() => {
                    navigate({ page: "design", screen: "approval" });
                  }}
                />
                {state !== "offline" && <QuestionPreview />}
              </>
            )}
            {tab === "updates" && (
              <>
                <NotificationItem
                  severity="update"
                  title={t("dashboardPreview.mergeReady")}
                  body={t("workPreview.pagination")}
                  timestamp="AJR-139"
                  actionLabel={t("dashboardPreview.delivery")}
                  onAction={() => {
                    setDelivery(true);
                  }}
                />
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setThread(!thread);
                  }}
                >
                  {t("inbox.thread.more", { count: 3, task: "AJR-139" })}
                </CapsuleButton>
                {thread && (
                  <PreviewRows
                    title={t("inbox.filter.updates")}
                    rows={[
                      { title: t("dashboardPreview.checks") },
                      { title: t("workPreview.pagination") },
                      { title: t("dashboardPreview.review") },
                    ]}
                  />
                )}
              </>
            )}
            {tab === "info" && (
              <NotificationItem
                severity="info"
                title={t("dashboardPreview.guidance")}
                body={t("dashboardPreview.quiet")}
                timestamp="14:02"
              />
            )}
          </>
        )}
      </section>
      {delivery && (
        <SideSheetShell
          open
          title={t("dashboardPreview.delivery")}
          closeLabel={t("common.close")}
          onClose={() => {
            setDelivery(false);
          }}
        >
          <PreviewRows
            title={t("dashboardPreview.delivery")}
            rows={[
              { title: t("settingsPreview.channel.inApp"), end: <bdi>14:02</bdi> },
              { title: t("settingsPreview.channel.push"), end: <bdi>14:02</bdi> },
              { title: t("settingsPreview.channel.telegram"), end: <bdi>14:03</bdi> },
              {
                title: t("settingsPreview.channel.email"),
                description: t("dashboardPreview.held"),
              },
            ]}
          />
        </SideSheetShell>
      )}
    </div>
  );
}

const setupSteps = ["devices", "machines", "accounts", "host", "project", "overview"] as const;
const setupProviders = ["github", "gitlab", "local"] as const;
type SetupStep = (typeof setupSteps)[number];
type SetupProvider = (typeof setupProviders)[number];

export function WorkspaceSetupPreview(): React.JSX.Element {
  const { t } = useT();
  const [step, setStep] = useState<SetupStep>("host");
  const [provider, setProvider] = useState<SetupProvider>("github");
  const [failure, setFailure] = useState(false);
  const [branch, setBranch] = useState("main");

  function goNext(): void {
    const next = setupSteps[setupSteps.indexOf(step) + 1];
    if (next !== undefined) setStep(next);
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("dashboardPreview.setup")} />
      <Tabs
        items={setupSteps.map((id) => ({ id, label: t(`dashboardPreview.setup.${id}`) }))}
        selected={step}
        onSelect={setStep}
        idPrefix="workspace-setup"
        label={t("dashboardPreview.setup")}
      />
      <div className="dw-review-section" role="tabpanel" id={`workspace-setup-panel-${step}`}>
        {step === "host" && (
          <>
            <p>{t("dashboardPreview.hostLead")}</p>
            <SettingsGroup>
              {setupProviders.map((id) => (
                <SettingsRow
                  key={id}
                  icon={id === "local" ? "Folder" : "Globe"}
                  label={t(`dashboardPreview.provider.${id}`)}
                  control={
                    <input
                      type="radio"
                      checked={provider === id}
                      name="host-provider"
                      aria-label={t(`dashboardPreview.provider.${id}`)}
                      onChange={() => {
                        setProvider(id);
                        setFailure(false);
                      }}
                    />
                  }
                />
              ))}
            </SettingsGroup>
            <TextField
              label={t("dashboardPreview.defaultBranch")}
              value={branch}
              onChange={(event) => {
                setBranch(event.target.value);
              }}
              dir="ltr"
            />
            {failure && (
              <InlineAlert
                tone="Warning"
                title={t("dashboardPreview.hostError")}
                body={t("dashboardPreview.hostErrorBody")}
              />
            )}
            <div className="dw-review-actions">
              <CapsuleButton
                onClick={() => {
                  setFailure(false);
                  goNext();
                }}
              >
                {t(failure ? "management.retry" : "common.continue")}
              </CapsuleButton>
              {provider !== "local" && !failure && (
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setFailure(true);
                  }}
                >
                  {t("dashboardPreview.hostFailure")}
                </CapsuleButton>
              )}
            </div>
          </>
        )}
        {step === "project" && (
          <div className="dw-review-actions">
            <CapsuleButton
              onClick={() => {
                navigate({ page: "new-project" });
              }}
            >
              {t("wizard.title")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                navigate({ page: "design", screen: "assistant" });
              }}
            >
              {t("assistant.ask")}
            </CapsuleButton>
          </div>
        )}
        {step === "overview" && (
          <div className="dw-preview-kpis">
            {(["board", "agents", "usage"] as const).map((page) => (
              <CapsuleButton
                key={page}
                variant="Glass"
                onClick={() => {
                  navigate({ page: "design", screen: page });
                }}
              >
                {t(`nav.${page}`)}
              </CapsuleButton>
            ))}
          </div>
        )}
        {(step === "devices" || step === "accounts" || step === "machines") && (
          <PreviewRows
            title={t(`dashboardPreview.setup.${step}`)}
            rows={[
              {
                title: t(`dashboardPreview.setup.${step}Summary`),
                end: <CapsuleButton onClick={goNext}>{t("common.continue")}</CapsuleButton>,
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
