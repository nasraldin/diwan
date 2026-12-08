import {
  CapsuleButton,
  InlineAlert,
  Kbd,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tabs,
  TextArea,
  TextField,
  Toggle,
  type IconName,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { PreviewRows } from "./lifecycle.js";

function SettingsPane({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>): React.JSX.Element {
  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{title}</h3>
      </header>
      {children}
    </div>
  );
}

const switches = {
  assistant: [
    ["memory", true],
    ["privateChats", false],
  ],
  notch: [
    ["showNotch", true],
    ["followAccent", true],
    ["notchRuns", true],
  ],
  preview: [
    ["thoroughReview", false],
    ["forecasts", false],
  ],
} as const;
type PreferenceGroup = keyof typeof switches;
type Preference = (typeof switches)[PreferenceGroup][number][0];

export function MoreSettingsExamples({
  section,
}: Readonly<{ section: PreferenceGroup }>): React.JSX.Element {
  const { t } = useT();
  const [values, setValues] = useState<Partial<Record<Preference, boolean>>>({});
  const [instructions, setInstructions] = useState("");
  const [editor, setEditor] = useState<"instruction" | "memory" | "feedback">();
  const [effort, setEffort] = useState("balanced");

  return (
    <SettingsPane title={t(`extraSettings.${section}`)}>
      <SettingsGroup>
        {switches[section].map(([id, initial]) => (
          <SettingsRow
            key={id}
            icon={section === "notch" ? "Eye" : "Sliders"}
            label={t(`extraSettings.toggle.${id}`)}
            control={
              <Toggle
                label={t(`extraSettings.toggle.${id}`)}
                checked={values[id] ?? initial}
                onChange={(value) => {
                  setValues({ ...values, [id]: value });
                }}
              />
            }
          />
        ))}
        {section === "assistant" && (
          <>
            <SettingsRow
              icon="Message"
              label={t("extraSettings.instructions")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setEditor("instruction");
                  }}
                >
                  {t("wizard.review.edit")}
                </CapsuleButton>
              }
            />
            <SettingsRow
              icon="Eye"
              label={t("extraSettings.remembers")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setEditor("memory");
                  }}
                >
                  {t("approvalPreview.review")}
                </CapsuleButton>
              }
            />
            <SettingsRow
              icon="Sliders"
              label={t("assistantPreview.control.effort")}
              control={
                <select
                  aria-label={t("assistantPreview.control.effort")}
                  value={effort}
                  onChange={(event) => {
                    setEffort(event.target.value);
                  }}
                >
                  {["fast", "balanced", "deep"].map((name) => (
                    <option value={name} key={name}>
                      {t(`assistantPreview.choice.${name}`)}
                    </option>
                  ))}
                </select>
              }
            />
          </>
        )}
        {section === "notch" && (
          <SettingsRow
            icon="Eye"
            label={t("appearance.character.label")}
            control={
              <select aria-label={t("appearance.character.label")}>
                <option>{t("assistant.name")}</option>
                <option>{t("extraSettings.notchCharacter")}</option>
              </select>
            }
          />
        )}
        {section === "preview" && (
          <SettingsRow
            icon="Message"
            label={t("extraSettings.report")}
            control={
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setEditor("feedback");
                }}
              >
                {t("extraSettings.report")}
              </CapsuleButton>
            }
          />
        )}
      </SettingsGroup>
      <ModalShell
        open={editor !== undefined}
        onOpenChange={() => {
          setEditor(undefined);
        }}
        title={t(
          editor === "memory"
            ? "extraSettings.remembers"
            : editor === "feedback"
              ? "extraSettings.report"
              : "extraSettings.instructions",
        )}
        size="568"
        closeLabel={t("common.close")}
      >
        {editor === "instruction" && (
          <div className="dw-review-fields">
            <TextArea
              rows={5}
              value={instructions}
              label={t("extraSettings.instructions")}
              onChange={(event) => {
                setInstructions(event.target.value);
              }}
            />
            <CapsuleButton
              onClick={() => {
                setEditor(undefined);
              }}
            >
              {t("common.save")}
            </CapsuleButton>
          </div>
        )}
        {editor === "memory" && (
          <div className="dw-review-section">
            <PreviewRows
              title={t("extraSettings.remembers")}
              rows={[
                { title: t("desktopTheme.samplePrompt") },
                { title: t("extraSettings.memorySample") },
              ]}
            />
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                void desktop.dialog.saveText(
                  "assistant-preferences.txt",
                  t("extraSettings.memorySample"),
                );
              }}
            >
              {t("languagesPreview.export")}
            </CapsuleButton>
          </div>
        )}
        {editor === "feedback" && (
          <div className="dw-review-fields">
            <TextArea label={t("extensionExamples.skillDescription")} rows={4} />
            <CapsuleButton
              onClick={() => {
                setEditor(undefined);
              }}
            >
              {t("common.done")}
            </CapsuleButton>
          </div>
        )}
      </ModalShell>
    </SettingsPane>
  );
}

const shortcutRows = [
  { key: "shortcuts.askAssistant", chord: "⌘J" },
  { key: "shortcuts.commandPalette", chord: "⌘K" },
  { key: "shortcuts.pauseAll", chord: "⌘⇧P" },
  { key: "shortcuts.newProject", chord: "⌘N" },
] as const;
type ShortcutKey = (typeof shortcutRows)[number]["key"];

export function ShortcutExamples(): React.JSX.Element {
  const { t } = useT();
  const [current, setCurrent] = useState<Partial<Record<ShortcutKey, string>>>({});
  const [editing, setEditing] = useState<ShortcutKey>();
  const [draft, setDraft] = useState("");
  const [reserved, setReserved] = useState(false);
  const available = shortcutRows.find(({ key }) => key === editing);
  const conflict = shortcutRows.find(
    ({ key, chord }) => key !== editing && (current[key] ?? chord) === draft,
  );
  return (
    <SettingsPane title={t("prefs.nav.shortcuts")}>
      <SettingsGroup>
        {shortcutRows.map(({ key, chord }) => (
          <SettingsRow
            key={key}
            icon="Terminal"
            label={t(key)}
            control={
              <div className="dw-review-actions">
                {current[key] === "" ? t("mode.off") : <Kbd>{current[key] ?? chord}</Kbd>}
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setEditing(key);
                    setDraft("");
                    setReserved(false);
                  }}
                >
                  {t("wizard.review.edit")}
                </CapsuleButton>
              </div>
            }
          />
        ))}
      </SettingsGroup>
      <ModalShell
        open={available !== undefined}
        onOpenChange={() => {
          setEditing(undefined);
        }}
        title={available ? t(available.key) : ""}
        size="568"
        closeLabel={t("common.close")}
      >
        {available && (
          <div className="dw-review-fields">
            <TextField
              value={draft}
              readOnly
              label={t("extraSettings.shortcutNew")}
              placeholder={t("extraSettings.shortcutHint")}
              dir="ltr"
              onKeyDown={(event) => {
                if (event.key.length !== 1 || !(event.metaKey || event.ctrlKey || event.altKey))
                  return;
                event.preventDefault();
                event.stopPropagation();
                const key = event.key.toUpperCase();
                setReserved(
                  event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey &&
                    !event.altKey &&
                    ["Q", "W", "H"].includes(key),
                );
                setDraft(
                  [
                    event.metaKey ? "⌘" : "",
                    event.ctrlKey ? "⌃" : "",
                    event.altKey ? "⌥" : "",
                    event.shiftKey ? "⇧" : "",
                    key,
                  ].join(""),
                );
              }}
            />
            {reserved && <InlineAlert tone="Warning" title={t("extraSettings.reserved")} />}
            {conflict && !reserved && (
              <InlineAlert
                tone="Warning"
                title={t("extraSettings.shortcutConflict", { shortcut: t(conflict.key) })}
              />
            )}
            <div className="dw-review-actions">
              <CapsuleButton
                disabled={draft === "" || reserved}
                onClick={() => {
                  const next = { ...current, [available.key]: draft };
                  if (conflict) next[conflict.key] = "";
                  setCurrent(next);
                  setEditing(undefined);
                }}
              >
                {t(conflict ? "extraSettings.saveAnyway" : "common.save")}
              </CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setCurrent({ ...current, [available.key]: "" });
                  setEditing(undefined);
                }}
              >
                {t("extraSettings.turnOff")}
              </CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setCurrent({ ...current, [available.key]: available.chord });
                  setEditing(undefined);
                }}
              >
                {t("designPreview.reset")}
              </CapsuleButton>
            </div>
          </div>
        )}
      </ModalShell>
    </SettingsPane>
  );
}

export function SecuritySettingsExamples(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<"passkeys" | "devices" | "history">("passkeys");
  const [pair, setPair] = useState<"method" | "code">();
  const [requireSignIn, setRequireSignIn] = useState(false);
  const [device, setDevice] = useState(true);
  const [passkeys, setPasskeys] = useState(1);
  return (
    <SettingsPane title={t("prefs.nav.security")}>
      <Tabs
        label={t("prefs.nav.security")}
        idPrefix="security-settings-example"
        selected={tab}
        onSelect={setTab}
        items={[
          { id: "passkeys", label: t("prefs.security.passkeys") },
          { id: "devices", label: t("prefs.nav.devices") },
          { id: "history", label: t("extraSettings.securityHistory") },
        ]}
      />
      <div
        role="tabpanel"
        id={`security-settings-example-panel-${tab}`}
        className="dw-review-section"
      >
        {tab === "passkeys" && (
          <SettingsGroup>
            <SettingsRow
              label={t("prefs.security.passkeys")}
              icon="Shield"
              description={t("prefs.security.passkeysCount", { count: passkeys })}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setRequireSignIn(true);
                  }}
                >
                  {t("extraSettings.addPasskey")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
        )}
        {tab === "devices" && (
          <>
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setPair("method");
              }}
            >
              {t("extraSettings.pairDevice")}
            </CapsuleButton>
            <PreviewRows
              title={t("prefs.nav.devices")}
              rows={[
                { title: t("signIn.thisMac"), description: t("installation.active") },
                ...(device
                  ? [
                      {
                        title: "iPhone",
                        end: (
                          <CapsuleButton
                            variant="Glass"
                            onClick={() => {
                              setDevice(false);
                            }}
                          >
                            {t("signIn.action.signOut")}
                          </CapsuleButton>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </>
        )}
        {tab === "history" && (
          <PreviewRows
            title={t("extraSettings.securityHistory")}
            rows={[
              {
                title: t("extraSettings.passkeyEvent"),
                description: t("signIn.thisMac"),
                end: <bdi>09:02</bdi>,
              },
              {
                title: t("extraSettings.lockEvent"),
                description: t("signIn.thisMac"),
                end: <bdi>12:40</bdi>,
              },
              { title: t("signIn.wrongPassword"), end: <bdi>21:14</bdi> },
            ]}
          />
        )}
      </div>
      <ModalShell
        open={requireSignIn}
        children={null}
        onOpenChange={setRequireSignIn}
        title={t("extraSettings.signAgain")}
        subtitle={t("extraSettings.signAgainBody")}
        size="358"
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("signIn.submit"),
          onClick: () => {
            setPasskeys(passkeys + 1);
            setRequireSignIn(false);
          },
        }}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setRequireSignIn(false);
          },
        }}
      />
      <ModalShell
        open={pair !== undefined}
        onOpenChange={() => {
          setPair(undefined);
        }}
        title={t("extraSettings.pairDevice")}
        size="568"
        closeLabel={t("common.close")}
      >
        {pair === "method" && (
          <CapsuleButton
            onClick={() => {
              setPair("code");
            }}
          >
            {t("extraSettings.showCode")}
          </CapsuleButton>
        )}
        {pair === "code" && (
          <div className="dw-review-section">
            <p>{t("extraSettings.pairBody")}</p>
            <bdi className="dw-type-mono-l" dir="ltr">
              7Q4-K2M
            </bdi>
            <InlineAlert tone="Info" title={t("extraSettings.waitPair")} />
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setPair(undefined);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
          </div>
        )}
      </ModalShell>
    </SettingsPane>
  );
}

export function DataSettingsExamples(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<"privacy" | "storage" | "activity">("privacy");
  const [dialog, setDialog] = useState<"erase" | "cleanup">();
  const [confirm, setConfirm] = useState("");
  const [cleared, setCleared] = useState(false);
  const [filter, setFilter] = useState("all");
  const records = [
    { name: t("desktopPolicy.changed"), section: "policy", when: "14:02" },
    { name: t("extraSettings.passkeyEvent"), section: "security", when: "09:02" },
  ];
  const rows: readonly { id: string; icon: IconName; size: string }[] = [
    { id: "logs", icon: "Activity", size: cleared ? "5.6 GB" : "6.8 GB" },
    { id: "artifacts", icon: "File Code", size: "3.2 GB" },
    { id: "backups", icon: "Folder", size: "4.9 GB" },
  ];
  return (
    <SettingsPane title={t("prefs.nav.privacy")}>
      <Tabs
        label={t("prefs.nav.privacy")}
        idPrefix="data-settings-example"
        selected={tab}
        onSelect={setTab}
        items={[
          { id: "privacy", label: t("prefs.nav.privacy") },
          { id: "storage", label: t("extraSettings.storage") },
          { id: "activity", label: t("extraSettings.activity") },
        ]}
      />
      <div className="dw-review-section" role="tabpanel" id={`data-settings-example-panel-${tab}`}>
        {tab === "privacy" && (
          <SettingsGroup>
            <SettingsRow
              icon="Folder"
              label={t("extraSettings.storage")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setTab("storage");
                  }}
                >
                  {t("workPreview.details")}
                </CapsuleButton>
              }
            />
            <SettingsRow
              icon="Lock"
              label={t("extraSettings.erase")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setDialog("erase");
                    setConfirm("");
                  }}
                >
                  {t("extraSettings.erase")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
        )}
        {tab === "storage" && (
          <>
            <SectionHeader label={t("extraSettings.storage")} />
            <SettingsGroup>
              {rows.map(({ id, icon, size }) => (
                <SettingsRow
                  key={id}
                  icon={icon}
                  label={t(`extraSettings.storage.${id}`)}
                  control={<bdi dir="ltr">{size}</bdi>}
                />
              ))}
            </SettingsGroup>
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setDialog("cleanup");
              }}
            >
              {t("systemControls.clean")}
            </CapsuleButton>
          </>
        )}
        {tab === "activity" && (
          <>
            <label>
              {t("extraSettings.activity")}{" "}
              <select
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                }}
              >
                <option value="all">{t("management.library.all")}</option>
                <option value="policy">{t("desktopPolicy.rules")}</option>
                <option value="security">{t("prefs.nav.security")}</option>
              </select>
            </label>
            <PreviewRows
              title={t("extraSettings.activity")}
              rows={records
                .filter(({ section }) => filter === "all" || section === filter)
                .map(({ name, when }) => ({ title: name, end: <bdi>{when}</bdi> }))}
            />
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                void desktop.dialog.saveText(
                  "diwan-example-activity.txt",
                  records.map(({ name, when }) => `${when} ${name}`).join("\n"),
                );
              }}
            >
              {t("languagesPreview.export")}
            </CapsuleButton>
          </>
        )}
      </div>
      <ModalShell
        open={dialog !== undefined}
        onOpenChange={() => {
          setDialog(undefined);
        }}
        title={t(dialog === "erase" ? "extraSettings.erase" : "systemControls.clean")}
        size="568"
        closeLabel={t("common.close")}
      >
        <div className="dw-review-section">
          <InlineAlert tone="Warning" title={t("settingsPreview.sample")} />
          {dialog === "erase" && (
            <TextField
              label={t("extraSettings.eraseConfirm", { word: "erase" })}
              value={confirm}
              dir="ltr"
              onChange={(event) => {
                setConfirm(event.target.value);
              }}
            />
          )}
          <div className="dw-review-actions">
            <CapsuleButton
              disabled={dialog === "erase" && confirm.trim() !== "erase"}
              onClick={() => {
                setCleared(true);
                setDialog(undefined);
                setTab("storage");
              }}
            >
              {t(dialog === "erase" ? "extraSettings.erase" : "systemControls.clean")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setDialog(undefined);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
          </div>
        </div>
      </ModalShell>
    </SettingsPane>
  );
}
