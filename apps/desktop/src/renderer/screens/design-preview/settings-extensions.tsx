import {
  CapsuleButton,
  InlineAlert,
  SegmentedControl,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tabs,
  Tag,
  TextArea,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { PreviewRows } from "./lifecycle.js";
import { SettingsChoice, SettingsConfirm } from "./settings-controls.js";

const tabs = ["discover", "sources", "installed", "connections"] as const;
type ExtensionTab = (typeof tabs)[number];
type Extension = "checklist" | "tracker" | "release" | "database" | "figma";
type Review = "inspect" | "update" | "refused";
const extensions = ["checklist", "tracker", "release", "database"] as const;
const sourceKeys = ["git", "folder", "marketplace"] as const;

export function ExtensionExamples(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<ExtensionTab>("discover");
  const [source, setSource] = useState("all");
  const [kind, setKind] = useState<"all" | "skills" | "connections">("all");
  const [showTools, setShowTools] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [skillName, setSkillName] = useState("release-notes");
  const [skillDescription, setSkillDescription] = useState("");
  const [skillInstructions, setSkillInstructions] = useState("");
  const [skillFiles, setSkillFiles] = useState("SKILL.md");
  const [skillEditor, setSkillEditor] = useState<
    "description" | "instructions" | "files" | "publish"
  >();
  const [offline, setOffline] = useState(false);
  const [installed, setInstalled] = useState<ReadonlySet<Extension>>(new Set(["database"]));
  const [selected, setSelected] = useState<{ item: Extension; view: Review }>();
  const [sourceType, setSourceType] = useState<(typeof sourceKeys)[number]>();
  const [sources, setSources] = useState(["acme/skills", "Team folder"]);
  const [newSkill, setNewSkill] = useState(false);
  const [saved, setSaved] = useState(false);
  const [connectionDetails, setConnectionDetails] = useState(false);
  const found = extensions.filter((item) => {
    const itemSource = item === "database" ? "folder" : "git";
    const itemKind = item === "database" || item === "tracker" ? "connections" : "skills";
    return (
      (source === "all" || source === itemSource) &&
      (kind === "all" || kind === itemKind) &&
      (!offline || item === "checklist" || item === "tracker" || source === "folder")
    );
  });
  const tabTitle =
    tab === "connections" ? "workspaceSettings.connections" : `extensionExamples.tab.${tab}`;
  const reviewTitle =
    selected === undefined
      ? undefined
      : t(`extensionExamples.title.${selected.view}`, {
          name: t(`extensionExamples.item.${selected.item}`),
        });
  const title = newSkill ? t("extensionExamples.newSkill") : (reviewTitle ?? t(tabTitle));

  function inspect(item: Extension, view: Review): void {
    setShowTools(false);
    setSelected({ item, view });
  }

  function approve(): void {
    if (!selected) return;
    if (selected.item === "figma") setUpdated(true);
    setInstalled(new Set([...installed, selected.item]));
    setSelected(undefined);
  }

  function exportSkill(): void {
    const contents = `---\nname: ${skillName}\ndescription: ${JSON.stringify(skillDescription)}\n---\n${skillInstructions}`;
    void desktop.dialog.saveText("SKILL.md", contents);
  }

  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        {(selected !== undefined || newSkill) && (
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setSelected(undefined);
              setNewSkill(false);
            }}
          >
            {t("common.back")}
          </CapsuleButton>
        )}
        <h3 className="dw-type-title-l">{title}</h3>
        <p className="dw-text-secondary">
          {t(
            newSkill
              ? "extensionExamples.skillLead"
              : `extensionExamples.lead.${selected?.view ?? tab}`,
          )}
        </p>
      </header>
      {!selected && !newSkill && (
        <>
          <Tabs
            label={t("prefs.nav.extensions")}
            idPrefix="extensions-example"
            selected={tab}
            onSelect={setTab}
            items={tabs.map((id) => ({ id, label: t(`extensionExamples.tab.${id}`) }))}
          />
          <div className="dw-review-section" role="tabpanel" id={`extensions-example-panel-${tab}`}>
            {tab === "discover" && (
              <>
                {!offline && (
                  <SettingsGroup>
                    <SettingsRow
                      label={t("extensionExamples.sourceLabel")}
                      control={
                        <select
                          aria-label={t("extensionExamples.sourceLabel")}
                          value={source}
                          onChange={(event) => {
                            setSource(event.target.value);
                          }}
                        >
                          <option value="all">{t("extensionExamples.allSources")}</option>
                          {sources.includes("acme/skills") && (
                            <option value="git">acme/skills</option>
                          )}
                          {sources.includes("Team folder") && (
                            <option value="folder">{t("extensionExamples.teamFolder")}</option>
                          )}
                        </select>
                      }
                    />
                    <SettingsRow
                      label={t("extensionExamples.kindLabel")}
                      control={
                        <SegmentedControl
                          name="extension-kinds"
                          label={t("extensionExamples.kindLabel")}
                          value={kind}
                          onChange={setKind}
                          options={[
                            { value: "all", label: t("management.library.all") },
                            { value: "skills", label: t("systemFrames.skills") },
                            { value: "connections", label: t("extensionExamples.tab.connections") },
                          ]}
                        />
                      }
                    />
                  </SettingsGroup>
                )}
                {!offline && (
                  <div>
                    <CapsuleButton
                      variant="Plain"
                      onClick={() => {
                        setOffline(true);
                      }}
                    >
                      {t("extensionExamples.toggleOffline")}
                    </CapsuleButton>
                  </div>
                )}
                {offline && (
                  <InlineAlert
                    tone="Warning"
                    title={t("extensionExamples.offline")}
                    body={t("extensionExamples.cached")}
                    primary={{
                      label: t("management.retry"),
                      onClick: () => {
                        setOffline(false);
                      },
                    }}
                  />
                )}
                <PreviewRows
                  title={
                    offline
                      ? t("extensionExamples.cachedTitle")
                      : t("settingsDialog.searchCount", { count: found.length })
                  }
                  rows={found.map((item) => ({
                    id: item,
                    title: t(`extensionExamples.item.${item}`),
                    description: (
                      <>
                        {t(`extensionExamples.kind.${item}`)}
                        {" · "}
                        <bdi>
                          {item === "database" ? t("extensionExamples.teamFolder") : "acme/skills"}
                        </bdi>
                      </>
                    ),
                    end: installed.has(item) ? (
                      <Tag>{t("extensionExamples.tab.installed")}</Tag>
                    ) : (
                      <CapsuleButton
                        variant="Glass"
                        onClick={() => {
                          inspect(item, item === "release" ? "refused" : "inspect");
                        }}
                      >
                        {t("approvalPreview.review")}
                      </CapsuleButton>
                    ),
                  }))}
                />
                {offline && (
                  <SettingsGroup>
                    <SettingsRow
                      label={t("extensionExamples.teamFolder")}
                      control={
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setSource("folder");
                          }}
                        >
                          {t("extensionExamples.tab.discover")}
                        </CapsuleButton>
                      }
                    />
                  </SettingsGroup>
                )}
                {found.length === 0 && (
                  <p className="dw-text-secondary">{t("prefs.search.empty")}</p>
                )}
              </>
            )}
            {tab === "sources" && (
              <>
                <PreviewRows
                  title={t("extensionExamples.yourSources")}
                  rows={[
                    {
                      title: t("systemRound.builtIn"),
                      description: t("extensionExamples.builtInLead"),
                    },
                    ...sources.map((name) => ({
                      id: name,
                      title: (
                        <bdi dir="auto">
                          {name === "Team folder" ? t("extensionExamples.teamFolder") : name}
                        </bdi>
                      ),
                      description: t(
                        name === "Team folder"
                          ? "extensionExamples.folderLead"
                          : "extensionExamples.repoLead",
                      ),
                      end: (
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setSources(sources.filter((source) => source !== name));
                          }}
                        >
                          {t("systemControls.remove")}
                        </CapsuleButton>
                      ),
                    })),
                  ]}
                />
                <SectionHeader label={t("extensionExamples.addSource")} />
                <SettingsGroup>
                  {sourceKeys.map((id) => (
                    <SettingsRow
                      key={id}
                      icon="Globe"
                      label={t(`extensionExamples.source.${id}`)}
                      control={
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setSourceType(id);
                          }}
                        >
                          {t("extensionExamples.add")}
                        </CapsuleButton>
                      }
                    />
                  ))}
                </SettingsGroup>
              </>
            )}
            {tab === "installed" && (
              <>
                <CapsuleButton
                  icon="Plus"
                  onClick={() => {
                    setSaved(false);
                    setNewSkill(true);
                  }}
                >
                  {t("extensionExamples.newSkill")}
                </CapsuleButton>
                {saved && <InlineAlert tone="Info" title={t("lifecycle.saved")} />}
                <PreviewRows
                  title={t("extensionExamples.tab.installed")}
                  rows={[...installed].map((item) => ({
                    id: item,
                    title: t(`extensionExamples.item.${item}`),
                    description: "v0.9.2",
                    end: (
                      <CapsuleButton
                        variant="Glass"
                        onClick={() => {
                          inspect(item, "update");
                        }}
                      >
                        {t("systemPreview.update")}
                      </CapsuleButton>
                    ),
                  }))}
                />
              </>
            )}
            {tab === "connections" && (
              <>
                <PreviewRows
                  title={t("extensionExamples.tab.connections")}
                  rows={[
                    {
                      title: "GitHub",
                      description: t("management.accountConnected"),
                      end: <Tag tone="success">v1.4.0</Tag>,
                    },
                    {
                      title: "Figma",
                      description: t("extensionExamples.signInNeeded"),
                      end: (
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setConnectionDetails(true);
                          }}
                        >
                          {t("signIn.submit")}
                        </CapsuleButton>
                      ),
                    },
                    {
                      title: t("extensionExamples.item.tracker"),
                      description: t("extensionExamples.commandMissing"),
                      end: (
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setConnectionDetails(true);
                          }}
                        >
                          {t("workPreview.details")}
                        </CapsuleButton>
                      ),
                    },
                    {
                      title: t("extensionExamples.item.database"),
                      description: t("extensionExamples.unsupported"),
                    },
                  ]}
                />
                <SectionHeader label={t("extensionExamples.updates")} />
                <SettingsGroup>
                  <SettingsRow
                    label={t(
                      updated ? "extensionExamples.updated" : "extensionExamples.figmaUpdate",
                    )}
                    control={
                      !updated && (
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            inspect("figma", "update");
                          }}
                        >
                          {t("approvalPreview.review")}
                        </CapsuleButton>
                      )
                    }
                  />
                </SettingsGroup>
              </>
            )}
          </div>
        </>
      )}
      {selected?.view === "refused" && (
        <div className="dw-review-section">
          <InlineAlert
            tone="Error"
            title={t("extensionExamples.refused")}
            body={t("extensionExamples.mismatch")}
          />
          <bdi className="dw-type-mono-s" dir="ltr">
            sha256:5c1e…9ab2 → sha256:0f3a…77d1
          </bdi>
          <p>{t("extensionExamples.fetchesInstructions")}</p>
          <div>
            <CapsuleButton
              onClick={() => {
                setSelected(undefined);
              }}
            >
              {t("common.close")}
            </CapsuleButton>
          </div>
        </div>
      )}
      {selected?.view === "inspect" && (
        <>
          <SectionHeader label={t("extensionExamples.whatItIs")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extensionExamples.kindLabel")}
              control={t(`extensionExamples.kind.${selected.item}`)}
            />
            <SettingsRow
              label={t("extensionExamples.sourceLabel")}
              control={<bdi>acme/skills</bdi>}
            />
            <SettingsRow
              label={t("systemFrames.version")}
              control={<bdi dir="ltr">v1.4.0 · sha256:5c1e…9ab2</bdi>}
            />
            <SettingsRow label={t("wizard.starter.licence")} control="MIT" />
          </SettingsGroup>
          <SectionHeader label={t("extensionExamples.contents")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extensionExamples.commandLabel")}
              description={<bdi dir="ltr">npx issue-tracker-server</bdi>}
            />
            <SettingsRow
              label={t("extensionExamples.toolList")}
              description={t("extensionExamples.permissionSummary")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setShowTools(!showTools);
                  }}
                >
                  {t(showTools ? "common.close" : "workPreview.details")}
                </CapsuleButton>
              }
            />
            {showTools && (
              <SettingsRow
                label={t("extensionExamples.toolList")}
                control={
                  <bdi dir="ltr">list_issues · read_issue · create_issue · update_issue</bdi>
                }
              />
            )}
          </SettingsGroup>
          <SectionHeader label={t("systemFrames.install")} />
          <SettingsGroup>
            <SettingsChoice
              label={t("management.profile.scope")}
              choices={[
                { value: "workspace", label: t("management.profile.workspace") },
                { value: "project", label: t("management.profile.project") },
              ]}
            />
            <SettingsRow
              label={t("extensionExamples.pin")}
              description={t("extensionExamples.pinLead")}
              control={
                <CapsuleButton variant="Prominent" onClick={approve}>
                  {t("systemControls.module.approveInstall")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
        </>
      )}
      {selected?.view === "update" && (
        <>
          <SectionHeader label={t("extensionExamples.changed")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extensionExamples.changeSummary")}
              description={<bdi dir="ltr">export_frame · list_comments</bdi>}
            />
            <SettingsRow
              label={t("systemFrames.version")}
              control={<bdi dir="ltr">v0.9.2 → v1.0.0</bdi>}
            />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsRow
              label={t("extensionExamples.keepVersion")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setSelected(undefined);
                  }}
                >
                  {t("settingsDialog.keepData")}
                </CapsuleButton>
              }
            />
            <SettingsRow
              label={t("extensionExamples.updateVersion")}
              control={
                <CapsuleButton variant="Prominent" onClick={approve}>
                  {t("extensionExamples.approveUpdate")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
        </>
      )}
      <ModalShell
        open={sourceType !== undefined}
        onOpenChange={() => {
          setSourceType(undefined);
        }}
        title={t("extensionExamples.addSource")}
        closeLabel={t("common.close")}
        size="568"
      >
        {sourceType && (
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const name = new FormData(event.currentTarget).get("source");
              if (typeof name === "string" && name.trim() && !sources.includes(name.trim())) {
                setSources([...sources, name.trim()]);
                setSourceType(undefined);
              }
            }}
          >
            <TextField name="source" label={t(`extensionExamples.source.${sourceType}`)} required />
            <CapsuleButton type="submit">{t("extensionExamples.add")}</CapsuleButton>
          </form>
        )}
      </ModalShell>
      {newSkill && (
        <>
          <SectionHeader label={t("settingsScenes.skillType.skill")} />
          <SettingsGroup>
            <SettingsRow
              label={t("installation.name")}
              control={
                <TextField
                  label={t("installation.name")}
                  value={skillName}
                  onChange={(event) => {
                    setSkillName(event.target.value);
                  }}
                />
              }
            />
            {(["description", "instructions", "files"] as const).map((key) => (
              <SettingsRow
                key={key}
                label={t(`extensionExamples.skill.${key}`)}
                description={
                  key === "files" ? (
                    <bdi dir="ltr">{skillFiles}</bdi>
                  ) : (
                    t(`extensionExamples.skillHelp.${key}`)
                  )
                }
                control={
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setSkillEditor(key);
                    }}
                  >
                    {t("wizard.review.edit")}
                  </CapsuleButton>
                }
              />
            ))}
          </SettingsGroup>
          <SectionHeader label={t("extensionExamples.check")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extensionExamples.format")}
              control={
                <Tag>
                  {t(
                    skillName.trim() ? "extensionExamples.valid" : "extensionExamples.missingName",
                  )}
                </Tag>
              }
            />
            <SettingsChoice
              label={t("extensionExamples.tryWith")}
              choices={[
                { value: "builder", label: `${t("management.role.builder")} · Claude` },
                { value: "reviewer", label: `${t("management.role.reviewer")} · Codex` },
              ]}
            />
          </SettingsGroup>
          <SectionHeader label={t("extensionExamples.share")} />
          <SettingsGroup>
            <SettingsRow
              label={t("extensionExamples.exportSkill")}
              control={
                <CapsuleButton variant="Glass" disabled={!skillName.trim()} onClick={exportSkill}>
                  {t("languagesPreview.export")}
                </CapsuleButton>
              }
            />
            <SettingsRow
              label={t("extensionExamples.publishSkill")}
              control={
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setSkillEditor("publish");
                  }}
                >
                  {t("languagesPreview.publish")}
                </CapsuleButton>
              }
            />
          </SettingsGroup>
          <div>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                setNewSkill(false);
                setSaved(true);
              }}
            >
              {t("common.save")}
            </CapsuleButton>
          </div>
        </>
      )}
      <SettingsConfirm
        open={skillEditor !== undefined}
        onOpenChange={(open) => {
          if (!open) setSkillEditor(undefined);
        }}
        title={t(
          skillEditor === "publish"
            ? "extensionExamples.publishSkill"
            : `extensionExamples.skill.${skillEditor ?? "description"}`,
        )}
        actions={
          <CapsuleButton
            variant="Prominent"
            onClick={() => {
              setSkillEditor(undefined);
            }}
          >
            {t("common.done")}
          </CapsuleButton>
        }
      >
        {skillEditor === "description" && (
          <TextArea
            label={t("extensionExamples.skill.description")}
            value={skillDescription}
            onChange={(event) => {
              setSkillDescription(event.target.value);
            }}
          />
        )}
        {skillEditor === "instructions" && (
          <TextArea
            label={t("extensionExamples.skill.instructions")}
            value={skillInstructions}
            onChange={(event) => {
              setSkillInstructions(event.target.value);
            }}
          />
        )}
        {skillEditor === "files" && (
          <TextField
            label={t("extensionExamples.skill.files")}
            value={skillFiles}
            onChange={(event) => {
              setSkillFiles(event.target.value);
            }}
          />
        )}
        {skillEditor === "publish" && <TextField label={t("extensionExamples.source.git")} />}
      </SettingsConfirm>
      <ModalShell
        open={connectionDetails}
        onOpenChange={setConnectionDetails}
        title={t("extensionExamples.tab.connections")}
        closeLabel={t("common.close")}
        size="358"
      >
        <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
      </ModalShell>
    </div>
  );
}
