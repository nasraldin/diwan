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
import { SettingsChoice, SettingsConfirm, SettingsExampleToggle } from "./settings-controls.js";

function SettingsPane({
  title,
  description,
  children,
}: Readonly<{ title: string; description?: string; children: ReactNode }>): React.JSX.Element {
  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{title}</h3>
        {description && <p className="dw-text-secondary">{description}</p>}
      </header>
      {children}
    </div>
  );
}

type PreferenceGroup = "assistant" | "notch" | "preview";

export function MoreSettingsExamples({
  section,
}: Readonly<{ section: PreferenceGroup }>): React.JSX.Element {
  const { t } = useT();
  const [instructions, setInstructions] = useState("");
  const [editor, setEditor] = useState<"instruction" | "memory" | "feedback" | "reasoning">();
  const [levels, setLevels] = useState<ReadonlySet<string>>(new Set(["fast", "balanced"]));
  const choices = (options: Readonly<Record<string, string>>) =>
    Object.entries(options).map(([value, key]) => ({ value, label: t(key) }));

  return (
    <SettingsPane
      title={t(`extraSettings.${section}`)}
      description={t(`settingsDialog.${section}Lead`)}
    >
      {section === "assistant" && (
        <>
          <SectionHeader label={t("settingsDialog.instructions")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extraSettings.instructions")}
              description={t("settingsDialog.instructionsHelp")}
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
          </SettingsGroup>
          <SectionHeader label={t("settingsDialog.memory")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extraSettings.remembers")}
              description={t("settingsDialog.memoryHelp")}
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
            <SettingsExampleToggle initial label={t("extraSettings.toggle.memory")} />
            <SettingsRow
              label={t("settingsDialog.exportMemory")}
              control={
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
              }
            />
          </SettingsGroup>
          <SectionHeader label={t("prefs.nav.privacy")} />
          <SettingsGroup>
            <SettingsExampleToggle
              initial
              label={t("extraSettings.toggle.privateChats")}
              description={t("settingsDialog.privateHelp")}
            />
          </SettingsGroup>
          <SectionHeader label={t("settingsDialog.composer")} />
          <SettingsGroup>
            <SettingsRow
              label={t("settingsDialog.reasoning")}
              description={t("settingsDialog.reasoningHelp")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setEditor("reasoning");
                  }}
                >
                  {t("settingsDialog.choose")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
        </>
      )}
      {section === "notch" && (
        <SettingsGroup>
          <SettingsExampleToggle initial label={t("extraSettings.toggle.showNotch")} />
          <SettingsChoice
            label={t("appearance.character.label")}
            choices={choices({ robot: "assistant.name", cat: "extraSettings.notchCharacter" })}
          />
          <SettingsChoice
            label={t("settingsDialog.notchTheme")}
            choices={choices({
              accent: "extraSettings.toggle.followAccent",
              light: "appearance.theme.light",
              dark: "appearance.theme.dark",
            })}
          />
          <SettingsChoice
            label={t("settingsDialog.notchShows")}
            choices={choices({
              all: "settingsDialog.notchRuns",
              approvals: "settingsDialog.notchApprovals",
            })}
          />
        </SettingsGroup>
      )}
      {section === "preview" && (
        <>
          <SettingsGroup>
            <SettingsExampleToggle
              label={t("extraSettings.toggle.thoroughReview")}
              description={t("settingsDialog.reviewHelp")}
            />
            <SettingsExampleToggle
              label={t("extraSettings.toggle.forecasts")}
              description={t("settingsDialog.forecastHelp")}
            />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsRow
              label={t("extraSettings.report")}
              description={t("settingsDialog.reportHelp")}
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
          </SettingsGroup>
        </>
      )}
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
              : editor === "reasoning"
                ? "settingsDialog.reasoning"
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
        {editor === "reasoning" && (
          <SettingsGroup>
            {["fast", "balanced", "deep"].map((id) => {
              const label = t(`assistantPreview.choice.${id}`);
              return (
                <SettingsRow
                  key={id}
                  label={label}
                  control={
                    <Toggle
                      label={label}
                      checked={levels.has(id)}
                      onChange={(checked) => {
                        const next = new Set(levels);
                        if (checked) next.add(id);
                        else next.delete(id);
                        setLevels(next);
                      }}
                    />
                  }
                />
              );
            })}
          </SettingsGroup>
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
  { key: "shortcuts.commandPalette", chord: "⌘K" },
  { key: "shortcuts.askAssistant", chord: "⌘J" },
  { key: "shortcuts.pauseAll", chord: "⌘⇧P" },
  { key: "shortcuts.toggleSidebar", chord: "⌘\\" },
  { key: "shortcuts.openSettings", chord: "⌘," },
  { key: "settingsDialog.showShortcuts", chord: "⌘/" },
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
    <SettingsPane
      title={t(available ? "settingsDialog.editShortcut" : "prefs.nav.shortcuts")}
      description={available ? t(available.key) : t("settingsDialog.shortcutLead")}
    >
      {!available && (
        <>
          <SectionHeader label={t("settingsDialog.sendWith")} />
          <SettingsGroup>
            <SettingsChoice
              label={t("settingsDialog.sendWith")}
              description={t("settingsDialog.sendHelp")}
              choices={[
                { value: "enter", label: "↵" },
                { value: "command", label: "⌘↵" },
              ]}
            />
          </SettingsGroup>
          <SectionHeader label={t("settingsDialog.appKeys")} />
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
          <SettingsGroup>
            <SettingsRow
              label={t("settingsDialog.resetShortcuts")}
              description={t("settingsDialog.resetShortcutsHelp")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setCurrent({});
                  }}
                >
                  {t("settingsDialog.reset")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
        </>
      )}
      {available && (
        <div className="dw-review-fields">
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setEditing(undefined);
            }}
          >
            {t("common.back")}
          </CapsuleButton>
          <SettingsGroup>
            <SettingsRow
              label={t("settingsDialog.currentShortcut")}
              control={<Kbd>{current[available.key] ?? available.chord}</Kbd>}
            />
          </SettingsGroup>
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
    </SettingsPane>
  );
}

export function SecuritySettingsExamples({
  showDevices = false,
}: Readonly<{ showDevices?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [pane, setPane] = useState<"passkeys" | "devices" | "history" | undefined>(
    showDevices ? "devices" : undefined,
  );
  const [pair, setPair] = useState<"method" | "code">();
  const [requireSignIn, setRequireSignIn] = useState(false);
  const [remoteDevices, setRemoteDevices] = useState(["iPhone", "MacBook"]);
  const [passkeys, setPasskeys] = useState(["MacBook Pro · Touch ID", "iPhone"]);
  const [passkeyOnly, setPasskeyOnly] = useState(false);
  const [rename, setRename] = useState<number>();
  const [name, setName] = useState("");
  const [history, setHistory] = useState("all");
  const [details, setDetails] = useState<"password" | "codes">();
  const title =
    pane === "passkeys"
      ? "prefs.security.passkeys"
      : pane === "devices"
        ? "settingsDialog.devicesSessions"
        : pane === "history"
          ? "extraSettings.securityHistory"
          : "prefs.nav.security";
  const add = () => {
    setRequireSignIn(true);
  };
  const open = (label: string, action: () => void) => (
    <CapsuleButton variant="Glass" onClick={action}>
      {t(label)}
    </CapsuleButton>
  );
  return (
    <SettingsPane
      title={t(title)}
      description={pane ? t("prefs.nav.security") : t("settingsDialog.securityLead")}
    >
      {pane && (
        <div>
          {open("common.back", () => {
            setPane(undefined);
          })}
        </div>
      )}
      {!pane && (
        <>
          <SectionHeader label={t("settingsDialog.recommend")} />
          <SettingsGroup>
            <SettingsRow
              label={t("settingsDialog.secondPasskey")}
              description={t("settingsDialog.secondPasskeyHelp")}
              control={open("settingsDialog.add", add)}
            />
          </SettingsGroup>
          <SectionHeader label={t("signIn.submit")} />
          <SettingsGroup>
            <SettingsRow
              label={t("prefs.security.passkeys")}
              description={t("prefs.security.passkeysCount", { count: passkeys.length })}
              control={open("settingsDialog.manage", () => {
                setPane("passkeys");
              })}
            />
            <SettingsRow
              label={t("signIn.password")}
              description={t("settingsDialog.passwordHelp")}
              control={open("settingsDialog.change", () => {
                setDetails("password");
              })}
            />
            <SettingsExampleToggle
              label={t("prefs.security.twoStep")}
              description={t("prefs.security.twoStepDesc")}
              initial
            />
            <SettingsRow
              label={t("prefs.security.recoveryCodes")}
              description={t("prefs.security.recoveryCodesDesc")}
              control={open("settingsDialog.view", () => {
                setDetails("codes");
              })}
            />
            <SettingsRow
              label={t("settingsDialog.passkeyOnly")}
              control={
                <Toggle
                  label={t("settingsDialog.passkeyOnly")}
                  checked={passkeyOnly}
                  onChange={setPasskeyOnly}
                />
              }
            />
          </SettingsGroup>
          <SectionHeader label={t("prefs.nav.devices")} />
          <SettingsGroup>
            <SettingsRow
              label={t("settingsDialog.devicesSessions")}
              control={open("settingsDialog.manage", () => {
                setPane("devices");
              })}
            />
            <SettingsRow
              label={t("extraSettings.securityHistory")}
              control={open("settingsDialog.view", () => {
                setPane("history");
              })}
            />
          </SettingsGroup>
        </>
      )}
      {pane === "passkeys" && (
        <>
          <SectionHeader label={t("prefs.security.passkeys")} />
          <SettingsGroup>
            {passkeys.map((label, index) => (
              <SettingsRow
                key={label}
                label={label}
                description={
                  index === 0 ? t("installation.active") : t("settingsDialog.lastActive")
                }
                control={
                  index === 0
                    ? open("settingsDialog.rename", () => {
                        setName(label);
                        setRename(index);
                      })
                    : open("agentFrames.remove", () => {
                        setPasskeys(passkeys.filter((item) => item !== label));
                      })
                }
              />
            ))}
          </SettingsGroup>
          <SettingsGroup>
            <SettingsRow
              label={t("extraSettings.addPasskey")}
              control={open("settingsDialog.add", add)}
            />
            <SettingsRow
              label={t("settingsDialog.passkeyOnly")}
              description={t("settingsDialog.passkeyLimit")}
            />
          </SettingsGroup>
        </>
      )}
      {pane === "devices" && (
        <>
          <SettingsGroup>
            <SettingsRow label={t("signIn.thisMac")} description={t("installation.active")} />
          </SettingsGroup>
          <SectionHeader label={t("settingsDialog.otherDevices")} />
          <SettingsGroup>
            {remoteDevices.map((label) => (
              <SettingsRow
                key={label}
                label={label}
                description={t("settingsDialog.lastActive")}
                control={open("signIn.action.signOut", () => {
                  setRemoteDevices(remoteDevices.filter((device) => device !== label));
                })}
              />
            ))}
            <SettingsRow
              label={t("settingsDialog.endOtherSessions")}
              control={open("signIn.action.signOut", () => {
                setRemoteDevices([]);
              })}
            />
            <SettingsRow
              label={t("extraSettings.pairDevice")}
              control={open("extraSettings.pairDevice", () => {
                setPair("method");
              })}
            />
          </SettingsGroup>
        </>
      )}
      {pane === "history" && (
        <>
          <SettingsGroup>
            <SettingsRow
              label={t("settingsDialog.historyFilter")}
              control={
                <select
                  aria-label={t("settingsDialog.historyFilter")}
                  value={history}
                  onChange={(event) => {
                    setHistory(event.target.value);
                  }}
                >
                  <option value="all">{t("management.library.all")}</option>
                  <option value="sign-in">{t("signIn.submit")}</option>
                </select>
              }
            />
            <SettingsRow
              label={t("languagesPreview.export")}
              control={open("languagesPreview.export", () => {
                void desktop.dialog.saveText(
                  "security-history.txt",
                  t("extraSettings.passkeyEvent"),
                );
              })}
            />
          </SettingsGroup>
          <PreviewRows
            title={t("extraSettings.securityHistory")}
            rows={[
              {
                title: t("extraSettings.passkeyEvent"),
                description: t("signIn.thisMac"),
                end: <bdi>09:02</bdi>,
              },
              ...(history === "all"
                ? [
                    {
                      title: t("extraSettings.lockEvent"),
                      description: t("signIn.thisMac"),
                      end: <bdi>12:40</bdi>,
                    },
                  ]
                : []),
              { title: t("signIn.wrongPassword"), end: <bdi>21:14</bdi> },
            ]}
          />
        </>
      )}
      <SettingsConfirm
        open={rename !== undefined}
        onOpenChange={(open) => {
          if (!open) setRename(undefined);
        }}
        title={t("settingsDialog.rename")}
        actions={
          <CapsuleButton
            disabled={
              name.trim() === "" ||
              passkeys.some((item, index) => index !== rename && item === name.trim())
            }
            onClick={() => {
              setPasskeys(passkeys.map((item, index) => (index === rename ? name.trim() : item)));
              setRename(undefined);
            }}
          >
            {t("common.save")}
          </CapsuleButton>
        }
      >
        <TextField
          label={t("prefs.security.passkeys")}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </SettingsConfirm>
      <SettingsConfirm
        open={details !== undefined}
        onOpenChange={(open) => {
          if (!open) setDetails(undefined);
        }}
        title={t(details === "password" ? "signIn.password" : "prefs.security.recoveryCodes")}
        body={t("settingsPreview.sample")}
        actions={open("common.close", () => {
          setDetails(undefined);
        })}
      />
      <ModalShell
        open={requireSignIn}
        onOpenChange={setRequireSignIn}
        title={t("extraSettings.signAgain")}
        subtitle={t("extraSettings.signAgainBody")}
        size="358"
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("signIn.submit"),
          onClick: () => {
            setPasskeys([
              ...passkeys,
              t("settingsDialog.newPasskey", { number: passkeys.length + 1 }),
            ]);
            setRequireSignIn(false);
          },
        }}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setRequireSignIn(false);
          },
        }}
      >
        {null}
      </ModalShell>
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
  const [retention, setRetention] = useState("90");
  const [listing, setListing] = useState<"providerHistory" | "sharedRuns" | "conversationsRuns">();
  const [filter, setFilter] = useState("all");
  const records = [
    { name: t("desktopPolicy.changed"), section: "policy", when: "14:02" },
    { name: t("extraSettings.passkeyEvent"), section: "security", when: "09:02" },
  ];
  const rows: readonly { id: string; icon: IconName; size: string }[] = [
    { id: "database", icon: "Folder", size: "2.1 GB" },
    { id: "logs", icon: "Activity", size: cleared ? "5.6 GB" : "6.8 GB" },
    { id: "artifacts", icon: "File Code", size: "3.2 GB" },
    { id: "backups", icon: "Folder", size: "4.9 GB" },
    { id: "workFolders", icon: "Laptop", size: "1.4 GB" },
  ];
  return (
    <SettingsPane
      title={t(tab === "storage" ? "extraSettings.storage" : "prefs.nav.privacy")}
      description={t("settingsDialog.privacyLead")}
    >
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
          <>
            <SectionHeader label={t("settingsDialog.leavesServer")} />
            <SettingsGroup>
              {(["providerHistory", "sharedRuns"] as const).map((key) => (
                <SettingsRow
                  key={key}
                  label={t(`settingsDialog.${key}`)}
                  {...(key === "providerHistory"
                    ? { description: t("settingsDialog.providerHistoryHelp") }
                    : {})}
                  control={
                    <CapsuleButton
                      variant="Glass"
                      onClick={() => {
                        setListing(key);
                      }}
                    >
                      {t("settingsDialog.view")}
                    </CapsuleButton>
                  }
                />
              ))}
            </SettingsGroup>
            <SectionHeader label={t("settingsDialog.yourData")} />
            <SettingsGroup>
              <SettingsRow
                label={t("settingsDialog.conversationsRuns")}
                control={
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setListing("conversationsRuns");
                    }}
                  >
                    {t("settingsDialog.manage")}
                  </CapsuleButton>
                }
              />
              <SettingsRow
                label={t("extraSettings.storage")}
                description={t("settingsDialog.storageSize")}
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
                label={t("settingsDialog.keepLogs")}
                control={
                  <select
                    aria-label={t("settingsDialog.keepLogs")}
                    value={retention}
                    onChange={(event) => {
                      setRetention(event.target.value);
                    }}
                  >
                    {[30, 60, 90, 180].map((count) => (
                      <option key={count} value={count}>
                        {t("settingsDialog.logDays", { count })}
                      </option>
                    ))}
                  </select>
                }
              />
              <SettingsRow
                label={t("settingsDialog.exportAll")}
                control={
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      void desktop.dialog.saveText(
                        "diwan-example-data.json",
                        JSON.stringify({ records }),
                      );
                    }}
                  >
                    {t("languagesPreview.export")}
                  </CapsuleButton>
                }
              />
            </SettingsGroup>
            <SettingsGroup>
              <SettingsRow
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
          </>
        )}
        {tab === "storage" && (
          <>
            <SectionHeader label={t("settingsDialog.storageSize")} />
            <SettingsGroup>
              {rows.map(({ id, icon, size }) => (
                <SettingsRow
                  key={id}
                  icon={icon}
                  label={t(
                    id === "database" || id === "workFolders"
                      ? `settingsDialog.${id}`
                      : `extraSettings.storage.${id}`,
                  )}
                  {...(id === "logs"
                    ? { description: t("settingsDialog.logDays", { count: Number(retention) }) }
                    : {})}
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
      <SettingsConfirm
        open={listing !== undefined}
        title={listing ? t(`settingsDialog.${listing}`) : ""}
        body={t("settingsDialog.emptyData")}
        onOpenChange={(open) => {
          if (!open) setListing(undefined);
        }}
        actions={
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setListing(undefined);
            }}
          >
            {t("common.close")}
          </CapsuleButton>
        }
      />
      <SettingsConfirm
        open={dialog !== undefined}
        icon="Alert"
        title={t(dialog === "erase" ? "settingsDialog.eraseTitle" : "systemControls.clean")}
        body={t(dialog === "erase" ? "settingsDialog.eraseBody" : "settingsPreview.sample")}
        onOpenChange={(open) => {
          if (!open) setDialog(undefined);
        }}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setDialog(undefined);
              }}
            >
              {t(dialog === "erase" ? "settingsDialog.keepData" : "common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              disabled={dialog === "erase" && confirm.trim() !== "erase"}
              onClick={() => {
                setCleared(true);
                setDialog(undefined);
                setTab("storage");
              }}
            >
              {t(dialog === "erase" ? "extraSettings.erase" : "systemControls.clean")}
            </CapsuleButton>
          </>
        }
      >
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
      </SettingsConfirm>
    </SettingsPane>
  );
}
