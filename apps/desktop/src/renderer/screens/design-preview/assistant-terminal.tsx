import {
  CapsuleButton,
  Dialog,
  ModalShell,
  EmptyState,
  InlineAlert,
  SideWorkspaceFrame,
  type SideWorkspaceDock,
  type WorkspaceTabItem,
  Terminal,
  TextArea,
  TextField,
  ToolTile,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { PreviewHeading } from "./lifecycle.js";
import { BoardPreview } from "./work.js";
import { RunPreview } from "./run.js";

const terminalModes = [
  "live",
  "starting",
  "disconnected",
  "ended",
  "refused",
  "directions",
  "hidden",
] as const;
type TerminalMode = (typeof terminalModes)[number];
const sideTools = [
  { id: "terminal", icon: "Terminal", key: "terminalPreview.title" },
  { id: "task", icon: "Board", key: "workPreview.taskDetails" },
  { id: "library", icon: "File Code", key: "nav.library" },
] as const;

const projectTranscript = [
  "$ git status -sb",
  "## main...origin/main [ahead 1]",
  " M src/booking/refund.ts",
  "$ ls docs/",
  "  README.md    خطة-الإصدار.md    الفواتير.md",
] as const;

const runTranscript = [
  "$ git status -sb",
  "## agent/ajr-147",
  " M src/booking/refund.ts",
  " M test/refund_partial_spec.ts",
] as const;

const terminalAlerts = {
  disconnected: {
    title: "terminalScenes.disconnected",
    body: "terminalFrames.state.disconnected",
    tone: "Info",
    action: "terminalFrames.newTab",
  },
  ended: {
    title: "terminalScenes.ended",
    body: "terminalFrames.state.ended",
    tone: "Info",
    action: "terminalScenes.startAgain",
  },
  refused: {
    title: "terminalScenes.refused",
    body: "terminalFrames.state.refused",
    tone: "Warning",
    action: "terminalScenes.askApproval",
  },
  directions: {
    title: "terminalScenes.directionsTitle",
    body: "terminalScenes.directionsHelp",
    tone: "Warning",
    action: undefined,
  },
} as const;

function TerminalSessionAlert({
  mode,
  approved,
  onAction,
}: Readonly<{
  mode: TerminalMode;
  approved: boolean;
  onAction: () => void;
}>): React.JSX.Element | null {
  const { t } = useT();
  if (mode === "hidden" || mode === "live" || mode === "starting") return null;
  const { title, body, tone, action } = terminalAlerts[mode];
  const label = mode === "refused" && approved ? "terminalScenes.requested" : action;
  return (
    <InlineAlert
      tone={tone}
      title={t(title)}
      body={t(body)}
      {...(label === undefined ? {} : { primary: { label: t(label), onClick: onAction } })}
    />
  );
}

function terminalOutput(
  mode: TerminalMode,
  transcript: readonly string[],
  starting: string,
): string {
  if (mode === "starting") return starting;
  if (mode === "directions")
    return "$ ls downloads/\n  invoice-[RLO]fdp.exe    notes.txt    تقرير.pdf";
  const output = transcript.join("\n");
  return mode === "ended" ? `${output}\n$ exit 1` : output;
}

const confirmationNotices = {
  link: {
    icon: "Question",
    title: "terminalPreview.linkTitle",
    body: "terminalScenes.linkBody",
    action: "common.open",
  },
  takeover: {
    icon: "Terminal",
    title: "runScenes.takeoverTitle",
    body: "workPreview.takeoverLead",
    action: "workPreview.takeover",
  },
} as const;

const inputNotices = {
  paste: {
    title: "terminalPreview.pasteTitle",
    body: "terminalPreview.pasteBody",
    action: "terminalPreview.paste",
  },
  directions: {
    title: "terminalFrames.directions",
    body: "terminalFrames.directionsBody",
    action: "terminalFrames.removeDirections",
  },
} as const;

type TerminalNoticeKind = keyof typeof confirmationNotices | keyof typeof inputNotices;

function TerminalNotice({
  notice,
  draft,
  onDismiss,
  onCancel,
  onConfirm,
}: Readonly<{
  notice: TerminalNoticeKind;
  draft: string;
  onDismiss: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}>): React.JSX.Element {
  const { t } = useT();

  function handleOpen(open: boolean): void {
    if (!open) onDismiss();
  }

  if (notice === "link" || notice === "takeover") {
    const { icon, title, body, action } = confirmationNotices[notice];
    return (
      <Dialog
        open
        icon={icon}
        title={t(title)}
        body={t(body)}
        onOpenChange={handleOpen}
        actions={
          <>
            <CapsuleButton variant="Plain" onClick={onCancel}>
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton variant="Prominent" onClick={onConfirm}>
              {t(action)}
            </CapsuleButton>
          </>
        }
      >
        {notice === "link" && <bdi dir="ltr">https://docs.example.test/refunds</bdi>}
      </Dialog>
    );
  }

  const { title, body, action } = inputNotices[notice];
  return (
    <ModalShell
      open
      size="520"
      title={t(title)}
      closeLabel={t("common.close")}
      onOpenChange={handleOpen}
      secondaryAction={{ label: t("common.cancel"), onClick: onCancel }}
      primaryAction={{ label: t(action), onClick: onConfirm }}
    >
      <div className="dw-review-section">
        <p>{t(body)}</p>
        {notice === "paste" && (
          <TextArea label={t("terminalPreview.input")} value={draft} readOnly rows={3} dir="ltr" />
        )}
      </div>
    </ModalShell>
  );
}

function terminalLabels(
  mode: TerminalMode,
  active: string,
  readOnly: boolean,
  t: ReturnType<typeof useT>["t"],
): { heading: string; status: string } {
  const heading = t(
    mode === "directions" ? "terminalScenes.directionsTitle" : `terminalPreview.mode.${mode}`,
  );
  if (mode !== "live" && mode !== "directions") return { heading, status: heading };
  return {
    heading,
    status: t(readOnly ? "terminalScenes.runStatus" : "terminalScenes.projectStatus", {
      shell: "zsh",
      folder: active === "run-sample" ? "~/worktrees/ajr-147" : "~/code/ajrly",
      machine: t(
        active === "mini-sample" ? "agentScenes.machine.mini" : "installation.thisMachine",
      ),
    }),
  };
}

function TerminalDisplay({
  mode,
  status,
  transcript,
  readOnly,
  runTab,
  taken,
  onTakeover,
}: Readonly<{
  mode: TerminalMode;
  status: string;
  transcript: readonly string[];
  readOnly: boolean;
  runTab: boolean;
  taken: boolean;
  onTakeover: () => void;
}>): React.JSX.Element | null {
  const { t } = useT();
  if (mode === "refused") return null;
  const live = mode === "live";
  return (
    <div className="dw-terminal-preview-display">
      <Terminal state={live && !readOnly ? "Live" : "Read-only"} status={status}>
        <pre>{terminalOutput(mode, transcript, t("terminalScenes.starting"))}</pre>
      </Terminal>
      {live && runTab && (
        <CapsuleButton className="dw-terminal-preview-takeover" onClick={onTakeover}>
          {t(taken ? "runScenes.handBack" : "workPreview.takeover")}
        </CapsuleButton>
      )}
    </div>
  );
}

export function TerminalPreview(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<TerminalMode>("live");
  const [notice, setNotice] = useState<TerminalNoticeKind>();
  const [dock, setDock] = useState<SideWorkspaceDock>("bottom");
  const [width, setWidth] = useState(430);
  const [height, setHeight] = useState(296);
  const [fromRun, setFromRun] = useState(false);
  const [create, setCreate] = useState(false);
  const [scope, setScope] = useState("workspace");
  const [tabs, setTabs] = useState<readonly WorkspaceTabItem[]>([
    { id: "terminal-1", icon: "Terminal", label: "ajrly" },
    { id: "run-sample", icon: "Terminal", label: t("terminalScenes.runTab", { task: "AJR-147" }) },
    { id: "mini-sample", icon: "Terminal", label: t("agentScenes.machine.mini") },
  ]);
  const [active, setActive] = useState("terminal-1");
  const [sequence, setSequence] = useState(2);
  const [draft, setDraft] = useState("");
  const [lines, setLines] = useState<Record<string, readonly string[]>>({});
  const [resizing, setResizing] = useState(false);
  const [approved, setApproved] = useState(false);
  const [taken, setTaken] = useState(false);
  const [linkConfirmed, setLinkConfirmed] = useState(false);
  const runTab = active === "run-sample";
  const readonly = runTab && !taken;
  const { heading, status } = terminalLabels(mode, active, readonly, t);
  const transcript = lines[active] ?? (runTab ? runTranscript : projectTranscript);

  function actOnSessionAlert(): void {
    if (mode === "refused") setApproved(true);
    else if (mode === "disconnected") setCreate(true);
    else setMode("starting");
  }

  function addTerminal(label: string): void {
    const id = `terminal-${String(sequence)}`;
    setSequence(sequence + 1);
    setTabs([...tabs, { id, icon: "Terminal", label }]);
    setActive(id);
    setCreate(false);
    setMode("starting");
  }

  function append(value: string): void {
    const text = value.trim();
    if (text === "") return;
    setLines({
      ...lines,
      [active]: [...transcript, ...text.split(/\r?\n/).map((line) => `$ ${line}`)],
    });
    setDraft("");
  }

  function confirmNotice(): void {
    if (notice === "takeover") setTaken(true);
    else if (notice === "link") setLinkConfirmed(true);
    else if (notice === "paste") append(draft);
    else if (notice === "directions") setDraft(draft.replace(/\p{Bidi_Control}/gu, ""));
    setNotice(undefined);
  }

  return (
    <div className="dw-review-section dw-terminal-preview-page">
      <PreviewHeading title={t("terminalPreview.title")} body={t("terminalPreview.body")}>
        <label className="dw-select-field">
          <span>{t("languagesPreview.scenario")}</span>
          <select
            value={mode}
            onChange={(event) => {
              const next = terminalModes.find((value) => value === event.currentTarget.value);
              if (next === undefined) return;
              setMode(next);
              setApproved(false);
              setLinkConfirmed(false);
              if (next === "disconnected" || next === "refused") setActive("mini-sample");
              else if (next === "live" || next === "directions") setActive("terminal-1");
            }}
          >
            {terminalModes.map((item) => (
              <option key={item} value={item}>
                {t(`terminalPreview.mode.${item}`)}
              </option>
            ))}
          </select>
        </label>
        <CapsuleButton
          variant="Glass"
          aria-pressed={fromRun}
          onClick={() => {
            setFromRun(!fromRun);
            setDock("bottom");
            setActive(fromRun ? "terminal-1" : "run-sample");
            setMode("live");
          }}
        >
          {t(fromRun ? "nav.board" : "workPreview.runTitle")}
        </CapsuleButton>
        {dock !== "full" && mode !== "hidden" && (
          <label className="dw-select-field">
            <span>{t("terminalFrames.resize")}</span>
            <input
              type="range"
              min={280}
              max={dock === "side" ? 680 : 570}
              value={dock === "side" ? width : height}
              onChange={(event) => {
                const next = Number(event.currentTarget.value);
                if (dock === "side") setWidth(next);
                else setHeight(next);
              }}
            />
          </label>
        )}
      </PreviewHeading>
      <div
        className="dw-terminal-preview-layout"
        data-dock={mode === "hidden" ? "hidden" : dock}
        data-mode={mode}
        data-resizing={resizing || undefined}
        style={
          {
            "--terminal-width": `${String(width)}px`,
            "--terminal-height": `${String(height)}px`,
          } as React.CSSProperties
        }
      >
        {dock !== "full" && (
          <div className="dw-terminal-preview-backdrop">
            {fromRun ? <RunPreview initialTab="terminal" embedded /> : <BoardPreview />}
          </div>
        )}
        {mode === "hidden" ? (
          <EmptyState
            icon="Terminal"
            title={heading}
            body={t("terminalPreview.reopenBody")}
            action={
              <CapsuleButton
                onClick={() => {
                  setMode("live");
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            }
          />
        ) : (
          <SideWorkspaceFrame
            tabs={tabs}
            activeTabId={active}
            onSelectTab={(id) => {
              setActive(id);
              setCreate(false);
              setMode("live");
              setLinkConfirmed(false);
            }}
            onCloseTab={(id) => {
              const remaining = tabs.filter((tab) => tab.id !== id);
              setTabs(remaining);
              if (id === active && remaining[0] !== undefined) setActive(remaining[0].id);
              if (remaining.length === 0) setMode("hidden");
            }}
            onNewTab={() => {
              setCreate(!create);
            }}
            newTabLabel={t("terminalFrames.newTab")}
            dock={dock}
            onToggleDock={() => {
              setDock(dock === "side" ? "bottom" : "side");
            }}
            dockLabel={t("terminalFrames.switchDock")}
            onToggleExpand={() => {
              setDock(dock === "full" ? "bottom" : "full");
            }}
            expandLabel={t(dock === "full" ? "terminalPreview.dock" : "terminalPreview.expand")}
          >
            {dock === "bottom" && mode !== "refused" && (
              <div
                className="dw-terminal-resize-handle"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setResizing(true);
                }}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  setHeight((current) => Math.min(570, Math.max(200, current - event.movementY)));
                }}
                onLostPointerCapture={() => {
                  setResizing(false);
                }}
                aria-hidden="true"
              />
            )}
            <div className="dw-review-section dw-terminal-preview-body">
              {create ? (
                <>
                  <label className="dw-select-field">
                    <span>{t("usageFrames.scope")}</span>
                    <select
                      value={scope}
                      onChange={(event) => {
                        setScope(event.currentTarget.value);
                      }}
                    >
                      {["workspace", "project", "task"].map((id) => (
                        <option key={id} value={id}>
                          {t(`assistantPreview.choice.${id}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="dw-review-actions">
                    {sideTools.map(({ id, icon, key }) => (
                      <ToolTile
                        key={id}
                        icon={icon}
                        label={t(key)}
                        onClick={() => {
                          if (id === "terminal") addTerminal(t(`assistantPreview.choice.${scope}`));
                          else navigateWithinWorkflow(id);
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <TerminalSessionAlert
                    mode={mode}
                    approved={approved}
                    onAction={actOnSessionAlert}
                  />
                  {linkConfirmed && (
                    <InlineAlert tone="Info" title={t("terminalScenes.linkReviewed")} />
                  )}
                  <TerminalDisplay
                    mode={mode}
                    status={status}
                    transcript={transcript}
                    readOnly={readonly}
                    runTab={runTab}
                    taken={taken}
                    onTakeover={() => {
                      if (taken) setTaken(false);
                      else setNotice("takeover");
                    }}
                  />
                  {mode === "starting" && (
                    <CapsuleButton
                      variant="Plain"
                      onClick={() => {
                        setMode("live");
                      }}
                    >
                      {t("terminalScenes.openExample")}
                    </CapsuleButton>
                  )}
                  {mode === "live" && !readonly && (
                    <form
                      className="dw-review-fields"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (/\p{Bidi_Control}/u.test(draft)) setNotice("directions");
                        else append(draft);
                      }}
                    >
                      <TextField
                        label={t("terminalPreview.input")}
                        value={draft}
                        onChange={(event) => {
                          setDraft(event.currentTarget.value);
                        }}
                        dir="ltr"
                      />
                      <div className="dw-review-actions">
                        <CapsuleButton type="submit" disabled={draft.trim() === ""}>
                          {t("terminalPreview.append")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setDraft("git status --short\ngit diff --stat");
                            setNotice("paste");
                          }}
                        >
                          {t("terminalPreview.paste")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setNotice("link");
                          }}
                        >
                          {t("terminalPreview.link")}
                        </CapsuleButton>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </SideWorkspaceFrame>
        )}
      </div>
      {notice !== undefined && (
        <TerminalNotice
          notice={notice}
          draft={draft}
          onDismiss={() => {
            setNotice(undefined);
          }}
          onCancel={() => {
            if (notice === "paste" || notice === "directions") setDraft("");
            setNotice(undefined);
          }}
          onConfirm={confirmNotice}
        />
      )}
    </div>
  );
}
