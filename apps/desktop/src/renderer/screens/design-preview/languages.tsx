import {
  catalogs,
  intlLocale,
  direction,
  type Locale,
  type MessageKey,
  PLURAL_CATEGORIES,
  validateCatalog,
} from "@diwan/i18n";
import {
  CapsuleButton,
  Checkbox,
  EmptyState,
  InlineAlert,
  KpiTile,
  Progress,
  SegmentedControl,
  Skeleton,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tag,
  TextArea,
  TextField,
  ThemeCard,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import {
  LanguageWizard,
  type LanguagePack,
  languageDirection,
  languages,
} from "./language-wizard.js";
import { InstallationTable } from "../system.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

type Pack = LanguagePack;
type Mode =
  | "home"
  | "edit"
  | "review"
  | "history"
  | "translation"
  | "import"
  | "appearance"
  | "add"
  | "preview";
type Scenario =
  | "normal"
  | "empty"
  | "loading"
  | "error"
  | "offline"
  | "locked"
  | "disabled"
  | "source"
  | "conflict";
type Drafts = Partial<Record<MessageKey, string>>;

const scenarios = [
  "normal",
  "empty",
  "loading",
  "error",
  "offline",
  "locked",
  "disabled",
  "source",
  "conflict",
] as const;
const sampleKeys = [
  "settings.approvals.timeout.label",
  "count.approval",
  "approval.approve",
  "approval.deny",
  "validation.timeZone",
  "status.needs_you",
  "nav.inbox",
] as const satisfies readonly MessageKey[];
const languageNames = languages;
const coreKeys = [
  "glossary.workspace",
  "glossary.project",
  "glossary.task",
  "glossary.run",
  "glossary.approval",
  "status.needs_you",
  "shell.pauseAll",
  "glossary.agent",
] as const satisfies readonly MessageKey[];
const exampleFrench = [
  "Espace de travail",
  "Projet",
  "Tâche",
  "Exécution",
  "Approbation",
  "À traiter",
  "Tout mettre en pause",
  "Agent",
];
const historyExamples = [
  { id: "initial-en", pack: "en", detail: "published", day: "today", time: "14:02" },
  { id: "initial-fr", pack: "fr", detail: "translated", day: "yesterday", time: "18:40" },
  { id: "initial-ar", pack: "ar", detail: "reset", day: "monday", time: "09:15" },
] as const;
const settingsSections = [
  "autonomy",
  "rules",
  "approvals",
  "notifications",
  "agents",
  "skills",
  "projects",
  "devices",
  "appearance",
  "languages",
  "history",
] as const;

const approvedTimeoutText = "مهلة انتظار الموافقة";

function pluralForms(message: string): Record<string, string> {
  return Object.fromEntries(
    [...message.matchAll(/(=?[a-z0-9]+)\s*\{([^{}]*)\}/g)].map((match) => [
      match[1] ?? "",
      match[2] ?? "",
    ]),
  );
}

function countExample(message: string, language: Pack, count: number): string {
  const locale = language === "en" || language === "ar" ? intlLocale(language) : language;
  const forms = pluralForms(message);
  const category = new Intl.PluralRules(locale).select(count);
  const text = forms[`=${String(count)}`] ?? forms[category] ?? forms["other"] ?? "";
  return text.replaceAll("#", new Intl.NumberFormat(locale).format(count));
}

function TextEditor({
  text,
  keyName,
  base,
  onChange,
}: Readonly<{
  text: string;
  keyName: MessageKey;
  base: Locale;
  onChange: (text: string) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const selectedForms = base === "ar" ? PLURAL_CATEGORIES : (["=0", "one", "other"] as const);

  if (keyName === "count.approval") {
    const values = pluralForms(text);
    return (
      <>
        <p className="dw-type-caption dw-text-secondary">{t("languagesPreview.pluralHint")}</p>
        {selectedForms.map((form) => (
          <TextField
            key={form}
            dir={direction(base)}
            label={form}
            value={values[form] ?? ""}
            onChange={(event) => {
              const next = { ...values, [form]: event.currentTarget.value };
              const parts = selectedForms
                .map((variant) => `${variant} {${next[variant] ?? ""}}`)
                .join(" ");
              onChange(`{count, plural, ${parts}}`);
            }}
          />
        ))}
      </>
    );
  }

  return (
    <TextArea
      label={t("languagesPreview.yourText")}
      dir={direction(base)}
      rows={4}
      value={text}
      onChange={(event) => {
        onChange(event.currentTarget.value);
      }}
    />
  );
}

export function LanguagesPreview(): React.JSX.Element {
  const { t, locale } = useT();
  const [mode, setMode] = useState<Mode>("home");
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [packs, setPacks] = useState<Pack[]>(["en", "ar", "fr"]);
  const [pack, setPack] = useState<Pack>("ar");
  const [bases, setBases] = useState<Partial<Record<Pack, Locale>>>({});
  const [keyName, setKeyName] = useState<MessageKey>("count.approval");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Partial<Record<Pack, Drafts>>>({
    ar: { "approval.deny": "رفض الطلب", "count.approval": catalogs.ar["count.approval"] },
  });
  const [published, setPublished] = useState<Partial<Record<Pack, Drafts>>>({});
  const [previewEditing, setPreviewEditing] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [comparison, setComparison] = useState<Locale>("en");
  const [filter, setFilter] = useState("all");
  const [sampleCount, setSampleCount] = useState(3);
  const [historyPack, setHistoryPack] = useState<Pack | "all">("all");
  const [reverted, setReverted] = useState<readonly string[]>([]);
  const [translationPaused, setTranslationPaused] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<Pack>(locale);
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  const [languageMenu, setLanguageMenu] = useState(false);

  const [warningAccepted, setWarningAccepted] = useState(false);
  const [builtInOnly, setBuiltInOnly] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState(false);
  const [pick, setPick] = useState<Drafts>({});
  const [report, setReport] = useState<{
    errors: ReturnType<typeof validateCatalog>["errors"];
    warnings: ReturnType<typeof validateCatalog>["warnings"];
  }>();
  const builtIn = pack === "en" || pack === "ar";
  const base = builtIn ? pack : (bases[pack] ?? "en");
  const current = drafts[pack] ?? {};
  const existing = published[pack] ?? {};
  const check = validateCatalog(pack, current, {
    base: { tag: base, messages: catalogs[base] },
    resolved: { ...catalogs[base], ...existing },
  });
  const value = current[keyName] ?? existing[keyName] ?? catalogs[base][keyName];
  const locked =
    scenario === "locked" || scenario === "offline" || (scenario === "disabled" && !builtIn);
  const label = (key: string) => t(`languageScenes.${key}`);
  const heading =
    mode === "edit"
      ? `${t("languagesPreview.page.edit")} · ${languageNames[pack]}`
      : mode === "appearance"
        ? label("appearance")
        : mode === "preview"
          ? t("prefs.nav.approvals")
          : t(`languagesPreview.page.${mode}`);
  const openEditor = mode === "edit";

  const edit = (next: Pack) => {
    setPack(next);
    setMode("edit");
    setQuery("");
    setFilter("all");
  };
  const setText = (text: string) => {
    setDrafts((all) => ({ ...all, [pack]: { ...all[pack], [keyName]: text } }));
  };

  function inspectImport(): void {
    setImportError(false);
    setReport(undefined);
    try {
      const parsed: unknown = JSON.parse(importText);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        setImportError(true);
        return;
      }
      const entries = Object.entries(parsed).filter(
        ([key, candidate]) => Object.hasOwn(catalogs[base], key) && typeof candidate === "string",
      );
      const incoming = Object.fromEntries(entries) as Drafts;
      const result = validateCatalog(pack, incoming, {
        base: { tag: base, messages: catalogs[base] },
        resolved: { ...catalogs[base], ...existing },
      });
      const refused = new Set(result.errors.map(({ key }) => key));
      const accepted = Object.fromEntries(entries.filter(([key]) => !refused.has(key)));
      setReport({ errors: result.errors, warnings: result.warnings });
      setPick(accepted);
      if (entries.length === 0) setImportError(true);
    } catch {
      setImportError(true);
    }
  }

  function publish(): void {
    if (locked || check.errors.length > 0 || (check.warnings.length > 0 && !warningAccepted))
      return;
    setPublished((all) => ({ ...all, [pack]: { ...existing, ...current } }));
    setDrafts((all) => ({ ...all, [pack]: {} }));
    setWarningAccepted(false);
    setMode("history");
  }

  const store = (next: Pack) =>
    void desktop.dialog.saveText(
      `${next}.json`,
      JSON.stringify(drafts[next] ?? published[next] ?? {}, null, 2),
    );
  const goHome = () => {
    setMode("home");
  };
  const back = <CapsuleButton onClick={goHome}>{t("common.back")}</CapsuleButton>;

  const showNavigation = mode !== "edit" && mode !== "review";
  const start = (
    <nav className="dw-review-card dw-system-preview-navigation" aria-label={t("nav.settings")}>
      {settingsSections.map((section) => (
        <CapsuleButton
          key={section}
          variant="Plain"
          aria-current={
            (mode === "appearance" && section === "appearance") ||
            (mode === "preview" && section === "approvals") ||
            (mode !== "appearance" && mode !== "preview" && section === "languages")
              ? "page"
              : undefined
          }
          onClick={() => {
            if (section === "appearance") setMode("appearance");
            else if (section === "languages") setMode("home");
            else if (section === "history") setMode("history");
            else if (section === "approvals") setMode("preview");
            else navigateWithinWorkflow("settings");
          }}
        >
          {label(`nav.${section}`)}
        </CapsuleButton>
      ))}
    </nav>
  );
  const device = (
    <PreviewRows
      title={t("languagesPreview.device")}
      rows={[
        {
          title: t("languagesPreview.deviceDefault"),
          description: label("deviceLead"),
          end: (
            <Toggle
              label={t("languagesPreview.deviceDefault")}
              checked={builtInOnly}
              onChange={setBuiltInOnly}
              disabled={scenario === "offline"}
            />
          ),
        },
      ]}
    />
  );

  return (
    <div className="dw-review-section">
      <div className={showNavigation ? "dw-language-settings" : undefined}>
        {showNavigation && start}
        <div className="dw-review-section dw-languages-preview">
          {mode === "add" ? (
            <LanguageWizard
              onClose={goHome}
              onAdd={(next, nextBase, method) => {
                setPacks((previous) => (previous.includes(next) ? previous : [...previous, next]));
                setBases((previous) => ({ ...previous, [next]: nextBase }));
                edit(next);
                setTranslationPaused(false);
                if (method === "assistant") setMode("translation");
                if (method === "import") setMode("import");
              }}
            />
          ) : (
            <>
              <PreviewHeading title={heading} body={t("languagesPreview.lead")}>
                <label className="dw-select-field">
                  <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
                  <select
                    value={scenario}
                    onChange={(event) => {
                      const next = scenarios.find((item) => item === event.currentTarget.value);
                      if (next !== undefined) {
                        setScenario(next);
                        if (next === "locked" || next === "conflict" || next === "source") {
                          edit("ar");
                          setKeyName(
                            next === "source"
                              ? "validation.timeZone"
                              : next === "locked"
                                ? "settings.approvals.timeout.label"
                                : "count.approval",
                          );
                        } else if (next !== "normal") setMode("home");
                      }
                    }}
                  >
                    {scenarios.map((item) => (
                      <option key={item} value={item}>
                        {t(`languagesPreview.scenario.${item}`)}
                      </option>
                    ))}
                  </select>
                </label>
                {mode === "home" ? (
                  <CapsuleButton
                    variant="Prominent"
                    icon="Plus"
                    disabled={scenario === "offline" || scenario === "loading"}
                    onClick={() => {
                      setMode("add");
                    }}
                  >
                    {t("languagesPreview.add")}
                  </CapsuleButton>
                ) : (
                  <>
                    {openEditor && (
                      <label className="dw-select-field">
                        <span>{label("compare")}</span>
                        <select
                          value={comparison}
                          onChange={(event) => {
                            setComparison(event.currentTarget.value === "ar" ? "ar" : "en");
                          }}
                        >
                          <option value="en">{languageNames.en}</option>
                          <option value="ar">{languageNames.ar}</option>
                        </select>
                      </label>
                    )}
                    {back}
                  </>
                )}
              </PreviewHeading>
              {scenario === "offline" && (
                <InlineAlert
                  tone="Warning"
                  title={t(`languagesPreview.scenario.${scenario}`)}
                  body={t("languagesPreview.readOnly")}
                />
              )}
              {scenario === "loading" ? (
                <>
                  {[t("languagesPreview.packs"), t("languagesPreview.page.history")].map(
                    (title) => (
                      <section key={title} className="dw-review-fields" aria-label={title}>
                        <SectionHeader label={title} />
                        <div
                          className="dw-review-card dw-review-list"
                          role="status"
                          aria-label={t("common.loading")}
                        >
                          {["first", "second", "third"].map((row) => (
                            <Skeleton key={row} shape="row" />
                          ))}
                        </div>
                      </section>
                    ),
                  )}
                  {device}
                </>
              ) : scenario === "error" ? (
                <>
                  <div className="dw-review-card">
                    <EmptyState
                      icon="Alert"
                      title={t("languagesPreview.loadError")}
                      body={label("loadErrorLead")}
                      action={
                        <CapsuleButton
                          onClick={() => {
                            setScenario("normal");
                          }}
                        >
                          {t("management.retry")}
                        </CapsuleButton>
                      }
                    />
                  </div>
                  {device}
                </>
              ) : (
                <>
                  {mode === "home" && (
                    <>
                      <PreviewRows
                        title={t("languagesPreview.packs")}
                        rows={(scenario === "empty"
                          ? packs.filter((item) => item === "en" || item === "ar")
                          : packs
                        ).map((item) => ({
                          id: item,
                          title: (
                            <>
                              <bdi lang={item}>{languageNames[item]}</bdi>{" "}
                              <bdi dir="ltr" className="dw-type-mono-s dw-text-secondary">
                                {item}
                              </bdi>
                            </>
                          ),
                          description:
                            item === "en" || item === "ar" ? (
                              t(
                                item === locale
                                  ? "languagesPreview.onDevice"
                                  : "languagesPreview.builtIn",
                              )
                            ) : (
                              <span className="dw-language-pack-progress">
                                {label("packProgress")}
                                <Progress value={0.75} />
                              </span>
                            ),
                          end:
                            item !== "en" && item !== "ar" && scenario === "disabled" ? (
                              <div className="dw-review-actions">
                                <Tag tone="warning">{t("languagesPreview.scenario.disabled")}</Tag>
                                <CapsuleButton
                                  onClick={() => {
                                    setScenario("normal");
                                  }}
                                >
                                  {label("enable")}
                                </CapsuleButton>
                                <CapsuleButton
                                  variant="Plain"
                                  onClick={() => {
                                    setPacks((all) => all.filter((id) => id !== item));
                                    setScenario("empty");
                                  }}
                                >
                                  {label("delete")}
                                </CapsuleButton>
                              </div>
                            ) : (
                              <div className="dw-review-actions">
                                <Tag>
                                  {t(
                                    item === "en" || item === "ar"
                                      ? "languagesPreview.builtIn"
                                      : "languagesPreview.pack",
                                  )}
                                </Tag>
                                <CapsuleButton
                                  variant="Plain"
                                  onClick={() => {
                                    edit(item);
                                  }}
                                >
                                  {t("languagesPreview.edit")}
                                </CapsuleButton>
                                {item === "en" || item === "ar" ? (
                                  <CapsuleButton
                                    variant="Plain"
                                    icon="Download"
                                    onClick={() => {
                                      store(item);
                                    }}
                                  >
                                    {t("languagesPreview.export")}
                                  </CapsuleButton>
                                ) : (
                                  <CapsuleButton
                                    variant="Plain"
                                    icon="Sparkle"
                                    disabled={locked}
                                    onClick={() => {
                                      edit(item);
                                      setMode("translation");
                                    }}
                                  >
                                    {t("languagesPreview.assistant")}
                                  </CapsuleButton>
                                )}
                              </div>
                            ),
                        }))}
                      />
                      {scenario === "empty" && (
                        <InlineAlert
                          tone="Info"
                          title={t("languagesPreview.add")}
                          body={t("languagesPreview.addLead")}
                          primary={{
                            label: t("languagesPreview.add"),
                            onClick: () => {
                              setMode("add");
                            },
                          }}
                        />
                      )}
                      <PreviewRows
                        title={t("languagesPreview.page.history")}
                        rows={historyExamples
                          .filter(({ id }) => !reverted.includes(id))
                          .slice(0, scenario === "empty" ? 1 : 3)
                          .map(({ id, pack: item, detail, day, time }) => ({
                            id,
                            title: label(`history.${detail}`),
                            description: (
                              <>
                                {label(`history.${day}`)} · <bdi dir="ltr">{time}</bdi>
                              </>
                            ),
                            end: <Tag>{languageNames[item]}</Tag>,
                          }))}
                      />
                      <CapsuleButton
                        variant="Plain"
                        onClick={() => {
                          setMode("history");
                        }}
                      >
                        {label("seeHistory")}
                      </CapsuleButton>
                      {device}
                    </>
                  )}
                  {mode === "edit" && (
                    <>
                      {scenario === "locked" && (
                        <InlineAlert
                          tone="Warning"
                          title={label("lockedTitle")}
                          body={label("lockedLead")}
                          primary={{
                            label: t("approvalPreview.approve"),
                            onClick: () => {
                              setText(approvedTimeoutText);
                              setScenario("normal");
                            },
                          }}
                          secondary={{
                            label: t("approvalPreview.deny"),
                            onClick: () => {
                              setScenario("normal");
                            },
                          }}
                        />
                      )}
                      {scenario === "source" && (
                        <InlineAlert
                          tone="Warning"
                          title={label("sourceTitle")}
                          body={label("sourceLead")}
                        />
                      )}
                      <div className="dw-language-editor">
                        <div className="dw-review-list">
                          <TextField
                            type="search"
                            label={t("languagesPreview.searchKeys")}
                            value={query}
                            onChange={(event) => {
                              setQuery(event.currentTarget.value);
                            }}
                          />
                          <div className="dw-language-filters">
                            {(
                              ["all", "draft", "custom", "source", "warning", "protected"] as const
                            ).map((id) => (
                              <CapsuleButton
                                key={id}
                                variant="Plain"
                                aria-pressed={filter === id}
                                onClick={() => {
                                  setFilter(id);
                                }}
                              >
                                {label(`filter.${id}`)}
                              </CapsuleButton>
                            ))}
                          </div>
                          <SectionHeader label={label("sections")} />
                          <div className="dw-language-filters">
                            {(
                              [
                                "settings",
                                "approval",
                                "status",
                                "nav",
                                "count",
                                "validation",
                              ] as const
                            ).map((id) => (
                              <CapsuleButton
                                key={id}
                                variant="Plain"
                                aria-pressed={filter === id}
                                onClick={() => {
                                  setFilter(id);
                                }}
                              >
                                {label(`section.${id}`)}
                              </CapsuleButton>
                            ))}
                          </div>
                        </div>
                        <InstallationTable
                          label={t("languagesPreview.page.edit")}
                          columns={[label("key"), languageNames[comparison], languageNames[pack]]}
                          rows={[
                            ...new Set([...sampleKeys, ...(Object.keys(current) as MessageKey[])]),
                          ]
                            .filter((key) =>
                              `${key} ${catalogs[base][key]}`
                                .toLowerCase()
                                .includes(query.toLowerCase()),
                            )
                            .filter((key) => {
                              if (filter === "all") return true;
                              if (filter === "draft") return current[key] !== undefined;
                              if (filter === "custom") return existing[key] !== undefined;
                              if (filter === "source") return key === "validation.timeZone";
                              if (filter === "warning")
                                return check.warnings.some((warning) => warning.key === key);
                              if (filter === "protected")
                                return key === "approval.approve" || key === "status.needs_you";
                              return key.startsWith(`${filter}.`);
                            })
                            .map((key) => ({
                              id: key,
                              cells: [
                                <button
                                  key="message-key"
                                  type="button"
                                  className="dw-member-name"
                                  aria-pressed={keyName === key}
                                  onClick={() => {
                                    setKeyName(key);
                                  }}
                                >
                                  <bdi dir="ltr">{key}</bdi>
                                  {current[key] !== undefined && (
                                    <Tag tone="accent">{label("draft")}</Tag>
                                  )}
                                  {key === "validation.timeZone" && scenario === "source" && (
                                    <Tag tone="warning">
                                      {t("languagesPreview.scenario.source")}
                                    </Tag>
                                  )}
                                </button>,
                                <bdi key="comparison" dir={direction(comparison)}>
                                  {catalogs[comparison][key]}
                                </bdi>,
                                <bdi key="translation" dir={languageDirection(pack)}>
                                  {current[key] ?? existing[key] ?? catalogs[base][key]}
                                </bdi>,
                              ],
                            }))}
                        />
                        <div className="dw-review-card dw-review-fields">
                          <bdi className="dw-type-mono-s" dir="ltr">
                            {keyName}
                          </bdi>
                          {(scenario === "source" || scenario === "conflict") && (
                            <InlineAlert
                              tone="Warning"
                              title={t(`languagesPreview.scenario.${scenario}`)}
                              body={label(scenario === "source" ? "sourceLead" : "conflictLead")}
                              primary={{
                                label: label(scenario === "source" ? "useNew" : "useDevice"),
                                onClick: () => {
                                  setText(catalogs[base][keyName]);
                                  setScenario("normal");
                                },
                              }}
                              secondary={{
                                label: t("languagesPreview.keep"),
                                onClick: () => {
                                  setScenario("normal");
                                },
                              }}
                            />
                          )}
                          {scenario === "source" && (
                            <PreviewRows
                              title={label("sourceVersions")}
                              rows={[
                                {
                                  title: label("oldSource"),
                                  description: <s>{catalogs.en[keyName]}</s>,
                                },
                                {
                                  title: label("newSource"),
                                  description: catalogs[comparison][keyName],
                                },
                                {
                                  title: label("newBuiltIn"),
                                  description: catalogs[base][keyName],
                                },
                              ]}
                            />
                          )}
                          <fieldset className="dw-language-fields" disabled={locked}>
                            <TextEditor
                              text={value}
                              keyName={keyName}
                              base={base}
                              onChange={setText}
                            />
                            {keyName === "count.approval" && (
                              <>
                                <div
                                  className="dw-review-actions"
                                  aria-label={label("sampleCount")}
                                >
                                  {[0, 1, 2, 3, 11, 100].map((count) => (
                                    <button
                                      className="dw-tab"
                                      key={count}
                                      type="button"
                                      aria-pressed={sampleCount === count}
                                      onClick={() => {
                                        setSampleCount(count);
                                      }}
                                    >
                                      {count}
                                    </button>
                                  ))}
                                </div>
                                <p className="dw-review-card dw-type-body-s">
                                  {countExample(value, pack, sampleCount)}
                                </p>
                              </>
                            )}
                          </fieldset>
                          {scenario === "locked" && (
                            <div className="dw-review-fields">
                              <strong>{label("proposalTitle")}</strong>
                              <p>
                                <bdi dir="rtl">{approvedTimeoutText}</bdi>
                              </p>
                            </div>
                          )}
                          <InlineAlert
                            tone={check.errors.length === 0 ? "Info" : "Error"}
                            title={t(
                              check.errors.length === 0
                                ? "languagesPreview.noErrors"
                                : (check.errors[0]?.reason ?? "common.error"),
                              check.errors[0]?.params,
                            )}
                          />
                          <div className="dw-review-actions">
                            <CapsuleButton
                              variant="Plain"
                              onClick={() => {
                                setMode("import");
                              }}
                            >
                              {t("languagesPreview.load")}
                            </CapsuleButton>
                            <CapsuleButton
                              variant="Plain"
                              disabled={locked}
                              onClick={() => {
                                setMode("translation");
                              }}
                            >
                              {t("languagesPreview.assistant")}
                            </CapsuleButton>
                          </div>
                        </div>
                      </div>
                      <div className="dw-review-card dw-review-actions dw-preview-split">
                        <span>
                          {t("languagesPreview.historyEntry", {
                            count: Object.keys(current).length,
                          })}
                        </span>
                        <div className="dw-review-actions">
                          <CapsuleButton
                            variant="Plain"
                            disabled={locked}
                            onClick={() => {
                              setDrafts((all) => ({ ...all, [pack]: {} }));
                            }}
                          >
                            {t("wizard.discard")}
                          </CapsuleButton>
                          <CapsuleButton
                            onClick={() => {
                              setPreviewText(
                                current["settings.approvals.timeout.label"] ??
                                  catalogs[base]["settings.approvals.timeout.label"],
                              );
                              setMode("preview");
                            }}
                          >
                            {t("languagesPreview.preview")}
                          </CapsuleButton>
                          <CapsuleButton
                            variant="Prominent"
                            disabled={locked || Object.keys(current).length === 0}
                            onClick={() => {
                              setMode("review");
                            }}
                          >
                            {t("languagesPreview.page.review")}
                          </CapsuleButton>
                        </div>
                      </div>
                    </>
                  )}
                  {mode === "review" && (
                    <>
                      <InstallationTable
                        label={t("languagesPreview.page.review")}
                        columns={[label("key"), label("before"), label("after")]}
                        rows={Object.entries(current).map(([key, text]) => ({
                          id: key,
                          cells: [
                            <bdi key="message-key" dir="ltr">
                              {key}
                            </bdi>,
                            <bdi key="before" dir={languageDirection(pack)}>
                              {existing[key as MessageKey] ?? catalogs[base][key as MessageKey]}
                            </bdi>,
                            <bdi key="after" dir={languageDirection(pack)}>
                              {text}
                            </bdi>,
                          ],
                        }))}
                      />
                      <SectionHeader label={label("checks")} />
                      {check.errors.length === 0 && (
                        <InlineAlert tone="Info" title={t("languagesPreview.noErrors")} />
                      )}
                      {check.errors.map((issue) => (
                        <InlineAlert
                          key={`${issue.key ?? ""}-${issue.code}`}
                          tone="Error"
                          title={t(issue.reason, issue.params)}
                        />
                      ))}
                      {check.warnings.map((issue) => (
                        <InlineAlert
                          key={`${issue.key ?? ""}-${issue.code}`}
                          tone="Warning"
                          title={t(issue.reason, issue.params)}
                        />
                      ))}
                      {check.warnings.length > 0 && (
                        <Checkbox
                          checked={warningAccepted}
                          onChange={setWarningAccepted}
                          label={t("languagesPreview.acknowledge")}
                        />
                      )}
                      <div className="dw-review-actions">
                        <CapsuleButton
                          onClick={() => {
                            setMode("edit");
                          }}
                        >
                          {t("common.back")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Prominent"
                          disabled={
                            locked ||
                            check.errors.length > 0 ||
                            (check.warnings.length > 0 && !warningAccepted)
                          }
                          onClick={publish}
                        >
                          {t("languagesPreview.publish")}
                        </CapsuleButton>
                      </div>
                    </>
                  )}
                  {mode === "history" && (
                    <>
                      <label className="dw-select-field">
                        <span>{label("filterHistory")}</span>
                        <select
                          value={historyPack}
                          onChange={(event) => {
                            setHistoryPack(event.currentTarget.value as Pack | "all");
                          }}
                        >
                          <option value="all">{label("allLanguages")}</option>
                          {packs.map((item) => (
                            <option key={item} value={item}>
                              {languageNames[item]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <PreviewRows
                        title={t("languagesPreview.page.history")}
                        rows={[
                          ...Object.entries(published)
                            .filter(([id]) => historyPack === "all" || id === historyPack)
                            .map(([id, entries]) => ({
                              id,
                              title: <bdi>{languageNames[id as Pack]}</bdi>,
                              description: t("languagesPreview.historyEntry", {
                                count: Object.keys(entries).length,
                              }),
                              end: (
                                <CapsuleButton
                                  variant="Plain"
                                  icon="Retry"
                                  onClick={() => {
                                    setPublished((all) =>
                                      Object.fromEntries(
                                        Object.entries(all).filter(([key]) => key !== id),
                                      ),
                                    );
                                  }}
                                >
                                  {label("revert")}
                                </CapsuleButton>
                              ),
                            })),
                          ...historyExamples
                            .filter(
                              ({ id, pack: item }) =>
                                !reverted.includes(id) &&
                                (historyPack === "all" || item === historyPack),
                            )
                            .map(({ id, pack: item, detail, day, time }) => ({
                              id,
                              title: label(`history.${detail}`),
                              description: (
                                <>
                                  <bdi>{languageNames[item]}</bdi> · {label(`history.${day}`)} ·{" "}
                                  <bdi dir="ltr">{time}</bdi>
                                </>
                              ),
                              end: (
                                <CapsuleButton
                                  variant="Plain"
                                  icon="Retry"
                                  onClick={() => {
                                    setReverted([...reverted, id]);
                                  }}
                                >
                                  {label("revert")}
                                </CapsuleButton>
                              ),
                            })),
                        ]}
                      />
                    </>
                  )}
                  {mode === "import" && (
                    <div className="dw-review-card dw-review-fields">
                      <TextArea
                        label={t("languagesPreview.importJson")}
                        rows={6}
                        dir="ltr"
                        value={importText}
                        maxLength={24000}
                        onChange={(event) => {
                          setImportText(event.currentTarget.value);
                          setPick({});
                          setReport(undefined);
                        }}
                      />
                      {importError && (
                        <InlineAlert tone="Error" title={t("languagesPreview.importError")} />
                      )}
                      {report && (
                        <>
                          <div className="dw-preview-metrics">
                            {[
                              { id: "accepted", value: Object.keys(pick).length },
                              { id: "warnings", value: report.warnings.length },
                              { id: "refused", value: report.errors.length },
                            ].map(({ id, value }) => (
                              <KpiTile key={id} label={label(id)} value={String(value)} />
                            ))}
                          </div>
                          {(
                            [
                              ["refused", report.errors],
                              ["warnings", report.warnings],
                            ] as const
                          ).map(
                            ([id, entries]) =>
                              entries.length > 0 && (
                                <PreviewRows
                                  key={id}
                                  title={label(id)}
                                  rows={entries.map((issue, index) => ({
                                    id: String(index),
                                    title: <bdi dir="ltr">{issue.key ?? ""}</bdi>,
                                    description: t(issue.reason, issue.params),
                                    end: (
                                      <Tag tone={id === "refused" ? "danger" : "warning"}>
                                        {label(id)}
                                      </Tag>
                                    ),
                                  }))}
                                />
                              ),
                          )}
                        </>
                      )}
                      <div className="dw-review-actions">
                        <CapsuleButton onClick={inspectImport}>
                          {t("languagesPreview.checkImport")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Prominent"
                          disabled={locked || Object.keys(pick).length === 0}
                          onClick={() => {
                            setDrafts((all) => ({ ...all, [pack]: { ...current, ...pick } }));
                            setPick({});
                            setMode("edit");
                          }}
                        >
                          {t("languagesPreview.importDraft")}
                        </CapsuleButton>
                      </div>
                    </div>
                  )}
                  {mode === "translation" && (
                    <>
                      <div className="dw-review-actions">
                        <Tag tone="success">{label("estimate")}</Tag>
                        <Tag tone="accent">{t("languagesPreview.coreTerms")}</Tag>
                        <Tag>{label("otherText")}</Tag>
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setTranslationPaused(!translationPaused);
                          }}
                        >
                          {t(translationPaused ? "run.action.resume" : "run.action.pause")}
                        </CapsuleButton>
                        <CapsuleButton variant="Plain" onClick={goHome}>
                          {t("common.cancel")}
                        </CapsuleButton>
                      </div>
                      <InstallationTable
                        label={t("languagesPreview.coreTerms")}
                        columns={[languageNames.en, languageNames.ar, languageNames[pack]]}
                        rows={coreKeys.map((id, index) => ({
                          id,
                          cells: [
                            catalogs.en[id],
                            <bdi key="arabic" dir="rtl">
                              {catalogs.ar[id]}
                            </bdi>,
                            <input
                              key="translation"
                              className="dw-project-wizard__command"
                              aria-label={catalogs.en[id]}
                              dir={languageDirection(pack)}
                              disabled={translationPaused || locked}
                              value={
                                current[id] ??
                                (pack === "fr" ? (exampleFrench[index] ?? "") : catalogs[base][id])
                              }
                              onChange={(event) => {
                                const value = event.currentTarget.value;
                                setDrafts((all) => ({
                                  ...all,
                                  [pack]: { ...all[pack], [id]: value },
                                }));
                              }}
                            />,
                          ],
                        }))}
                      />
                      <CapsuleButton
                        variant="Prominent"
                        disabled={translationPaused || locked}
                        onClick={() => {
                          setMode("edit");
                        }}
                      >
                        {label("continueTerms")}
                      </CapsuleButton>
                    </>
                  )}
                  {mode === "preview" && (
                    <>
                      <InlineAlert
                        tone="Info"
                        title={label("previewTitle")}
                        body={label("previewLead")}
                        primary={{
                          label: t("languagesPreview.page.review"),
                          onClick: () => {
                            setMode("review");
                          },
                        }}
                        secondary={{
                          label: t("common.close"),
                          onClick: () => {
                            setMode("edit");
                          },
                        }}
                      />
                      <SettingsGroup>
                        <SettingsRow
                          label={
                            builtInOnly
                              ? catalogs[base]["settings.approvals.timeout.label"]
                              : previewText.trim()
                                ? previewText
                                : catalogs[base]["settings.approvals.timeout.label"]
                          }
                          control={
                            <select aria-label={catalogs[base]["settings.approvals.timeout.label"]}>
                              <option>{label("minutes")}</option>
                              <option>{label("hour")}</option>
                            </select>
                          }
                        />
                        <SettingsRow
                          label={label("otherwise")}
                          control={
                            <select aria-label={label("otherwise")}>
                              <option>{t("approvalPreview.deny")}</option>
                              <option>{t("approvalPreview.approve")}</option>
                            </select>
                          }
                        />
                        <SettingsRow
                          label={label("touch")}
                          control={
                            <Toggle
                              label={label("touch")}
                              checked
                              disabled
                              onChange={() => undefined}
                            />
                          }
                        />
                      </SettingsGroup>
                      <div className="dw-review-actions">
                        <Toggle
                          label={label("onScreen")}
                          checked={previewEditing}
                          onChange={setPreviewEditing}
                        />
                        <span>{label("onScreen")}</span>
                      </div>
                      {previewEditing && (
                        <div className="dw-review-card dw-review-fields">
                          <TextField
                            label={t("languagesPreview.yourText")}
                            value={previewText}
                            onChange={(event) => {
                              setPreviewText(event.currentTarget.value);
                            }}
                          />
                          <div className="dw-review-actions">
                            <CapsuleButton
                              variant="Plain"
                              onClick={() => {
                                setKeyName("settings.approvals.timeout.label");
                                setMode("edit");
                              }}
                            >
                              {label("openEditor")}
                            </CapsuleButton>
                            <CapsuleButton
                              variant="Prominent"
                              disabled={locked || !previewText.trim()}
                              onClick={() => {
                                setDrafts((all) => ({
                                  ...all,
                                  [pack]: {
                                    ...all[pack],
                                    "settings.approvals.timeout.label": previewText,
                                  },
                                }));
                                setPreviewEditing(false);
                              }}
                            >
                              {label("saveDraft")}
                            </CapsuleButton>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  {mode === "appearance" && (
                    <>
                      <div className="dw-review-actions">
                        {(["system", "light", "dark"] as const).map((value) => (
                          <ThemeCard
                            key={value}
                            label={label(`theme.${value}`)}
                            sampleText="Aa"
                            theme={value === "dark" ? "dark" : "light"}
                            selected={theme === value}
                            onSelect={() => {
                              setTheme(value);
                            }}
                          />
                        ))}
                      </div>
                      <SettingsGroup>
                        <SettingsRow
                          label={label("density")}
                          control={
                            <SegmentedControl
                              name="language-density"
                              label={label("density")}
                              value={density}
                              onChange={setDensity}
                              options={[
                                { value: "comfortable", label: label("comfortable") },
                                { value: "compact", label: label("compact") },
                              ]}
                            />
                          }
                        />
                        <SettingsRow
                          label={t("shell.language")}
                          description={label("activePacks")}
                          control={
                            <div className="dw-language-menu">
                              <CapsuleButton
                                aria-expanded={languageMenu}
                                onClick={() => {
                                  setLanguageMenu(!languageMenu);
                                }}
                              >
                                <bdi lang={previewDevice}>{languageNames[previewDevice]}</bdi>
                              </CapsuleButton>
                              {languageMenu && (
                                <div
                                  className="dw-review-card dw-review-list"
                                  role="group"
                                  aria-label={t("shell.language")}
                                >
                                  {packs
                                    .filter(
                                      (item) =>
                                        item === "en" || item === "ar" || scenario !== "disabled",
                                    )
                                    .map((item) => (
                                      <CapsuleButton
                                        variant="Plain"
                                        key={item}
                                        aria-pressed={item === previewDevice}
                                        onClick={() => {
                                          setPreviewDevice(item);
                                          setLanguageMenu(false);
                                        }}
                                      >
                                        {languageNames[item]}
                                      </CapsuleButton>
                                    ))}
                                  <CapsuleButton variant="Plain" onClick={goHome}>
                                    {label("manage")}
                                  </CapsuleButton>
                                </div>
                              )}
                            </div>
                          }
                        />
                      </SettingsGroup>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
