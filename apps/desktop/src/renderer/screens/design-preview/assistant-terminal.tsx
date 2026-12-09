import {
  CapsuleButton,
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
import { BoardPreview, RunPreview } from "./work.js";

const terminalModes = ["live", "starting", "disconnected", "ended", "refused", "hidden"] as const;
type TerminalMode = (typeof terminalModes)[number];
const sideTools = [
  { id: "terminal", icon: "Terminal", key: "terminalPreview.title" },
  { id: "task", icon: "Board", key: "workPreview.taskDetails" },
  { id: "library", icon: "File Code", key: "nav.library" },
] as const;

export function TerminalPreview(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<TerminalMode>("live");
  const [notice, setNotice] = useState<"paste" | "link" | "directions">();
  const [dock, setDock] = useState<SideWorkspaceDock>("side");
  const [width, setWidth] = useState(430);
  const [height, setHeight] = useState(390);
  const [fromRun, setFromRun] = useState(false);
  const [create, setCreate] = useState(false);
  const [scope, setScope] = useState("workspace");
  const [tabs, setTabs] = useState<readonly WorkspaceTabItem[]>([
    { id: "terminal-1", icon: "Terminal", label: t("terminalPreview.title") },
  ]);
  const [active, setActive] = useState("terminal-1");
  const [sequence, setSequence] = useState(2);
  const [draft, setDraft] = useState("");
  const [lines, setLines] = useState<Record<string, readonly string[]>>({});
  const status = t(`terminalPreview.mode.${mode}`);
  const transcript = lines[active] ?? ["$ git status --short", " M docs/refund-rules.md"];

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
    <div className="dw-review-section">
      <PreviewHeading title={t("terminalPreview.title")} body={t("terminalPreview.body")}>
        <label className="dw-select-field">
          <span>{t("languagesPreview.scenario")}</span>
          <select
            value={mode}
            onChange={(event) => {
              const next = terminalModes.find((value) => value === event.currentTarget.value);
              if (next !== undefined) setMode(next);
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
            setDock(fromRun ? "side" : "bottom");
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
        style={
          {
            "--terminal-width": `${String(width)}px`,
            "--terminal-height": `${String(height)}px`,
          } as React.CSSProperties
        }
      >
        {dock !== "full" && (
          <div className="dw-terminal-preview-backdrop">
            {fromRun ? <RunPreview /> : <BoardPreview />}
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
            }}
            onCloseTab={(id) => {
              const remaining = tabs.filter((tab) => tab.id !== id);
              setTabs(remaining);
              if (id === active && remaining[0] !== undefined) setActive(remaining[0].id);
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
              setDock(dock === "full" ? (fromRun ? "bottom" : "side") : "full");
            }}
            expandLabel={t(dock === "full" ? "terminalPreview.dock" : "terminalPreview.expand")}
          >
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
                  {mode !== "live" && (
                    <InlineAlert
                      tone={mode === "refused" ? "Warning" : "Info"}
                      title={status}
                      body={t(`terminalFrames.state.${mode}`)}
                      {...(mode === "refused"
                        ? {}
                        : {
                            primary: {
                              label: t("controlPlane.action.retry"),
                              onClick: () => {
                                setMode("live");
                              },
                            },
                          })}
                    />
                  )}
                  <Terminal state={mode === "live" ? "Live" : "Read-only"} status={status}>
                    <pre>{transcript.join("\n")}</pre>
                  </Terminal>
                  {mode === "live" && (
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
              notice === "directions"
                ? "terminalFrames.removeDirections"
                : notice === "paste"
                  ? "terminalPreview.paste"
                  : "common.done",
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
            {notice === "link" && <bdi>https://docs.example.test/booking</bdi>}
          </div>
        </ModalShell>
      )}
    </div>
  );
}
