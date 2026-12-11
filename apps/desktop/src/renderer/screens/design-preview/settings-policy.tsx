import {
  type ActionMode,
  CapsuleButton,
  Dialog,
  SectionHeader,
  SideSheetShell,
  InlineAlert,
  ModalShell,
  ModeMenu,
  PresetTile,
  RuleRow,
  SettingsGroup,
  SettingsRow,
  Tag,
  TextField,
  Toast,
  Toggle,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { SettingsConfirm } from "./settings-controls.js";

const actions = [
  "read",
  "commit",
  "request",
  "merge",
  "install",
  "migrate",
  "infra",
  "spend",
] as const;
const modalActions = [
  ["merge", "desktopPolicy.action.merge"],
  ["commit", "settingsDialog.branchPush"],
  ["install", "desktopPolicy.action.install"],
  ["read", "settingsDialog.runTests"],
  ["web", "settingsDialog.useWeb"],
  ["delete", "settingsDialog.deleteExternal"],
] as const;
type Action = (typeof actions)[number] | (typeof modalActions)[number][0];
const actionIcons = {
  read: "Terminal",
  commit: "Branch",
  request: "External",
  merge: "Check",
  install: "Package",
  migrate: "Terminal",
  infra: "Sliders",
  spend: "Coins",
  web: "Globe",
  delete: "Trash",
} as const;
const locked = new Set<Action>(["merge", "migrate", "infra"]);
const presets = ["supervised", "balanced", "autopilot"] as const;
const levels = { supervised: 1, balanced: 2, autopilot: 3 } as const;
const presetIcons = { supervised: "Eye", balanced: "Sliders", autopilot: "Rocket" } as const;
type Preset = (typeof presets)[number];
const scopes = ["global", "workspace", "project", "agent"] as const;
const exampleRuleMatches: Readonly<Partial<Record<number, number>>> = { 1: 3, 2: 2 };
type Scope = (typeof scopes)[number];

const actionIds: Readonly<Record<Action, string>> = {
  read: "code.read",
  commit: "git.commit",
  request: "git.request.open",
  merge: "git.merge",
  install: "deps.install",
  migrate: "db.migrate",
  infra: "infra.edit",
  spend: "budget.override",
  web: "web.open",
  delete: "file.delete",
};

function inherited(preset: Preset, action: Action): ActionMode {
  if (locked.has(action)) return "Ask";
  if (action === "read") return "Auto";
  if (preset === "supervised") return "Ask";
  if (action === "install") return preset === "balanced" ? "Notify" : "Auto";
  if (action === "spend" || action === "web") return "Ask";
  if (action === "delete") return "Off";
  return "Auto";
}

export function PolicyExamples({
  page = false,
  scope: pageScope,
  scopePicker,
}: Readonly<{ page?: boolean; scope?: Scope; scopePicker?: ReactNode }> = {}): React.JSX.Element {
  const { t } = useT();
  const scope = pageScope ?? "project";
  const Confirm = page ? Dialog : SettingsConfirm;
  const [preset, setPreset] = useState<Preset>("balanced");
  const [lockdown, setLockdown] = useState(false);
  const [overrides, setOverrides] = useState<
    Partial<Record<Scope, Partial<Record<Action, ActionMode | undefined>>>>
  >({});
  const [pending, setPending] = useState<Action>();
  const [why, setWhy] = useState<Action>();
  const [last, setLast] =
    useState<Readonly<{ scope: Scope; action: Action; previous?: ActionMode | undefined }>>();
  const scoped = overrides[scope] ?? {};
  const rows = page
    ? actions.map((action) => [action, `desktopPolicy.action.${action}`] as const)
    : modalActions;
  const explainAction = rows.find(([action]) => action === why)?.[1] ?? "desktopPolicy.explain";
  const inheritedMode = (action: Action): ActionMode => {
    if (locked.has(action)) return "Ask";
    for (const parent of scopes.slice(0, scopes.indexOf(scope)).reverse()) {
      const override = overrides[parent]?.[action];
      if (override !== undefined) return override;
    }
    return inherited(preset, action);
  };
  const labels: Record<ActionMode, string> = {
    Auto: t("mode.auto"),
    Notify: t("mode.notify"),
    Ask: t("mode.ask"),
    Off: t("mode.off"),
  };

  function effectiveMode(action: Action): ActionMode {
    if (lockdown && action === "web") return "Off";
    return scoped[action] ?? inheritedMode(action);
  }

  function setAction(action: Action, mode: ActionMode): void {
    setLast({ scope, action, previous: scoped[action] });
    setOverrides({ ...overrides, [scope]: { ...scoped, [action]: mode } });
  }

  function removeOverride(action: Action): void {
    setOverrides({ ...overrides, [scope]: { ...scoped, [action]: undefined } });
    setLast(undefined);
  }

  function undo(): void {
    if (!last) return;
    setOverrides({
      ...overrides,
      [last.scope]: { ...overrides[last.scope], [last.action]: last.previous },
    });
    setLast(undefined);
  }

  return (
    <div className="dw-settings-pane">
      <header className="dw-review-heading">
        <div className="dw-settings-pane__head">
          <h3 className="dw-type-title-l">{t("prefs.nav.autonomy")}</h3>
          <p className="dw-text-secondary">{t("desktopPolicy.description")}</p>
        </div>
        {scopePicker}
      </header>
      {!page && (
        <>
          <SectionHeader label={t("systemRound.preset")} />
          <SettingsGroup>
            <SettingsRow
              label={t("systemRound.preset")}
              description={t("settingsDialog.presetLead")}
              control={
                <select
                  value={preset}
                  aria-label={t("systemRound.preset")}
                  onChange={(event) => {
                    const next = presets.find((item) => item === event.currentTarget.value);
                    if (next) setPreset(next);
                  }}
                >
                  {presets.map((item) => (
                    <option key={item} value={item}>
                      {t(`prefs.autonomy.${item}`)}
                    </option>
                  ))}
                </select>
              }
            />
          </SettingsGroup>
          <SectionHeader label={t("settingsPreview.lockdown")} />
          <SettingsGroup>
            <SettingsRow
              label={t("settingsPreview.lockdown")}
              description={t("settingsDialog.lockdown")}
              control={
                <Toggle
                  label={t("settingsPreview.lockdown")}
                  checked={lockdown}
                  onChange={setLockdown}
                />
              }
            />
          </SettingsGroup>
        </>
      )}
      {page && scope !== "workspace" && scope !== "global" && (
        <p className="dw-type-caption dw-text-secondary">{t("settingsScenes.inherits")}</p>
      )}
      {page && <SectionHeader label={t("systemRound.preset")} />}
      {page && (
        <div className="dw-preview-kpis">
          {presets.map((item) => (
            <PresetTile
              key={item}
              level={levels[item]}
              icon={presetIcons[item]}
              name="example-preset"
              value={item}
              checked={preset === item}
              onChange={setPreset}
              title={t(`prefs.autonomy.${item}`)}
              description={t(`prefs.autonomy.${item}Desc`)}
            />
          ))}
        </div>
      )}
      {last && page && (
        <Toast
          tone="undo"
          className="dw-settings-policy-toast"
          message={t("desktopPolicy.changed")}
          actionLabel={t("desktopPolicy.undo")}
          onAction={undo}
        />
      )}
      {last && !page && (
        <InlineAlert
          tone="Info"
          title={t("desktopPolicy.changed")}
          primary={{ label: t("desktopPolicy.undo"), onClick: undo }}
        />
      )}
      {page && (
        <div className="dw-review-actions dw-preview-split">
          <SectionHeader label={t("settingsScenes.actions")} />
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setPreset("balanced");
              setOverrides({ ...overrides, [scope]: {} });
              setLast(undefined);
            }}
          >
            {t("settingsScenes.resetBalanced")}
          </CapsuleButton>
        </div>
      )}
      {!page && <SectionHeader label={t("settingsScenes.actions")} />}
      <SettingsGroup>
        {rows.map(([action, key]) => {
          const label = t(key);
          let description: string | undefined;
          if (scoped[action] !== undefined) description = t("desktopPolicy.override");
          else if (!page && locked.has(action)) description = t("desktopPolicy.locked");
          return (
            <SettingsRow
              key={action}
              {...(page ? { icon: actionIcons[action] } : {})}
              label={label}
              locked={locked.has(action)}
              description={description}
              control={
                <div className="dw-review-actions">
                  <ModeMenu
                    label={label}
                    mode={effectiveMode(action)}
                    modeLabels={labels}
                    {...(locked.has(action) ? { modes: ["Ask"] } : {})}
                    disabled={lockdown && action === "web"}
                    onChange={(mode) => {
                      if (action === "install" && mode === "Auto") setPending(action);
                      else setAction(action, mode);
                    }}
                    why={{
                      label: t("desktopPolicy.explain"),
                      onSelect: () => {
                        setWhy(action);
                      },
                    }}
                  />
                  {scoped[action] !== undefined && (
                    <CapsuleButton
                      variant="Plain"
                      onClick={() => {
                        removeOverride(action);
                      }}
                    >
                      {t("designPreview.reset")}
                    </CapsuleButton>
                  )}
                </div>
              }
            />
          );
        })}
      </SettingsGroup>
      <Confirm
        open={pending !== undefined}
        icon="Package"
        title={t("desktopPolicy.confirm")}
        body={t("desktopPolicy.confirmBody")}
        onOpenChange={(open) => {
          if (!open) setPending(undefined);
        }}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setPending(undefined);
              }}
            >
              {t("settingsScenes.keepNotify")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                if (pending === undefined) return;
                setAction(pending, "Auto");
                setPending(undefined);
              }}
            >
              {t("desktopPolicy.setAuto")}
            </CapsuleButton>
          </>
        }
      />
      {why !== undefined && (
        <SideSheetShell
          open
          title={t("desktopPolicy.explain")}
          itemKey={`autonomy.${actionIds[why]}`}
          width={600}
          closeLabel={t("common.close")}
          onClose={() => {
            setWhy(undefined);
          }}
        >
          <div className="dw-review-section">
            <h2>{t(explainAction)}</h2>
            <RuleRow
              ruleName={actionIds[why]}
              detail={t(locked.has(why) ? "desktopPolicy.locked" : "desktopPolicy.inherited")}
              matches
              matchLabel={labels[effectiveMode(why)]}
            />
            <SettingsGroup>
              {(["global", "workspace", "project"] as const).map((item) => (
                <SettingsRow
                  key={item}
                  icon="Shield"
                  label={t(`desktopPolicy.scope.${item}`)}
                  locked={item === "global" && locked.has(why)}
                  description={t(
                    item === scope ? "desktopPolicy.currentScope" : "desktopPolicy.inherited",
                  )}
                  control={
                    <Tag tone="neutral">
                      {labels[overrides[item]?.[why] ?? inherited(preset, why)]}
                    </Tag>
                  }
                />
              ))}
            </SettingsGroup>
            <SectionHeader label={t("settingsScenes.configKey")} />
            <div className="dw-review-card dw-review-actions dw-preview-split">
              <bdi dir="ltr" className="dw-type-mono-s">
                app config get autonomy.{actionIds[why]}
              </bdi>
              <CapsuleButton
                icon="Copy"
                onClick={() => {
                  void desktop.dialog.copyText(`app config get autonomy.${actionIds[why]}`);
                }}
              >
                {t("firstRun.recovery.copy")}
              </CapsuleButton>
            </div>
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}

interface Rule {
  id: number;
  action: string;
  condition: string;
  mode: ActionMode;
}

export function PolicyRulesExamples({
  page = false,
}: Readonly<{ page?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [rules, setRules] = useState<Rule[]>([
    { id: 1, action: "git.merge", condition: t("desktopPolicy.docsRule"), mode: "Auto" },
    { id: 2, action: "git.push", condition: t("desktopPolicy.branchRule"), mode: "Ask" },
    { id: 3, action: "deps.install", condition: t("desktopPolicy.installRule"), mode: "Ask" },
  ]);
  const [draft, setDraft] = useState<Rule>();
  const labels: Record<ActionMode, string> = {
    Auto: t("mode.auto"),
    Notify: t("mode.notify"),
    Ask: t("mode.ask"),
    Off: t("mode.off"),
  };

  return (
    <div className="dw-settings-pane">
      {!page && (
        <header className="dw-settings-pane__head">
          <h3 className="dw-type-title-l">{t("desktopPolicy.rules")}</h3>
          <p className="dw-text-secondary">{t("desktopPolicy.rulesBody")}</p>
        </header>
      )}
      <CapsuleButton
        icon="Plus"
        onClick={() => {
          setDraft({
            id: Math.max(0, ...rules.map(({ id }) => id)) + 1,
            action: "git.merge",
            condition: "",
            mode: "Ask",
          });
        }}
      >
        {t("desktopPolicy.addRule")}
      </CapsuleButton>
      {rules.map((rule) => (
        <div className="dw-review-card dw-review-section" key={rule.id}>
          <RuleRow
            ruleName={rule.action}
            detail={rule.condition}
            matches={rule.id === 1 || rule.id === 2}
            matchLabel={labels[rule.mode]}
            onReset={() => {
              setDraft(rule);
            }}
            resetLabel={t("wizard.review.edit")}
          />
          <p className="dw-text-secondary">
            {t("desktopPolicy.dryRun", { count: exampleRuleMatches[rule.id] ?? 0 })}
          </p>
        </div>
      ))}
      <ModalShell
        open={draft !== undefined}
        onOpenChange={() => {
          setDraft(undefined);
        }}
        title={t("desktopPolicy.addRule")}
        closeLabel={t("common.close")}
        size="568"
      >
        {draft && (
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.condition.trim() === "") return;
              setRules(
                rules.some(({ id }) => id === draft.id)
                  ? rules.map((rule) => (rule.id === draft.id ? draft : rule))
                  : [...rules, draft],
              );
              setDraft(undefined);
            }}
          >
            <TextField
              label={t("desktopPolicy.ruleAction")}
              value={draft.action}
              onChange={(event) => {
                setDraft({ ...draft, action: event.target.value });
              }}
              dir="ltr"
              required
            />
            <TextField
              label={t("desktopPolicy.condition")}
              value={draft.condition}
              onChange={(event) => {
                setDraft({ ...draft, condition: event.target.value });
              }}
              required
            />
            <ModeMenu
              label={t("desktopPolicy.result")}
              mode={draft.mode}
              modeLabels={labels}
              onChange={(mode) => {
                setDraft({ ...draft, mode });
              }}
            />
            <CapsuleButton type="submit">{t("common.save")}</CapsuleButton>
          </form>
        )}
      </ModalShell>
    </div>
  );
}
