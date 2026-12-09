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
import { navigate } from "../../route.js";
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

export function TerminalPreview(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<TerminalMode>("live");
  const [notice, setNotice] = useState<"paste" | "link" | "directions" | "takeover">();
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
  const status = t(
    mode === "directions" ? "terminalScenes.directionsTitle" : `terminalPreview.mode.${mode}`,
  );
  const transcript = lines[active] ?? [
    "$ git status -sb",
    runTab ? "## agent/ajr-147" : "## main...origin/main [ahead 1]",
    " M src/booking/refund.ts",
    runTab ? " M test/refund_partial_spec.ts" : "$ ls docs/",
    ...(runTab ? [] : ["  README.md    خطة-الإصدار.md    الفواتير.md"]),
  ];
  const terminalStatus =
    mode === "live" || mode === "directions"
      ? t(readonly ? "terminalScenes.runStatus" : "terminalScenes.projectStatus", {
          shell: "zsh",
          folder: runTab ? "~/worktrees/ajr-147" : "~/code/ajrly",
          machine: t(
            active === "mini-sample" ? "agentScenes.machine.mini" : "installation.thisMachine",
          ),
        })
      : status;
  const stateText =
    mode === "disconnected"
      ? "terminalScenes.disconnected"
      : mode === "ended"
        ? "terminalScenes.ended"
        : mode === "refused"
          ? "terminalScenes.refused"
          : mode === "directions"
            ? "terminalScenes.directionsTitle"
            : `terminalPreview.mode.${mode}`;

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
            title={status}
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
                          else navigate({ page: "design", screen: id });
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {mode !== "live" && mode !== "starting" && (
                    <InlineAlert
                      tone={mode === "refused" || mode === "directions" ? "Warning" : "Info"}
                      title={t(stateText)}
                      body={t(
                        mode === "directions"
                          ? "terminalScenes.directionsHelp"
                          : `terminalFrames.state.${mode}`,
                      )}
                      {...(mode === "directions"
                        ? {}
                        : {
                            primary: {
                              label: t(
                                mode === "refused"
                                  ? approved
                                    ? "terminalScenes.requested"
                                    : "terminalScenes.askApproval"
                                  : mode === "ended"
                                    ? "terminalScenes.startAgain"
                                    : "terminalFrames.newTab",
                              ),
                              onClick: () => {
                                if (mode === "refused") setApproved(true);
                                else if (mode === "disconnected") setCreate(true);
                                else setMode("starting");
                              },
                            },
                          })}
                    />
                  )}
                  {linkConfirmed && (
                    <InlineAlert tone="Info" title={t("terminalScenes.linkReviewed")} />
                  )}
                  {mode !== "refused" && (
                    <div className="dw-terminal-preview-display">
                      <Terminal
                        state={mode === "live" && !readonly ? "Live" : "Read-only"}
                        status={terminalStatus}
                      >
                        <pre>
                          {mode === "starting"
                            ? t("terminalScenes.starting")
                            : mode === "directions"
                              ? "$ ls downloads/\n  invoice-[RLO]fdp.exe    notes.txt    تقرير.pdf"
                              : `${transcript.join("\n")}${mode === "ended" ? "\n$ exit 1" : ""}`}
                        </pre>
                      </Terminal>
                      {mode === "live" && runTab && (
                        <CapsuleButton
                          className="dw-terminal-preview-takeover"
                          onClick={() => {
                            if (taken) setTaken(false);
                            else setNotice("takeover");
                          }}
                        >
                          {t(taken ? "runScenes.handBack" : "workPreview.takeover")}
                        </CapsuleButton>
                      )}
                    </div>
                  )}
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
      {(notice === "link" || notice === "takeover") && (
        <Dialog
          open
          icon={notice === "takeover" ? "Terminal" : "Question"}
          title={t(notice === "takeover" ? "runScenes.takeoverTitle" : "terminalPreview.linkTitle")}
          body={t(notice === "takeover" ? "workPreview.takeoverLead" : "terminalScenes.linkBody")}
          onOpenChange={(open) => {
            if (!open) setNotice(undefined);
          }}
          actions={
            <>
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setNotice(undefined);
                }}
              >
                {t("common.cancel")}
              </CapsuleButton>
              <CapsuleButton
                variant="Prominent"
                onClick={() => {
                  if (notice === "takeover") setTaken(true);
                  if (notice === "link") setLinkConfirmed(true);
                  setNotice(undefined);
                }}
              >
                {t(notice === "takeover" ? "workPreview.takeover" : "common.open")}
              </CapsuleButton>
            </>
          }
        >
          {notice === "link" && <bdi dir="ltr">https://docs.example.test/refunds</bdi>}
        </Dialog>
      )}
      {(notice === "paste" || notice === "directions") && (
        <ModalShell
          open
          size="520"
          title={t(
            notice === "directions"
              ? "terminalFrames.directions"
              : `terminalPreview.${notice}Title`,
          )}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setNotice(undefined);
          }}
          secondaryAction={{
            label: t("common.cancel"),
            onClick: () => {
              setDraft("");
              setNotice(undefined);
            },
          }}
          primaryAction={{
            label: t(
              notice === "directions" ? "terminalFrames.removeDirections" : "terminalPreview.paste",
            ),
            onClick: () => {
              if (notice === "paste") append(draft);
              if (notice === "directions") setDraft(draft.replace(/\p{Bidi_Control}/gu, ""));
              setNotice(undefined);
            },
          }}
        >
          <div className="dw-review-section">
            <p>
              {t(
                notice === "directions"
                  ? "terminalFrames.directionsBody"
                  : `terminalPreview.${notice}Body`,
              )}
            </p>
            {notice === "paste" && (
              <TextArea
                label={t("terminalPreview.input")}
                value={draft}
                readOnly
                rows={3}
                dir="ltr"
              />
            )}
          </div>
        </ModalShell>
      )}
    </div>
  );
}
