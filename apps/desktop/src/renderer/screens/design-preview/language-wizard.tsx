import type { Locale } from "@diwan/i18n";
import { CapsuleButton, ChoiceCard, ChoiceCardGroup, EmptyState, Tag, TextField } from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

export const languages = {
  en: "English",
  ar: "العربية",
  de: "Deutsch",
  es: "Español",
  fa: "فارسی",
  fr: "Français",
  "fr-CA": "Français (Canada)",
  "pt-BR": "Português (Brasil)",
  "pt-PT": "Português (Portugal)",
} as const;
export type LanguagePack = keyof typeof languages;
export type TranslationMethod = "manual" | "assistant" | "import";
const available = ["de", "es", "fa", "fr", "fr-CA", "pt-BR", "pt-PT"] as const;
const headings = ["choose", "source", "method", "review"] as const;
const methods = ["manual", "assistant", "import"] as const;

export function languageDirection(pack: LanguagePack): "rtl" | "ltr" {
  return pack === "ar" || pack === "fa" ? "rtl" : "ltr";
}

export function LanguageWizard({
  onClose,
  onAdd,
}: Readonly<{
  onClose: () => void;
  onAdd: (pack: LanguagePack, base: Locale, method: TranslationMethod) => void;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const [step, setStep] = useState(0);
  const [pack, setPack] = useState<LanguagePack>("fr");
  const [source, setSource] = useState<Locale>("en");
  const [method, setMethod] = useState<TranslationMethod>("assistant");
  const [search, setSearch] = useState("");
  const names = new Intl.DisplayNames(intl, { type: "language" });
  const query = search.trim().toLowerCase();
  const matching = available.filter((entry) =>
    `${entry} ${languages[entry]} ${names.of(entry) ?? ""}`.toLowerCase().includes(query),
  );
  const selectedHeading = headings[step] ?? "choose";
  const canContinue = step !== 0 || matching.some((id) => id === pack);
  const directionKey = (id: LanguagePack) => `languageScenes.direction.${languageDirection(id)}`;
  const methodLabel = (id: TranslationMethod) =>
    t(id === "import" ? "languagesPreview.load" : `languagesPreview.${id}`);

  return (
    <section className="dw-review-section dw-language-wizard">
      <span className="dw-type-overline dw-text-secondary">
        {t("wizard.stepOf", { current: step + 1, total: 4 })}
      </span>
      <PreviewHeading
        title={t(`languagesPreview.add.${selectedHeading}`)}
        body={t(`languageScenes.wizard.${selectedHeading}`)}
      />
      {step === 0 && (
        <>
          <TextField
            type="search"
            label={t("languagesPreview.searchLanguages")}
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
            }}
          />
          {matching.length === 0 ? (
            <EmptyState
              icon="Search"
              title={t("languageScenes.wizard.empty")}
              body={t("languageScenes.wizard.emptyHelp")}
            />
          ) : (
            <div
              className="dw-review-list dw-review-card"
              role="radiogroup"
              aria-label={t("languagesPreview.packs")}
            >
              {matching.map((id) => (
                <label key={id} className="dw-language-wizard-option">
                  <input
                    type="radio"
                    name="wizard-new-language"
                    value={id}
                    checked={pack === id}
                    onChange={() => {
                      setPack(id);
                      setSource(languageDirection(id) === "rtl" ? "ar" : "en");
                    }}
                  />
                  <span>
                    <strong lang={id}>{languages[id]}</strong>
                    <small>{names.of(id)}</small>
                    <small>{t(directionKey(id))}</small>
                  </span>
                  <bdi className="dw-type-mono-s dw-text-secondary" dir="ltr">
                    {id}
                  </bdi>
                </label>
              ))}
            </div>
          )}
        </>
      )}
      {step === 1 && (
        <>
          <div className="dw-review-card dw-review-actions">
            <strong lang={pack}>{languages[pack]}</strong>
            <bdi dir="ltr">{pack}</bdi>
            <Tag>{t(directionKey(pack))}</Tag>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setStep(0);
              }}
            >
              {t("setup.change")}
            </CapsuleButton>
          </div>
          <ChoiceCardGroup
            className="dw-language-choice-stack"
            label={t("languagesPreview.baseLanguage")}
          >
            {(["en", "ar"] as const).map((id) => (
              <ChoiceCard
                key={id}
                name="language-base"
                value={id}
                checked={source === id}
                icon="Globe"
                title={languages[id]}
                description={t(`languageScenes.source.${id}`)}
                onChange={setSource}
              />
            ))}
          </ChoiceCardGroup>
        </>
      )}
      {step === 2 && (
        <ChoiceCardGroup
          className="dw-language-choice-stack"
          label={t("languagesPreview.add.method")}
        >
          {methods.map((id) => (
            <ChoiceCard
              key={id}
              name="language-method"
              value={id}
              checked={method === id}
              title={methodLabel(id)}
              description={t(`languageScenes.method.${id}`)}
              icon={id === "assistant" ? "Sparkle" : id === "import" ? "File Code" : "File Code"}
              tag={id === "assistant" ? t("firstRun.tag.recommended") : undefined}
              onChange={setMethod}
            />
          ))}
        </ChoiceCardGroup>
      )}
      {step === 3 && (
        <>
          <PreviewRows
            title={t("languagesPreview.add.review")}
            rows={[
              {
                title: t("shell.language"),
                end: (
                  <>
                    <bdi lang={pack}>{languages[pack]}</bdi> <bdi dir="ltr">{pack}</bdi>
                  </>
                ),
              },
              {
                title: t("languagesPreview.baseLanguage"),
                end: <bdi lang={source}>{languages[source]}</bdi>,
              },
              { title: t("languagesPreview.add.method"), end: methodLabel(method) },
              ...(method === "assistant"
                ? [{ title: t("languageScenes.estimate"), end: <bdi dir="ltr">≈ $0.70</bdi> }]
                : []),
            ]}
          />
          <div className="dw-review-card dw-review-fields">
            <strong>{t("languageScenes.next")}</strong>
            <ol>
              <li>{t("languageScenes.nextDraft")}</li>
              <li>{t("languageScenes.nextReview")}</li>
            </ol>
          </div>
        </>
      )}
      <div className="dw-review-actions dw-language-actions">
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            if (step === 0) onClose();
            else setStep(step - 1);
          }}
        >
          {t(step === 0 ? "common.cancel" : "common.back")}
        </CapsuleButton>
        <CapsuleButton
          variant="Prominent"
          disabled={!canContinue}
          onClick={() => {
            if (step === 3) onAdd(pack, source, method);
            else setStep(step + 1);
          }}
        >
          {t(step === 3 ? "languagesPreview.createPack" : "common.continue")}
        </CapsuleButton>
      </div>
    </section>
  );
}
