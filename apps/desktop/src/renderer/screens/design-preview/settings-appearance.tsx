import type { AccentName, ColorVisionMode, Theme } from "@diwan/tokens";
import {
  AccentSwatch,
  CapsuleButton,
  ChatBubble,
  InlineAlert,
  ModalShell,
  SectionHeader,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  Tabs,
  TextArea,
  TextField,
  ThemeCard,
} from "@diwan/ui";
import { type CSSProperties, useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { useUiPrefs } from "../../ui-prefs.js";
import { SettingsChoice } from "./settings-controls.js";

const colours = ["background", "surface", "text", "secondary", "accent", "border"] as const;
type Colour = (typeof colours)[number];
type Palette = Record<Colour, string>;
type ColourPair = Record<Theme, Palette>;

const basePalettes: ColourPair = {
  light: {
    background: "#FBF9F6",
    surface: "#FFFFFF",
    text: "#1C1A23",
    secondary: "#847B98",
    accent: "#6B2CF8",
    border: "#E5E0DA",
  },
  dark: {
    background: "#131218",
    surface: "#25232C",
    text: "#FDFCFA",
    secondary: "#B7B2C0",
    accent: "#BBA6FF",
    border: "#5B5664",
  },
};

const standardThemes = [
  { id: "diwan", label: "firstRun.chrome.brand", colorVision: "none", highContrast: false },
  {
    id: "contrast",
    label: "appearance.highContrast.label",
    colorVision: "none",
    highContrast: true,
  },
  {
    id: "redGreen",
    label: "appearance.colorVision.redGreen",
    colorVision: "red-green",
    highContrast: false,
  },
  {
    id: "blueYellow",
    label: "appearance.colorVision.blueYellow",
    colorVision: "blue-yellow",
    highContrast: false,
  },
] as const satisfies readonly {
  id: string;
  label: string;
  colorVision: ColorVisionMode;
  highContrast: boolean;
}[];

const accents = [
  "iris",
  "teal",
  "leaf",
  "sunflower",
  "rose",
  "plum",
] as const satisfies readonly AccentName[];
type StandardTheme = (typeof standardThemes)[number]["id"];
const hex = /^#[0-9a-f]{6}$/i;

function luminance(colour: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(colour.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function isPalette(value: unknown): value is Palette {
  if (value === null || typeof value !== "object") return false;
  return (
    Object.keys(value).length === colours.length &&
    colours.every((key) => {
      const colour = (value as Record<string, unknown>)[key];
      return typeof colour === "string" && hex.test(colour);
    })
  );
}

function importPalettes(source: string): ColourPair | undefined {
  try {
    const value: unknown = JSON.parse(source);
    if (value === null || typeof value !== "object" || Object.keys(value).length !== 2)
      return undefined;
    const { light, dark } = value as Record<string, unknown>;
    if (isPalette(light) && isPalette(dark)) return { light, dark };
  } catch {
    return undefined;
  }
  return undefined;
}

function paletteStyle(palette: Palette): CSSProperties {
  return {
    "--ds-bg-canvas": palette.background,
    "--ds-material-group": palette.surface,
    "--ds-bg-surface": palette.surface,
    "--ds-text-primary": palette.text,
    "--ds-text-secondary": palette.secondary,
    "--ds-bg-accent": palette.accent,
    "--ds-border-input": palette.border,
  } as CSSProperties;
}

function hasLowContrast(palettes: ColourPair): boolean {
  return Object.values(palettes).some(
    (palette) => contrast(palette.secondary, palette.surface) < 4.5,
  );
}

export function AppearanceExamples({
  options = false,
}: Readonly<{ options?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const { prefs, setUiPrefs } = useUiPrefs();
  const mode = prefs.theme;
  const setMode = (theme: typeof mode) => {
    void setUiPrefs({ theme });
  };
  const [preset, setPreset] = useState<StandardTheme | "custom">("diwan");
  const { accent } = prefs;
  const [customAccent, setCustomAccent] = useState("");
  const [custom, setCustom] = useState<ColourPair>();
  const [edit, setEdit] = useState(false);
  const [remove, setRemove] = useState(false);
  const [showAccent, setShowAccent] = useState(false);
  const selectedTheme: Theme =
    mode === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : mode;
  const modeOptions = (["system", "light", "dark"] as const).map((value) => ({
    value,
    label: t(`appearance.theme.${value}`),
  }));
  function selectTheme(id: StandardTheme | "custom"): void {
    setPreset(id);
    const selected = standardThemes.find((theme) => theme.id === id);
    if (selected)
      void setUiPrefs({ colorVision: selected.colorVision, highContrast: selected.highContrast });
  }
  function selectAccent(value: AccentName): void {
    setCustomAccent("");
    void setUiPrefs({ accent: value });
  }

  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("prefs.nav.appearance")}</h3>
        <p className="dw-text-secondary">{t("settingsDialog.appearanceLead")}</p>
      </header>
      {!options && (
        <>
          <SectionHeader label={t("appearance.theme.label")} />
          <div className="dw-appearance-cards">
            {standardThemes.map(({ id, label, colorVision, highContrast }) => (
              <ThemeCard
                key={id}
                label={t(label)}
                sampleText={t("appearance.theme.sample")}
                theme={selectedTheme}
                colorVision={colorVision}
                highContrast={highContrast}
                accent={accent}
                selected={preset === id}
                onSelect={() => {
                  selectTheme(id);
                }}
              />
            ))}
            {custom && (
              <button
                type="button"
                className="dw-theme-card"
                aria-pressed={preset === "custom"}
                data-selected={preset === "custom" || undefined}
                onClick={() => {
                  setPreset("custom");
                }}
              >
                <span
                  className="dw-theme-card__preview"
                  aria-hidden="true"
                  style={paletteStyle(custom[selectedTheme])}
                >
                  <span className="dw-theme-card__sample">{t("appearance.theme.sample")}</span>
                  <span className="dw-theme-card__accent" />
                </span>
                <span className="dw-theme-card__label">{t("desktopTheme.customName")}</span>
              </button>
            )}
          </div>
          {custom && preset === "custom" && hasLowContrast(custom) && (
            <InlineAlert tone="Warning" title={t("desktopTheme.contrastWarning")} />
          )}
          <p className="dw-text-secondary">{t("appearance.colorVision.desc")}</p>
          <SectionHeader label={t("appearance.accent.label")} />
          <div className="dw-accent-swatches">
            {accents.map((value) => (
              <AccentSwatch
                key={value}
                accent={value}
                label={t(`appearance.accent.${value}`)}
                selected={customAccent === "" && accent === value}
                onSelect={() => {
                  selectAccent(value);
                }}
              />
            ))}
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setShowAccent(true);
              }}
            >
              {t("desktopTheme.customAccent")}
            </CapsuleButton>
            {customAccent && (
              <bdi className="dw-type-mono-s" dir="ltr">
                {customAccent}
              </bdi>
            )}
          </div>
        </>
      )}
      {options && <SectionHeader label={t("settingsDialog.modeTheme")} />}
      <SettingsGroup>
        <SettingsRow
          label={t("desktopTheme.mode")}
          control={
            <SegmentedControl
              name="example-theme-mode"
              label={t("desktopTheme.mode")}
              value={mode}
              onChange={setMode}
              options={modeOptions}
            />
          }
        />
        {options && (
          <>
            <SettingsRow
              label={t("appearance.theme.label")}
              description={t("appearance.colorVision.desc")}
              control={
                <select
                  aria-label={t("appearance.theme.label")}
                  value={preset}
                  onChange={(event) => {
                    const value = standardThemes.find(
                      ({ id }) => id === event.currentTarget.value,
                    )?.id;
                    if (value) selectTheme(value);
                    else if (custom && event.currentTarget.value === "custom")
                      selectTheme("custom");
                  }}
                >
                  {standardThemes.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {t(label)}
                    </option>
                  ))}
                  {custom && <option value="custom">{t("desktopTheme.customName")}</option>}
                </select>
              }
            />
            <SettingsRow
              label={t("appearance.accent.label")}
              control={
                <select
                  aria-label={t("appearance.accent.label")}
                  value={accent}
                  onChange={(event) => {
                    const value = accents.find((item) => item === event.currentTarget.value);
                    if (value) selectAccent(value);
                  }}
                >
                  {accents.map((value) => (
                    <option key={value} value={value}>
                      {t(`appearance.accent.${value}`)}
                    </option>
                  ))}
                </select>
              }
            />
          </>
        )}
        <SettingsRow
          label={t("desktopTheme.own")}
          description={t("desktopTheme.ownBody")}
          control={
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setEdit(true);
              }}
            >
              {t("desktopTheme.openEditor")}
            </CapsuleButton>
          }
        />
        {custom && (
          <SettingsRow
            icon="Eye"
            label={t("desktopTheme.customName")}
            control={
              <details>
                <summary>{t("desktopTheme.customActions")}</summary>
                <div className="dw-review-actions">
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setEdit(true);
                    }}
                  >
                    {t("wizard.review.edit")}
                  </CapsuleButton>
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      void desktop.dialog.saveText(
                        "diwan-theme.json",
                        JSON.stringify(custom, null, 2),
                      );
                    }}
                  >
                    {t("languagesPreview.export")}
                  </CapsuleButton>
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setRemove(true);
                    }}
                  >
                    {t("desktopTheme.remove")}
                  </CapsuleButton>
                </div>
              </details>
            }
          />
        )}
      </SettingsGroup>
      {options && (
        <>
          <SectionHeader label={t("settingsDialog.textCode")} />
          <SettingsGroup>
            <SettingsChoice
              label={t("settingsDialog.textSize")}
              choices={[
                { value: "normal", label: t("assistantScenes.default") },
                { value: "large", label: t("settingsDialog.textLarge") },
              ]}
            />
            <SettingsChoice
              label={t("settingsDialog.readingWidth")}
              choices={[
                { value: "comfortable", label: t("languageScenes.comfortable") },
                { value: "wide", label: t("settingsDialog.wide") },
              ]}
            />
            <SettingsChoice
              label={t("prefs.language.fontMono")}
              choices={[
                { value: "geist", label: "Geist Mono · 13" },
                { value: "ibm", label: "IBM Plex Mono · 13" },
              ]}
            />
          </SettingsGroup>
          <SectionHeader label={t("settingsDialog.accessibility")} />
          <SettingsGroup>
            <SettingsChoice
              label={t("settingsDialog.reduceMotion")}
              choices={[
                { value: "system", label: t("settingsDialog.followSystem") },
                { value: "off", label: t("mode.off") },
              ]}
            />
          </SettingsGroup>
        </>
      )}
      {edit && (
        <ThemeEditor
          initial={custom ?? basePalettes}
          onClose={() => {
            setEdit(false);
          }}
          onSave={(next) => {
            setCustom(next);
            setPreset("custom");
            setEdit(false);
          }}
        />
      )}
      <ModalShell
        open={remove}
        children={null}
        onOpenChange={setRemove}
        title={t("desktopTheme.removeTitle")}
        subtitle={t("desktopTheme.removeBody")}
        size="358"
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("desktopTheme.remove"),
          onClick: () => {
            setCustom(undefined);
            setPreset("diwan");
            setRemove(false);
          },
        }}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setRemove(false);
          },
        }}
      />
      <ModalShell
        open={showAccent}
        onOpenChange={setShowAccent}
        title={t("desktopTheme.customAccent")}
        size="358"
        closeLabel={t("common.close")}
      >
        <form
          className="dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("accent");
            if (typeof value === "string" && hex.test(value)) {
              setCustomAccent(value);
              setShowAccent(false);
            }
          }}
        >
          <label>
            {t("desktopTheme.hex")}{" "}
            <input
              type="color"
              name="accent"
              defaultValue={customAccent || basePalettes.light.accent}
            />
          </label>
          <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
        </form>
      </ModalShell>
    </div>
  );
}

function ThemeEditor({
  initial,
  onClose,
  onSave,
}: Readonly<{
  initial: ColourPair;
  onClose: () => void;
  onSave: (palettes: ColourPair) => void;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const [side, setSide] = useState<Theme>("light");
  const [draft, setDraft] = useState(initial);
  const [source, setSource] = useState<string>();
  const [refused, setRefused] = useState(false);
  const palette = draft[side];
  const valid = Object.values(draft).every((part) => colours.every((key) => hex.test(part[key])));
  const visible = Object.fromEntries(
    colours.map((key) => [key, hex.test(palette[key]) ? palette[key] : basePalettes[side][key]]),
  ) as Palette;
  const ratio = new Intl.NumberFormat(intl, { maximumFractionDigits: 1 });

  function setColour(key: Colour, value: string): void {
    setDraft({ ...draft, [side]: { ...palette, [key]: value } });
  }

  return (
    <ModalShell
      open
      onOpenChange={onClose}
      title={t("desktopTheme.editor")}
      size="880"
      closeLabel={t("common.close")}
    >
      <div className="dw-review-section">
        <Tabs
          idPrefix="theme-editor"
          label={t("desktopTheme.mode")}
          selected={side}
          onSelect={setSide}
          items={(["light", "dark"] as const).map((id) => ({
            id,
            label: t(`appearance.theme.${id}`),
          }))}
        />
        {refused && (
          <InlineAlert
            tone="Error"
            title={t("desktopTheme.importRefused")}
            body={t("desktopTheme.importRefusedBody")}
          />
        )}
        {valid && hasLowContrast(draft) && (
          <InlineAlert tone="Warning" title={t("desktopTheme.contrastWarning")} />
        )}
        {source !== undefined && (
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const palettes = importPalettes(source);
              setRefused(palettes === undefined);
              if (palettes !== undefined) {
                setDraft(palettes);
                setSource(undefined);
              }
            }}
          >
            <TextArea
              label={t("desktopTheme.import")}
              dir="ltr"
              rows={4}
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
              }}
            />
            <CapsuleButton type="submit">{t("desktopTheme.import")}</CapsuleButton>
          </form>
        )}
        <div className="dw-review-two-columns" role="tabpanel" id={`theme-editor-panel-${side}`}>
          <div className="dw-review-fields">
            <CapsuleButton
              variant="Glass"
              onClick={() => {
                setDraft(basePalettes);
              }}
            >
              {t("desktopTheme.startFrom")}
            </CapsuleButton>
            {colours.map((key) => {
              const label = t(`desktopTheme.colour.${key}`);
              return (
                <div className="dw-theme-editor__colour" key={key}>
                  <TextField
                    label={label}
                    dir="ltr"
                    value={palette[key]}
                    onChange={(event) => {
                      setColour(key, event.target.value);
                    }}
                  />
                  <input
                    type="color"
                    aria-label={t("desktopTheme.pickColour", { colour: label })}
                    value={visible[key]}
                    onChange={(event) => {
                      setColour(key, event.target.value);
                    }}
                  />
                </div>
              );
            })}
          </div>
          <section
            className="dw-review-card dw-review-section dw-theme-editor__sample"
            data-theme={side}
            style={paletteStyle(visible)}
          >
            <ChatBubble sender="owner">{t("desktopTheme.samplePrompt")}</ChatBubble>
            <ChatBubble sender="assistant">{t("desktopTheme.sampleAnswer")}</ChatBubble>
            <p className="dw-text-secondary">{t("desktopTheme.colour.secondary")}</p>
            <bdi>{ratio.format(contrast(visible.secondary, visible.surface))} : 1</bdi>
            <TextField label={t("desktopTheme.sampleField")} defaultValue="Maya" />
            <CapsuleButton type="button" variant="Prominent">
              {t("common.continue")}
            </CapsuleButton>
          </section>
        </div>
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setSource("");
              setRefused(false);
            }}
          >
            {t("desktopTheme.import")}
          </CapsuleButton>
          <CapsuleButton
            variant="Glass"
            disabled={!valid}
            onClick={() => {
              void desktop.dialog.saveText("diwan-theme.json", JSON.stringify(draft, null, 2));
            }}
          >
            {t("languagesPreview.export")}
          </CapsuleButton>
          <CapsuleButton variant="Glass" onClick={onClose}>
            {t("common.cancel")}
          </CapsuleButton>
          <CapsuleButton
            disabled={!valid}
            onClick={() => {
              onSave(draft);
            }}
          >
            {t("desktopTheme.save")}
          </CapsuleButton>
        </div>
      </div>
    </ModalShell>
  );
}

export function SettingsAppearanceCards(): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  const { prefs, setUiPrefs } = useUiPrefs();
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  return (
    <div className="dw-review-section" data-density={density}>
      <SectionHeader label={t("settingsScenes.theme")} />
      <div className="dw-review-actions">
        {(["system", "light", "dark"] as const).map((id) => (
          <ThemeCard
            key={id}
            label={t(`languageScenes.theme.${id}`)}
            theme={id === "dark" ? "dark" : "light"}
            sampleText="Aa"
            selected={prefs.theme === id}
            onSelect={() => {
              void setUiPrefs({ theme: id });
            }}
          />
        ))}
      </div>
      <SettingsGroup>
        <SettingsRow
          label={t("languageScenes.density")}
          control={
            <SegmentedControl
              name="page-density"
              label={t("languageScenes.density")}
              value={density}
              onChange={setDensity}
              options={[
                { value: "comfortable", label: t("languageScenes.comfortable") },
                { value: "compact", label: t("languageScenes.compact") },
              ]}
            />
          }
        />
        <SettingsRow
          label={t("shell.language")}
          description={t("prefs.language.deviceDesc")}
          control={
            <SegmentedControl
              name="settings-page-language"
              label={t("shell.language")}
              value={locale}
              onChange={(next) => {
                void setLocale(next);
              }}
              options={[
                { value: "en", label: "EN", lang: "en" },
                { value: "ar", label: "العربية", lang: "ar" },
              ]}
            />
          }
        />
      </SettingsGroup>
    </div>
  );
}
