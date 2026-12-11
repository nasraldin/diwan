import {
  CapsuleButton,
  ModalShell,
  SectionHeader,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  Tabs,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { SettingsConfirm } from "./settings-controls.js";

const terminalDefaults = {
  theme: "app",
  font: "CaskaydiaCove Nerd Font",
  size: "13",
  ligatures: false,
  cursor: "bar",
  shell: "login",
  start: "project",
  integration: true,
  arabic: true,
  direction: false,
  scrollback: "10000",
  paste: true,
  copy: false,
  clipboard: false,
};

type TerminalOption =
  "ligatures" | "integration" | "arabic" | "direction" | "paste" | "copy" | "clipboard";

export function TerminalSettingsExamples(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<"appearance" | "safety">("appearance");
  const [prefs, setPrefs] = useState(terminalDefaults);
  const [reset, setReset] = useState(false);
  const [fontRefused, setFontRefused] = useState(false);
  const [chooser, setChooser] = useState<"font" | "shell">();
  const [customShell, setCustomShell] = useState("");
  const [draft, setDraft] = useState("");
  const terminalFonts = [
    "CaskaydiaCove Nerd Font",
    "Cascadia Mono",
    "Geist Mono",
    "Menlo",
    "IBM Plex Mono",
  ];

  function toggle(id: TerminalOption): React.JSX.Element {
    const label = t(`terminalSettingsExamples.${id}`);
    return (
      <SettingsRow
        key={id}
        label={label}
        description={t(`terminalSettingsExamples.help.${id}`)}
        control={
          <Toggle
            label={label}
            checked={prefs[id]}
            onChange={(value) => {
              setPrefs({ ...prefs, [id]: value });
            }}
          />
        }
      />
    );
  }

  function choose(
    id: "theme" | "font" | "shell" | "start",
    options: readonly (readonly [string, string])[],
  ): React.JSX.Element {
    const label = t(`terminalSettingsExamples.${id}`);
    return (
      <SettingsRow
        label={label}
        description={
          id === "font" && fontRefused ? (
            <span className="dw-terminal-font-refused" role="alert">
              {t("terminalSettingsExamples.fontRefused")}
            </span>
          ) : (
            t(`terminalSettingsExamples.help.${id}`)
          )
        }
        control={
          <select
            className="dw-terminal-settings-select"
            value={prefs[id]}
            aria-label={label}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "choose" && (id === "font" || id === "shell")) {
                setDraft(id === "font" ? prefs.font : customShell);
                setChooser(id);
                return;
              }
              if (id === "font") setFontRefused(false);
              setPrefs({ ...prefs, [id]: value });
            }}
          >
            {options.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        }
      />
    );
  }

  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("prefs.nav.terminal")}</h3>
        <p className="dw-text-secondary">{t("terminalSettingsExamples.lead")}</p>
      </header>
      <Tabs
        label={t("prefs.nav.terminal")}
        idPrefix="terminal-settings-example"
        selected={tab}
        onSelect={setTab}
        items={[
          { id: "appearance", label: t("prefs.nav.appearance") },
          { id: "safety", label: t("terminalSettingsExamples.safety") },
        ]}
      />
      <div
        className="dw-review-section"
        role="tabpanel"
        id={`terminal-settings-example-panel-${tab}`}
      >
        {tab === "appearance" ? (
          <>
            <SectionHeader label={t("prefs.nav.appearance")} />
            <SettingsGroup>
              {choose("theme", [
                ["app", t("terminalSettingsExamples.follow")],
                ["light", t("appearance.theme.light")],
                ["dark", t("appearance.theme.dark")],
                ["contrast", t("appearance.highContrast.label")],
                ["red-green", t("appearance.colorVision.redGreen")],
                ["blue-yellow", t("appearance.colorVision.blueYellow")],
              ])}
              {choose("font", [
                ...terminalFonts.map((name) => [name, name] as const),
                ["choose", t("terminalSettingsExamples.chooseFont")],
              ])}
              <SettingsRow
                label={t("prefs.terminal.fontSize")}
                control={
                  <select
                    className="dw-terminal-settings-select"
                    aria-label={t("prefs.terminal.fontSize")}
                    value={prefs.size}
                    onChange={(event) => {
                      setPrefs({ ...prefs, size: event.target.value });
                    }}
                  >
                    {[11, 12, 13, 14, 15, 16, 18, 20].map((size) => (
                      <option key={size}>{size}</option>
                    ))}
                  </select>
                }
              />
              {toggle("ligatures")}
              <SettingsRow
                label={t("terminalSettingsExamples.cursor")}
                control={
                  <SegmentedControl
                    name="terminal-cursor-example"
                    label={t("terminalSettingsExamples.cursor")}
                    value={prefs.cursor}
                    options={["bar", "block", "line"].map((value) => ({
                      value,
                      label: t(`terminalSettingsExamples.cursor.${value}`),
                    }))}
                    onChange={(cursor) => {
                      setPrefs({ ...prefs, cursor });
                    }}
                  />
                }
              />
            </SettingsGroup>
            <SectionHeader label={t("terminalSettingsExamples.shell")} />
            <SettingsGroup>
              {choose("shell", [
                ["login", t("terminalSettingsExamples.login")],
                ["zsh", "zsh"],
                ["bash", "bash"],
                ["fish", "fish"],
                ...(customShell ? [[customShell, customShell] as const] : []),
                ["choose", t("terminalSettingsExamples.chooseShell")],
              ])}
              {choose("start", [
                ["project", t("terminalSettingsExamples.project")],
                ["home", t("terminalSettingsExamples.home")],
              ])}
              {toggle("integration")}
            </SettingsGroup>
          </>
        ) : (
          <>
            <SectionHeader label={t("desktopTheme.colour.text")} />
            <SettingsGroup>
              {toggle("arabic")}
              {toggle("direction")}
              <SettingsRow
                label={t("terminalSettingsExamples.scrollback")}
                control={
                  <TextField
                    label={t("terminalSettingsExamples.scrollback")}
                    type="number"
                    min={0}
                    value={prefs.scrollback}
                    onChange={(event) => {
                      setPrefs({ ...prefs, scrollback: event.target.value });
                    }}
                  />
                }
              />
            </SettingsGroup>
            <SectionHeader label={t("terminalSettingsExamples.copyPaste")} />
            <SettingsGroup>
              {(["paste", "copy", "clipboard"] as const).map(toggle)}
              <SettingsRow
                label={t("terminalSettingsExamples.reset")}
                control={
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      setReset(true);
                    }}
                  >
                    {t("terminalSettingsExamples.reset")}
                  </CapsuleButton>
                }
              />
            </SettingsGroup>
          </>
        )}
      </div>
      <SettingsConfirm
        open={chooser !== undefined}
        onOpenChange={(open) => {
          if (!open) setChooser(undefined);
        }}
        icon="Terminal"
        title={t(
          chooser === "font"
            ? "terminalSettingsExamples.chooseFont"
            : "terminalSettingsExamples.chooseShell",
        )}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setChooser(undefined);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              disabled={chooser === "shell" && !draft.trim().startsWith("/")}
              onClick={() => {
                const value = draft.trim();
                if (chooser === "font") {
                  const allowed = terminalFonts.includes(value);
                  setFontRefused(!allowed);
                  if (allowed) setPrefs({ ...prefs, font: value });
                }
                if (chooser === "shell") {
                  setCustomShell(value);
                  setPrefs({ ...prefs, shell: value });
                }
                setChooser(undefined);
              }}
            >
              {t("common.save")}
            </CapsuleButton>
          </>
        }
      >
        <TextField
          label={t(
            chooser === "font" ? "terminalSettingsExamples.font" : "terminalSettingsExamples.shell",
          )}
          value={draft}
          dir="ltr"
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
      </SettingsConfirm>
      <ModalShell
        open={reset}
        onOpenChange={setReset}
        title={t("terminalSettingsExamples.confirmReset")}
        subtitle={t("terminalSettingsExamples.resetBody")}
        size="358"
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("terminalSettingsExamples.reset"),
          onClick: () => {
            setPrefs(terminalDefaults);
            setCustomShell("");
            setFontRefused(false);
            setReset(false);
          },
        }}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setReset(false);
          },
        }}
      >
        {null}
      </ModalShell>
    </div>
  );
}
