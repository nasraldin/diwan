import {
  type ActionMode,
  CapsuleButton,
  InlineAlert,
  ModalShell,
  ModeMenu,
  PresetTile,
  RuleRow,
  SettingsGroup,
  SettingsRow,
  Tag,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";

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
type Action = (typeof actions)[number];
const locked = new Set<Action>(["merge", "migrate", "infra"]);
const presets = ["supervised", "balanced", "autopilot"] as const;
const levels = { supervised: 1, balanced: 2, autopilot: 3 } as const;
type Preset = (typeof presets)[number];
const scopes = ["global", "workspace", "project", "agent"] as const;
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
};

function inherited(preset: Preset, action: Action): ActionMode {
  if (locked.has(action)) return "Ask";
  if (action === "read") return "Auto";
  if (preset === "supervised") return "Ask";
  if (action === "install") return preset === "balanced" ? "Notify" : "Auto";
  if (action === "spend") return "Ask";
  return "Auto";
}

export function PolicyExamples(): React.JSX.Element {
  const { t } = useT();
  const [scope, setScope] = useState<Scope>("project");
  const [preset, setPreset] = useState<Preset>("balanced");
  const [overrides, setOverrides] = useState<
    Partial<Record<Scope, Partial<Record<Action, ActionMode | undefined>>>>
  >({});
  const [pending, setPending] = useState<Action>();
  const [why, setWhy] = useState<Action>();
  const [last, setLast] =
    useState<Readonly<{ scope: Scope; action: Action; previous?: ActionMode | undefined }>>();
  const scoped = overrides[scope] ?? {};
  const labels: Record<ActionMode, string> = {
    Auto: t("mode.auto"),
    Notify: t("mode.notify"),
    Ask: t("mode.ask"),
    Off: t("mode.off"),
  };

  function setAction(action: Action, mode: ActionMode): void {
    setLast({ scope, action, previous: scoped[action] });
    setOverrides({ ...overrides, [scope]: { ...scoped, [action]: mode } });
  }

  function removeOverride(action: Action): void {
    setOverrides({ ...overrides, [scope]: { ...scoped, [action]: undefined } });
    setLast(undefined);
  }

  return (
    <div className="dw-settings-pane">
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("prefs.nav.autonomy")}</h3>
        <p className="dw-text-secondary">{t("desktopPolicy.description")}</p>
      </header>
      <label>
        {t("management.profile.scope")}{" "}
        <select
          value={scope}
          onChange={(event) => {
            setScope(event.target.value as Scope);
          }}
        >
          {scopes.map((item) => (
            <option key={item} value={item}>
              {t(`desktopPolicy.scope.${item}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="dw-preview-kpis">
        {presets.map((item) => (
          <PresetTile
            key={item}
            level={levels[item]}
            icon="Shield"
            name="example-preset"
            value={item}
            checked={preset === item}
            onChange={setPreset}
            title={t(`prefs.autonomy.${item}`)}
            description={t(`prefs.autonomy.${item}Desc`)}
          />
        ))}
      </div>
      {last && (
        <InlineAlert
          tone="Info"
          title={t("desktopPolicy.changed")}
          primary={{
            label: t("desktopPolicy.undo"),
            onClick: () => {
              setOverrides({
                ...overrides,
                [last.scope]: { ...overrides[last.scope], [last.action]: last.previous },
              });
              setLast(undefined);
            },
          }}
        />
      )}
      <SettingsGroup>
        {actions.map((action) => {
          const label = t(`desktopPolicy.action.${action}`);
          return (
            <SettingsRow
              key={action}
              icon="Shield"
              label={label}
              locked={locked.has(action)}
              {...(scoped[action] !== undefined
                ? { description: t("desktopPolicy.override") }
                : {})}
              control={
                <div className="dw-review-actions">
                  <ModeMenu
                    label={label}
                    mode={scoped[action] ?? inherited(preset, action)}
                    modeLabels={labels}
                    {...(locked.has(action) ? { modes: ["Ask"] } : {})}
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
      <ModalShell
        open={pending !== undefined}
        children={null}
        onOpenChange={() => {
          setPending(undefined);
        }}
        title={t("desktopPolicy.confirm")}
        subtitle={t("desktopPolicy.confirmBody")}
        closeLabel={t("common.close")}
        size="568"
        primaryAction={{
          label: t("desktopPolicy.setAuto"),
          onClick: () => {
            if (pending === undefined) return;
            setAction(pending, "Auto");
            setPending(undefined);
          },
        }}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setPending(undefined);
          },
        }}
      />
      <ModalShell
        open={why !== undefined}
        onOpenChange={() => {
          setWhy(undefined);
        }}
        title={t("desktopPolicy.explain")}
        closeLabel={t("common.close")}
        size="568"
      >
        {why !== undefined && (
          <div className="dw-review-section">
            <RuleRow
              ruleName={actionIds[why]}
              detail={t(locked.has(why) ? "desktopPolicy.locked" : "desktopPolicy.inherited")}
              matches
              matchLabel={labels[scoped[why] ?? inherited(preset, why)]}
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
          </div>
        )}
      </ModalShell>
    </div>
  );
}

interface Rule {
  id: number;
  action: string;
  condition: string;
  mode: ActionMode;
}

export function PolicyRulesExamples(): React.JSX.Element {
  const { t } = useT();
  const [rules, setRules] = useState<Rule[]>([
    { id: 1, action: "git.merge", condition: t("desktopPolicy.docsRule"), mode: "Auto" },
    { id: 2, action: "git.push", condition: t("desktopPolicy.branchRule"), mode: "Ask" },
    { id: 3, action: "deps.install", condition: t("desktopPolicy.installRule"), mode: "Notify" },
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
      <header className="dw-settings-pane__head">
        <h3 className="dw-type-title-l">{t("desktopPolicy.rules")}</h3>
        <p className="dw-text-secondary">{t("desktopPolicy.rulesBody")}</p>
      </header>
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
        <div className="dw-review-section" key={rule.id}>
          <RuleRow
            ruleName={rule.action}
            detail={rule.condition}
            matches={rule.mode === "Auto"}
            matchLabel={labels[rule.mode]}
            onReset={() => {
              setDraft(rule);
            }}
            resetLabel={t("wizard.review.edit")}
          />
          <p className="dw-text-secondary">
            {t("desktopPolicy.dryRun", { count: rule.id === 1 ? 3 : rule.id === 2 ? 2 : 0 })}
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
