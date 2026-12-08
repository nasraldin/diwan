import {
  CapsuleButton,
  InlineAlert,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tabs,
  Tag,
  TextArea,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { PreviewRows } from "./lifecycle.js";

const tabs = ["discover", "sources", "installed", "connections"] as const;
type ExtensionTab = (typeof tabs)[number];
type Extension = "checklist" | "tracker" | "release" | "database";
type Review = "inspect" | "update" | "refused";
const extensions = ["checklist", "tracker", "release", "database"] as const;
const sourceKeys = ["git", "folder", "marketplace"] as const;

export function ExtensionExamples(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<ExtensionTab>("discover");
  const [query, setQuery] = useState("");
  const [offline, setOffline] = useState(false);
  const [installed, setInstalled] = useState<ReadonlySet<Extension>>(new Set(["database"]));
  const [selected, setSelected] = useState<{ item: Extension; view: Review }>();
  const [pin, setPin] = useState(false);
  const [scope, setScope] = useState("workspace");
  const [sourceType, setSourceType] = useState<(typeof sourceKeys)[number]>();
  const [sources, setSources] = useState(["acme/skills", "Team folder"]);
  const [newSkill, setNewSkill] = useState(false);
  const [saved, setSaved] = useState(false);
  const [connectionDetails, setConnectionDetails] = useState(false);
  const found = extensions.filter((item) =>
    t(`extensionExamples.item.${item}`).toLowerCase().includes(query.trim().toLowerCase()),
  );

  function inspect(item: Extension, view: Review): void {
    setPin(false);
    setSelected({ item, view });
  }

  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("prefs.nav.extensions")}</h3>
        <p className="dw-text-secondary">{t("settingsPreview.section.extensions")}</p>
      </header>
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
            <div className="dw-review-actions">
              <TextField
                label={t("extensionExamples.search")}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                }}
              />
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setOffline(!offline);
                }}
              >
                {t("extensionExamples.toggleOffline")}
              </CapsuleButton>
            </div>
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
              title={t("extensionExamples.catalogue")}
              rows={found.map((item) => ({
                id: item,
                title: t(`extensionExamples.item.${item}`),
                description: t(`extensionExamples.kind.${item}`),
                end: (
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
            {found.length === 0 && <p className="dw-text-secondary">{t("prefs.search.empty")}</p>}
          </>
        )}
        {tab === "sources" && (
          <>
            <PreviewRows
              title={t("extensionExamples.tab.sources")}
              rows={[
                { title: t("library.builtInEnAr") },
                ...sources.map((name) => ({
                  id: name,
                  title: <bdi dir="auto">{name}</bdi>,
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
        )}
      </div>
      <ModalShell
        open={selected !== undefined}
        onOpenChange={() => {
          setSelected(undefined);
        }}
        title={selected === undefined ? "" : t(`extensionExamples.item.${selected.item}`)}
        closeLabel={t("common.close")}
        size="640"
      >
        {selected && (
          <div className="dw-review-section">
            {selected.view === "refused" ? (
              <>
                <InlineAlert
                  tone="Error"
                  title={t("extensionExamples.refused")}
                  body={t("extensionExamples.mismatch")}
                />
                <bdi dir="ltr" className="dw-type-mono-s">
                  sha256:5c1e…9ab2 → sha256:0f3a…77d1
                </bdi>
                <p>{t("extensionExamples.fetchesInstructions")}</p>
                <CapsuleButton
                  onClick={() => {
                    setSelected(undefined);
                  }}
                >
                  {t("common.close")}
                </CapsuleButton>
              </>
            ) : (
              <>
                <SectionHeader
                  label={t(
                    selected.view === "update"
                      ? "extensionExamples.changed"
                      : "extensionExamples.contents",
                  )}
                />
                <p>
                  {t(
                    selected.view === "update"
                      ? "extensionExamples.changeSummary"
                      : "extensionExamples.permissionSummary",
                  )}
                </p>
                <bdi dir="ltr" className="dw-type-mono-s">
                  sha256:77aa…01fe
                </bdi>
                <label>
                  {t("management.profile.scope")}{" "}
                  <select
                    value={scope}
                    onChange={(event) => {
                      setScope(event.target.value);
                    }}
                  >
                    <option value="workspace">{t("management.profile.workspace")}</option>
                    <option value="project">{t("management.profile.project")}</option>
                  </select>
                </label>
                <Toggle label={t("extensionExamples.pin")} checked={pin} onChange={setPin} />
                <div className="dw-review-actions">
                  <CapsuleButton
                    disabled={!pin}
                    onClick={() => {
                      setInstalled(new Set([...installed, selected.item]));
                      setSelected(undefined);
                      setTab("installed");
                    }}
                  >
                    {t(
                      selected.view === "update"
                        ? "extensionExamples.approveUpdate"
                        : "systemControls.module.approveInstall",
                    )}
                  </CapsuleButton>
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setSelected(undefined);
                    }}
                  >
                    {t("common.cancel")}
                  </CapsuleButton>
                </div>
              </>
            )}
          </div>
        )}
      </ModalShell>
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
      <ModalShell
        open={newSkill}
        onOpenChange={setNewSkill}
        title={t("extensionExamples.newSkill")}
        closeLabel={t("common.close")}
        size="640"
      >
        <form
          className="dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            setNewSkill(false);
            setSaved(true);
          }}
        >
          <TextField label={t("installation.name")} required />
          <TextArea label={t("extensionExamples.skillDescription")} rows={4} required />
          <TextField label={t("workPreview.files")} dir="ltr" defaultValue="SKILL.md" />
          <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
        </form>
      </ModalShell>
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
