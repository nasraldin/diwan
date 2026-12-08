import type { ProviderAccount, Runner } from "@diwan/contracts";
import {
  CapsuleButton,
  Checkbox,
  ColourSwatch,
  Icon,
  IconCell,
  InlineAlert,
  RadioGroup,
  SegmentedControl,
  TemplateTile,
  TextField,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { desktop } from "../bridge.js";
import { type Translator, useT } from "../i18n.js";
import { agentOfProvider } from "../present.js";
import {
  type ProjectDraft,
  type ProjectStep,
  type UpdateProjectDraft,
  colours,
  commands,
  commitOptions,
  draftKey,
  draftSlug,
  hasHostedRepository,
  hosts,
  icons,
  licences,
  presets,
  roles,
  starterModes,
  templates,
  visibility,
} from "./new-project-draft.js";

interface StepProps {
  draft: ProjectDraft;
  update: UpdateProjectDraft;
}

function Group({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>): React.JSX.Element {
  return (
    <fieldset className="dw-project-wizard__group">
      <legend className="dw-type-overline dw-text-secondary">{label}</legend>
      {children}
    </fieldset>
  );
}

function Multiline({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  onChange: (value: string) => void;
}>): React.JSX.Element {
  return (
    <label className="dw-project-wizard__area">
      <span className="dw-type-body-s-strong">{label}</span>
      <textarea
        value={value}
        rows={2}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
    </label>
  );
}

export function BasicsStep({ draft, update }: Readonly<StepProps>): React.JSX.Element {
  const { t } = useT();
  const key = draftKey(draft);
  return (
    <>
      <div className="dw-project-wizard__pair">
        <TextField
          label={t("wizard.basics.nameLabel")}
          value={draft.name}
          required
          onChange={(event) => {
            update("name", event.currentTarget.value);
          }}
        />
        <TextField
          dir="ltr"
          label={t("wizard.basics.key")}
          value={key}
          required
          maxLength={5}
          helper={
            key.length >= 2 ? t("wizard.basics.keyHint", { key }) : t("validation.projectKey")
          }
          onChange={(event) => {
            update("key", event.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
          }}
        />
      </div>
      <Multiline
        label={t("wizard.basics.description")}
        value={draft.description}
        onChange={(value) => {
          update("description", value);
        }}
      />
      <Group label={t("firstRun.workspace.colour")}>
        <RadioGroup label={t("firstRun.workspace.colour")} className="dw-project-wizard__options">
          {colours.map((colour) => (
            <ColourSwatch
              key={colour}
              label={t(`firstRun.workspace.colour.${colour}`)}
              name="project-colour"
              colour={colour}
              value={colour}
              checked={draft.colour === colour}
              onChange={(value) => {
                update("colour", value);
              }}
            />
          ))}
        </RadioGroup>
      </Group>
      <Group label={t("firstRun.workspace.icon")}>
        <RadioGroup label={t("firstRun.workspace.icon")} className="dw-project-wizard__options">
          {icons.map(({ id, icon }) => (
            <IconCell
              key={id}
              name="project-icon"
              value={id}
              icon={icon}
              label={t(id === "globe" ? "wizard.basics.globe" : `firstRun.workspace.icon.${id}`)}
              checked={draft.icon === id}
              onChange={(value) => {
                update("icon", value);
              }}
            />
          ))}
        </RadioGroup>
      </Group>
    </>
  );
}

export function CodeStep({
  draft,
  update,
  workspaceName,
}: Readonly<StepProps & { workspaceName: string }>): React.JSX.Element {
  const { t } = useT();
  const [pickerError, setPickerError] = useState(false);
  const hosted = hasHostedRepository(draft);
  const showHost = draft.mode !== "local" || draft.publish;
  const choices =
    showHost && (draft.mode === "import" || draft.mode === "local")
      ? hosts.filter((host) => host !== "local")
      : hosts;
  const host = choices.some((choice) => choice === draft.host) ? draft.host : "github";

  async function chooseFolder(): Promise<void> {
    setPickerError(false);
    try {
      const path = await desktop.dialog.chooseFolder();
      if (path !== null) update("folder", path);
    } catch {
      setPickerError(true);
    }
  }

  return (
    <>
      {draft.mode === "local" && (
        <>
          <div className="dw-project-wizard__browse">
            <TextField
              dir="ltr"
              label={t("wizard.code.folder")}
              value={draft.folder}
              required
              onChange={(event) => {
                update("folder", event.currentTarget.value);
              }}
            />
            <CapsuleButton icon="Folder" onClick={() => void chooseFolder()}>
              {t("startRun.chooseFolder")}
            </CapsuleButton>
          </div>
          {pickerError && <InlineAlert tone="Error" title={t("wizard.code.pickerError")} />}
          <Checkbox
            label={t("wizard.code.publish")}
            checked={draft.publish}
            onChange={(publish) => {
              if (draft.host === "local") update("host", "github");
              update("publish", publish);
            }}
          />
          <SegmentedControl
            label={t("wizard.code.placement")}
            name="project-placement"
            options={[
              { value: "move", label: t("wizard.code.move") },
              { value: "keep", label: t("wizard.code.keep") },
            ]}
            value={draft.placement}
            onChange={(value) => {
              update("placement", value);
            }}
          />
        </>
      )}

      {showHost && (
        <SegmentedControl
          name="project-host"
          label={t("wizard.code.host")}
          options={choices.map((value) => ({ value, label: t(`wizard.host.${value}`) }))}
          value={host}
          onChange={(value) => {
            update("host", value);
            if (value === "local") update("publish", false);
            if (value !== "gitlab" && draft.visibility === "internal")
              update("visibility", "private");
          }}
        />
      )}

      {draft.mode === "import" && (
        <>
          <InlineAlert tone="Info" title={t("wizard.code.searchUnavailable")} />
          <TextField
            dir="ltr"
            type="url"
            label={t("wizard.code.remote")}
            value={draft.remote}
            required
            onChange={(event) => {
              update("remote", event.currentTarget.value);
            }}
          />
        </>
      )}

      {hosted && (
        <>
          <div className="dw-project-wizard__pair">
            <TextField
              dir="ltr"
              label={t("wizard.code.owner")}
              value={draft.owner}
              required
              onChange={(event) => {
                update("owner", event.currentTarget.value);
              }}
            />
            <TextField
              dir="ltr"
              label={t("wizard.code.repository")}
              value={draftSlug(draft)}
              required
              onChange={(event) => {
                update("slug", event.currentTarget.value);
              }}
            />
          </div>
          <Group label={t("wizard.code.visibility")}>
            <SegmentedControl
              name="project-visibility"
              label={t("wizard.code.visibility")}
              options={visibility
                .filter((value) => value !== "internal" || host === "gitlab")
                .map((value) => ({ value, label: t(`wizard.visibility.${value}`) }))}
              value={
                host === "gitlab" || draft.visibility !== "internal" ? draft.visibility : "private"
              }
              onChange={(value) => {
                update("visibility", value);
              }}
            />
          </Group>
        </>
      )}

      {(draft.mode === "new" || draft.mode === "import" || hosted) && (
        <TextField
          dir="ltr"
          label={t("wizard.code.branch")}
          value={draft.branch}
          required
          onChange={(event) => {
            update("branch", event.currentTarget.value);
          }}
        />
      )}

      {draft.mode === "new" && (
        <p className="dw-type-caption dw-text-secondary">
          {t("wizard.code.inWorkspace", { workspace: workspaceName })}
        </p>
      )}
    </>
  );
}

export function StarterStep({ draft, update }: Readonly<StepProps>): React.JSX.Element {
  const { t } = useT();
  return (
    <>
      <SegmentedControl
        name="project-starter"
        label={t("wizard.starter.heading")}
        options={starterModes.map((value) => ({ value, label: t(`wizard.starter.${value}`) }))}
        value={draft.starter}
        onChange={(value) => {
          update("starter", value);
        }}
      />
      {draft.starter === "template" && (
        <div className="dw-project-wizard__templates">
          {templates.map(([id, title, description]) => (
            <TemplateTile
              key={id}
              title={title}
              description={description}
              selected={draft.template === id}
              onSelect={() => {
                update("template", id);
              }}
            />
          ))}
        </div>
      )}
      {draft.starter === "describe" && (
        <Multiline
          label={t("wizard.starter.idea")}
          value={draft.idea}
          onChange={(value) => {
            update("idea", value);
          }}
        />
      )}
      <Group label={t("wizard.starter.commit")}>
        <div className="dw-project-wizard__pair">
          {commitOptions.map((option) => (
            <Checkbox
              key={option}
              label={t(`wizard.starter.${option}`)}
              checked={draft.commit.includes(option)}
              onChange={(checked) => {
                update(
                  "commit",
                  checked
                    ? [...draft.commit, option]
                    : draft.commit.filter((item) => item !== option),
                );
              }}
            />
          ))}
        </div>
      </Group>
      <label className="dw-select-field">
        <span className="dw-type-body-s-strong">{t("wizard.starter.licence")}</span>
        <select
          value={draft.licence}
          onChange={(event) => {
            const chosen = licences.find((item) => item === event.currentTarget.value);
            if (chosen !== undefined) update("licence", chosen);
          }}
        >
          {licences.map((item) => (
            <option key={item} value={item}>
              {item === "none" ? t("wizard.starter.noLicence") : item}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function ContextStep({ draft, update }: Readonly<StepProps>): React.JSX.Element {
  const { t } = useT();
  return (
    <>
      <Multiline
        label={t("wizard.context.summary")}
        value={draft.summary}
        onChange={(value) => {
          update("summary", value);
        }}
      />
      <TextField
        label={t("wizard.context.stack")}
        value={draft.stack}
        onChange={(event) => {
          update("stack", event.currentTarget.value);
        }}
      />
      <Group label={t("wizard.context.commands")}>
        <div className="dw-project-wizard__pair">
          {commands.map((command) => (
            <TextField
              key={command}
              dir="ltr"
              label={t(`wizard.context.${command}`)}
              spellCheck={false}
              value={draft.commands[command]}
              onChange={(event) => {
                update("commands", { ...draft.commands, [command]: event.currentTarget.value });
              }}
            />
          ))}
        </div>
      </Group>
      <TextField
        dir="ltr"
        label={t("wizard.context.paths")}
        value={draft.paths}
        onChange={(event) => {
          update("paths", event.currentTarget.value);
        }}
      />
      <Multiline
        label={t("wizard.context.rules")}
        value={draft.rules}
        onChange={(value) => {
          update("rules", value);
        }}
      />
    </>
  );
}

export function AgentsStep({
  draft,
  update,
  machines,
  accounts,
}: Readonly<
  StepProps & { machines: readonly Runner[]; accounts: readonly ProviderAccount[] }
>): React.JSX.Element {
  const { t } = useT();
  return (
    <>
      <Group label={t("wizard.agents.profiles")}>
        <div className="dw-project-wizard__pair">
          {roles.map((role) => (
            <label key={role} className="dw-select-field">
              <span className="dw-type-body-s-strong">{t(`wizard.agents.${role}`)}</span>
              <select
                value={draft.profiles[role] ?? ""}
                onChange={(event) => {
                  update("profiles", { ...draft.profiles, [role]: event.currentTarget.value });
                }}
              >
                <option value="">{t("wizard.agents.inherit")}</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {agentOfProvider(account.provider).name} · {account.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </Group>
      <label className="dw-select-field">
        <span className="dw-type-body-s-strong">{t("wizard.agents.autonomy")}</span>
        <select
          value={draft.preset}
          onChange={(event) => {
            const preset = presets.find((item) => item === event.currentTarget.value);
            if (preset !== undefined) update("preset", preset);
          }}
        >
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {t(preset === "inherit" ? "wizard.agents.inherit" : `preset.${preset}`)}
            </option>
          ))}
        </select>
      </label>
      <Group label={t("wizard.agents.budget")}>
        <div className="dw-project-wizard__budget">
          {(["daily", "monthly", "parallel"] as const).map((limit) => (
            <TextField
              key={limit}
              type="number"
              dir="ltr"
              min={limit === "parallel" ? 1 : 0}
              step={limit === "parallel" ? 1 : "0.01"}
              label={t(`wizard.agents.${limit}`)}
              value={draft[limit]}
              onChange={(event) => {
                update(limit, event.currentTarget.value);
              }}
            />
          ))}
        </div>
      </Group>
      <Group label={t("wizard.agents.machines")}>
        {machines.length === 0 ? (
          <p className="dw-type-body-s dw-text-secondary">{t("wizard.agents.noMachines")}</p>
        ) : (
          <div className="dw-project-wizard__options">
            {machines.map((machine) => (
              <Checkbox
                key={machine.id}
                label={<bdi>{machine.name}</bdi>}
                checked={draft.machines.includes(machine.id)}
                onChange={(checked) => {
                  update(
                    "machines",
                    checked
                      ? [...draft.machines, machine.id]
                      : draft.machines.filter((id) => id !== machine.id),
                  );
                }}
              />
            ))}
          </div>
        )}
      </Group>
    </>
  );
}

function codeSummary(t: Translator["t"], draft: ProjectDraft): ReactNode {
  if (draft.mode === "import") return <bdi>{draft.remote}</bdi>;
  if (hasHostedRepository(draft))
    return (
      <>
        {t(`wizard.host.${draft.host}`)} ·{" "}
        <bdi>
          {draft.owner}/{draftSlug(draft)}
        </bdi>{" "}
        · {t(`wizard.visibility.${draft.visibility}`)}
      </>
    );
  return draft.mode === "local" ? <bdi>{draft.folder}</bdi> : t("wizard.host.local");
}

export function ReviewStep({
  draft,
  onEdit,
}: Readonly<{ draft: ProjectDraft; onEdit: (step: ProjectStep) => void }>): React.JSX.Element {
  const { t } = useT();
  const template = templates.find(([id]) => id === draft.template)?.[1];
  const summaries: { step: ProjectStep; text: ReactNode }[] = [
    {
      step: "basics",
      text: (
        <>
          <bdi>{draft.name}</bdi> · <bdi>{draftKey(draft)}</bdi>
        </>
      ),
    },
    { step: "code", text: codeSummary(t, draft) },
    {
      step: "context",
      text: t("wizard.review.commandCount", {
        count: commands.filter((name) => draft.commands[name].trim() !== "").length,
      }),
    },
    {
      step: "agents",
      text: t(draft.preset === "inherit" ? "wizard.agents.inherit" : `preset.${draft.preset}`),
    },
  ];
  if (draft.mode === "new") {
    const starter = draft.starter === "template" ? template : t(`wizard.starter.${draft.starter}`);
    summaries.splice(2, 0, { step: "starter", text: starter });
  }

  return (
    <>
      <div id="project-provisioning-unavailable">
        <InlineAlert tone="Info" title={t("wizard.review.unavailable")} />
      </div>
      <div className="dw-project-wizard__summary">
        {summaries.map(({ step, text }) => (
          <div key={step} className="dw-project-wizard__summary-row">
            <div>
              <p className="dw-type-body-s-strong">{t(`wizard.step.${step}`)}</p>
              <p className="dw-type-body-s dw-text-secondary">{text}</p>
            </div>
            <CapsuleButton
              variant="Plain"
              aria-label={t("wizard.review.editStep", { step: t(`wizard.step.${step}`) })}
              onClick={() => {
                onEdit(step);
              }}
            >
              {t("wizard.review.edit")}
            </CapsuleButton>
          </div>
        ))}
      </div>
      <Group label={t("wizard.review.plan")}>
        <ul className="dw-project-wizard__plan">
          <li>
            <Icon name="Branch" size={16} /> {t(`wizard.review.${draft.mode}Plan`)}
          </li>
          {draft.mode === "new" && draft.starter === "template" && (
            <li>
              <Icon name="Package" size={16} /> {t("wizard.review.templatePlan", { template })}
            </li>
          )}
          {draft.mode === "new" &&
            draft.commit.map((option) => (
              <li key={option}>
                <Icon name="Check" size={16} /> {t(`wizard.starter.${option}`)}
              </li>
            ))}
          <li>
            <Icon name="Board" size={16} /> {t("wizard.review.boardPlan")}
          </li>
        </ul>
      </Group>
    </>
  );
}
