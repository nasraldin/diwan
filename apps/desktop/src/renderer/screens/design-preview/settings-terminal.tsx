import {
  CapsuleButton,
  InlineAlert,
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

  function toggle(id: TerminalOption): React.JSX.Element {
    const label = t(`terminalSettingsExamples.${id}`);
    return (
      <SettingsRow
        key={id}
        icon="Terminal"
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
        icon="Terminal"
        label={label}
        description={t(`terminalSettingsExamples.help.${id}`)}
        control={
          <select
            value={prefs[id]}
            aria-label={label}
            onChange={(event) => {
              const value = event.target.value;
              if (id === "font") setFontRefused(value === "missing");
              if (value !== "missing") setPrefs({ ...prefs, [id]: value });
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
            <SettingsGroup>
              {choose("theme", [
                ["app", t("terminalSettingsExamples.follow")],
                ["light", t("appearance.theme.light")],
                ["dark", t("appearance.theme.dark")],
              ])}
              {choose("font", [
                ["CaskaydiaCove Nerd Font", "CaskaydiaCove Nerd Font"],
                ["IBM Plex Mono", "IBM Plex Mono"],
                ["missing", t("terminalSettingsExamples.unavailableFont")],
              ])}
              {fontRefused && (
                <InlineAlert tone="Warning" title={t("terminalSettingsExamples.fontRefused")} />
              )}
              <SettingsRow
                icon="Terminal"
                label={t("prefs.terminal.fontSize")}
                control={
                  <TextField
                    label={t("prefs.terminal.fontSize")}
                    type="number"
                    min={9}
                    max={30}
                    value={prefs.size}
                    onChange={(event) => {
                      setPrefs({ ...prefs, size: event.target.value });
                    }}
                  />
                }
              />
              {toggle("ligatures")}
              <SettingsRow
                icon="Terminal"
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
                icon="Terminal"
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
                icon="Terminal"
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
      <ModalShell
        open={reset}
        children={null}
        onOpenChange={setReset}
        title={t("terminalSettingsExamples.confirmReset")}
        subtitle={t("terminalSettingsExamples.resetBody")}
        size="358"
        closeLabel={t("common.close")}
        primaryAction={{
          label: t("terminalSettingsExamples.reset"),
          onClick: () => {
            setPrefs(terminalDefaults);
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
      />
    </div>
  );
}
