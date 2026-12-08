import {
  catalogs,
  direction,
  type Locale,
  type MessageKey,
  PLURAL_CATEGORIES,
  validateCatalog,
} from "@diwan/i18n";
import {
  CapsuleButton,
  Checkbox,
  InlineAlert,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  Tag,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

type Pack = Locale | "fr";
type Mode = "home" | "edit" | "review" | "history" | "translation" | "import";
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
const languageNames = { en: "English", ar: "العربية", fr: "Français" } as const;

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
    const values = Object.fromEntries<string>(
      [...text.matchAll(/(=?[a-z0-9]+)\s*\{([^{}]*)\}/g)].map(
        (match) => [match[1] ?? "", match[2] ?? ""] as const,
      ),
    );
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
    <label className="dw-type-body-s-strong">
      {t("languagesPreview.yourText")}
      <textarea
        dir={direction(base)}
        rows={4}
        value={text}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
    </label>
  );
}

function AddLanguage({
  open,
  onOpenChange,
  onAdd,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (base: Locale, method: string) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const [step, setStep] = useState(0);
  const [base, setBase] = useState<Locale>("en");
  const [method, setMethod] = useState("manual");
  const [search, setSearch] = useState("");
  const match = /fr|french|فرنسي/i.test(search) || search.trim() === "";
  const headings = ["choose", "source", "method", "review"] as const;
  const heading = headings[step] ?? "choose";

  return (
    <ModalShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("languagesPreview.add")}
      size="640"
      eyebrow={t("wizard.stepOf", { current: step + 1, total: 4 })}
      closeLabel={t("common.close")}
      secondaryAction={{
        label: t(step === 0 ? "common.cancel" : "common.back"),
        onClick: () => {
          if (step === 0) onOpenChange(false);
          else setStep(step - 1);
        },
      }}
      primaryAction={{
        label: t(step === 3 ? "languagesPreview.createPack" : "common.continue"),
        disabled: step === 0 && !match,
        onClick: () => {
          if (step < 3) setStep(step + 1);
          else {
            onAdd(base, method);
            setStep(0);
          }
        },
      }}
    >
      <div className="dw-review-fields">
        <h3 className="dw-type-title-m">{t(`languagesPreview.add.${heading}`)}</h3>
        {step === 0 && (
          <>
            <TextField
              label={t("languagesPreview.searchLanguages")}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
              }}
            />
            {match ? (
              <Tag tone="accent">Français · fr</Tag>
            ) : (
              <InlineAlert tone="Info" title={t("prefs.search.empty")} />
            )}
          </>
        )}
        {step === 1 && (
          <label className="dw-select-field">
            <span>{t("languagesPreview.baseLanguage")}</span>
            <select
              value={base}
              onChange={(event) => {
                setBase(event.currentTarget.value === "ar" ? "ar" : "en");
              }}
            >
              <option value="en">{languageNames.en}</option>
              <option value="ar">{languageNames.ar}</option>
            </select>
          </label>
        )}
        {step === 2 && (
          <label className="dw-select-field">
            <span>{t("languagesPreview.add.method")}</span>
            <select
              value={method}
              onChange={(event) => {
                setMethod(event.currentTarget.value);
              }}
            >
              <option value="manual">{t("languagesPreview.manual")}</option>
              <option value="assistant">{t("languagesPreview.assistant")}</option>
              <option value="import">{t("languagesPreview.load")}</option>
            </select>
          </label>
        )}
        {step === 3 && (
          <PreviewRows
            title={t("languagesPreview.add.review")}
            rows={[
              { title: "Français", description: <bdi>fr</bdi> },
              { title: t("languagesPreview.baseLanguage"), description: languageNames[base] },
              {
                title: t("languagesPreview.add.method"),
                description: t(`languagesPreview.${method === "import" ? "load" : method}`),
              },
            ]}
          />
        )}
      </div>
    </ModalShell>
  );
}

export function LanguagesPreview(): React.JSX.Element {
  const { t, locale } = useT();
  const [mode, setMode] = useState<Mode>("home");
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [packs, setPacks] = useState<Pack[]>(["en", "ar", "fr"]);
  const [pack, setPack] = useState<Pack>("ar");
  const [packBase, setPackBase] = useState<Locale>("en");
  const [keyName, setKeyName] = useState<MessageKey>("count.approval");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Partial<Record<Pack, Drafts>>>({});
  const [published, setPublished] = useState<Partial<Record<Pack, Drafts>>>({});
  const [preview, setPreview] = useState(false);
  const [add, setAdd] = useState(false);
  const [warningAccepted, setWarningAccepted] = useState(false);
  const [builtInOnly, setBuiltInOnly] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState(false);
  const [pick, setPick] = useState<Drafts>({});
  const base = pack === "fr" ? packBase : pack;
  const current = drafts[pack] ?? {};
  const existing = published[pack] ?? {};
  const check = validateCatalog(pack, current, {
    base: { tag: base, messages: catalogs[base] },
    resolved: { ...catalogs[base], ...existing },
  });
  const value = current[keyName] ?? existing[keyName] ?? catalogs[base][keyName];
  const locked = scenario === "locked" || scenario === "offline" || scenario === "disabled";
  const edit = (next: Pack) => {
    setPack(next);
    setMode("edit");
    setQuery("");
  };
  const setText = (text: string) => {
    setDrafts((all) => ({ ...all, [pack]: { ...all[pack], [keyName]: text } }));
  };

  function inspectImport(): void {
    setImportError(false);
    try {
      const parsed: unknown = JSON.parse(importText);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        setImportError(true);
        return;
      }
      const entries = Object.entries(parsed).filter(
        ([key, candidate]) =>
          (sampleKeys as readonly string[]).includes(key) && typeof candidate === "string",
      );
      setPick(Object.fromEntries(entries));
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

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t(`languagesPreview.page.${mode}`)} body={t("languagesPreview.lead")}>
        <label className="dw-select-field">
          <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
          <select
            value={scenario}
            onChange={(event) => {
              const next = scenarios.find((item) => item === event.currentTarget.value);
              if (next !== undefined) setScenario(next);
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
            disabled={locked}
            onClick={() => {
              setAdd(true);
            }}
          >
            {t("languagesPreview.add")}
          </CapsuleButton>
        ) : (
          back
        )}
      </PreviewHeading>
      {locked && (
        <InlineAlert
          tone="Warning"
          title={t(`languagesPreview.scenario.${scenario}`)}
          body={t("languagesPreview.readOnly")}
        />
      )}
      {scenario === "loading" ? (
        <div className="dw-skeleton" role="status" aria-label={t("common.loading")} />
      ) : scenario === "error" ? (
        <InlineAlert
          tone="Error"
          title={t("languagesPreview.loadError")}
          primary={{
            label: t("controlPlane.action.retry"),
            onClick: () => {
              setScenario("normal");
            },
          }}
        />
      ) : (
        <>
          {mode === "home" && (
            <>
              <PreviewRows
                title={t("languagesPreview.packs")}
                rows={(scenario === "empty" ? packs.filter((item) => item !== "fr") : packs).map(
                  (item) => ({
                    id: item,
                    title: <bdi lang={item}>{languageNames[item]}</bdi>,
                    description: (
                      <>
                        <bdi>{item}</bdi> ·{" "}
                        {t(
                          item === locale
                            ? "languagesPreview.onDevice"
                            : item === "fr"
                              ? "languagesPreview.pack"
                              : "languagesPreview.builtIn",
                        )}
                      </>
                    ),
                    end: (
                      <div className="dw-review-actions">
                        <CapsuleButton
                          variant="Plain"
                          onClick={() => {
                            edit(item);
                          }}
                        >
                          {t("languagesPreview.edit")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Glass"
                          icon="Download"
                          onClick={() => {
                            store(item);
                          }}
                        >
                          {t("languagesPreview.export")}
                        </CapsuleButton>
                      </div>
                    ),
                  }),
                )}
              />
              <InlineAlert
                tone="Info"
                title={t("languagesPreview.add")}
                body={t("languagesPreview.addLead")}
              />
              <PreviewRows
                title={t("languagesPreview.page.history")}
                rows={[
                  {
                    title: t("languagesPreview.historyLead"),
                    end: (
                      <CapsuleButton
                        onClick={() => {
                          setMode("history");
                        }}
                      >
                        {t("common.open")}
                      </CapsuleButton>
                    ),
                  },
                ]}
              />
              <PreviewRows
                title={t("languagesPreview.device")}
                rows={[
                  {
                    title: t("languagesPreview.deviceDefault"),
                    end: (
                      <Toggle
                        label={t("languagesPreview.deviceDefault")}
                        checked={builtInOnly}
                        onChange={setBuiltInOnly}
                      />
                    ),
                  },
                ]}
              />
            </>
          )}
          {mode === "edit" && (
            <div className="dw-language-editor">
              <div className="dw-review-list">
                <TextField
                  label={t("languagesPreview.searchKeys")}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.currentTarget.value);
                  }}
                />
                <SettingsGroup>
                  {sampleKeys
                    .filter((key) =>
                      `${key} ${catalogs[base][key]}`.toLowerCase().includes(query.toLowerCase()),
                    )
                    .map((key) => (
                      <SettingsRow
                        key={key}
                        icon="File Code"
                        label={key}
                        description={current[key] ?? catalogs[base][key]}
                        control={
                          <CapsuleButton
                            onClick={() => {
                              setKeyName(key);
                            }}
                            aria-pressed={keyName === key}
                          >
                            {t("wizard.review.edit")}
                          </CapsuleButton>
                        }
                      />
                    ))}
                </SettingsGroup>
                <div className="dw-review-actions">
                  <CapsuleButton
                    onClick={() => {
                      setMode("import");
                    }}
                  >
                    {t("languagesPreview.load")}
                  </CapsuleButton>
                  <CapsuleButton
                    onClick={() => {
                      setMode("translation");
                    }}
                  >
                    {t("languagesPreview.assistant")}
                  </CapsuleButton>
                </div>
              </div>
              <div className="dw-review-card dw-review-fields">
                <bdi className="dw-type-mono-s">{keyName}</bdi>
                {(scenario === "source" || scenario === "conflict") && (
                  <InlineAlert
                    tone="Warning"
                    title={t(`languagesPreview.scenario.${scenario}`)}
                    primary={{
                      label: t("languagesPreview.useSource"),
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
                <fieldset className="dw-language-fields" disabled={locked}>
                  <TextEditor text={value} keyName={keyName} base={base} onChange={setText} />
                </fieldset>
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
                    onClick={() => {
                      setPreview(true);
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
            </div>
          )}
          {mode === "review" && (
            <>
              <PreviewRows
                title={t("languagesPreview.page.review")}
                rows={sampleKeys
                  .filter((key) => current[key] !== undefined)
                  .map((key) => ({
                    id: key,
                    title: <bdi>{key}</bdi>,
                    description: (
                      <>
                        <span>{catalogs[base][key]}</span>
                        <br />
                        <strong>{current[key]}</strong>
                      </>
                    ),
                  }))}
              />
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
            <PreviewRows
              title={t("languagesPreview.page.history")}
              rows={Object.entries(published)
                .map(([language, entries]) => ({
                  id: language,
                  title: <bdi>{language}</bdi>,
                  description: t("languagesPreview.historyEntry", {
                    count: Object.keys(entries).length,
                  }),
                }))
                .concat({
                  id: "initial",
                  title: <span>{t("languagesPreview.builtIn")}</span>,
                  description: t("languagesPreview.historyLead"),
                })}
            />
          )}
          {mode === "import" && (
            <div className="dw-review-card dw-review-fields">
              <label className="dw-type-body-s-strong">
                {t("languagesPreview.importJson")}
                <textarea
                  rows={6}
                  dir="ltr"
                  value={importText}
                  maxLength={24000}
                  onChange={(event) => {
                    setImportText(event.currentTarget.value);
                    setPick({});
                  }}
                />
              </label>
              {importError && (
                <InlineAlert tone="Error" title={t("languagesPreview.importError")} />
              )}
              {Object.keys(pick).length > 0 && (
                <InlineAlert
                  tone="Info"
                  title={t("languagesPreview.historyEntry", { count: Object.keys(pick).length })}
                />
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
              <PreviewRows
                title={t("languagesPreview.coreTerms")}
                rows={sampleKeys.slice(2).map((key) => ({
                  id: key,
                  title: catalogs.en[key],
                  description: catalogs.ar[key],
                }))}
              />
              <CapsuleButton
                variant="Prominent"
                onClick={() => {
                  setMode("edit");
                }}
              >
                {t("languagesPreview.edit")}
              </CapsuleButton>
            </>
          )}
        </>
      )}
      <AddLanguage
        open={add}
        onOpenChange={setAdd}
        onAdd={(nextBase, method) => {
          setPacks((currentPacks) =>
            currentPacks.includes("fr") ? currentPacks : [...currentPacks, "fr"],
          );
          setPackBase(nextBase);
          setAdd(false);
          edit("fr");
          if (method === "assistant") setMode("translation");
          if (method === "import") setMode("import");
        }}
      />
      <ModalShell
        open={preview}
        onOpenChange={setPreview}
        title={t("languagesPreview.preview")}
        closeLabel={t("common.close")}
      >
        <SectionHeader label={t("nav.home")} />
        <div className="dw-review-card" dir={direction(base)}>
          {builtInOnly ? catalogs[base][keyName] : value}
        </div>
      </ModalShell>
    </div>
  );
}
