import {
  CapsuleButton,
  Dialog,
  EmptyState,
  InlineAlert,
  LicenceCard,
  ModalShell,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  TextField,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { useT } from "../../i18n.js";
import { PreviewHeading } from "./lifecycle.js";

const sampleLicences = [
  {
    id: "platform",
    name: "systemRound.licence.platform",
    status: "noNeed",
    end: "systemRound.licence.open",
    detail: "systemRound.licence.enterprise",
    tone: "neutral",
  },
  {
    id: "neo4j",
    name: "",
    status: "missing",
    end: "systemRound.licence.openOther",
    detail: "systemRound.licence.neoEnterprise",
    tone: "neutral",
  },
  {
    id: "database",
    name: "systemRound.module.database",
    status: "valid",
    end: "2027-03-01",
    detail: "systemRound.licence.backups",
    tone: "success",
  },
  {
    id: "security",
    name: "systemControls.licence.sample",
    status: "soon",
    end: "2026-12-03",
    detail: "systemRound.licence.rulePacks",
    tone: "warning",
  },
  {
    id: "seo",
    name: "systemRound.licence.seo",
    status: "expired",
    end: "2026-10-31",
    detail: "systemRound.licence.readonly",
    tone: "danger",
  },
  {
    id: "design",
    name: "systemRound.module.design",
    status: "invalid",
    end: "systemRound.licence.mismatch",
    detail: "systemRound.licence.replaceHelp",
    tone: "danger",
  },
] as const;
type Licence = (typeof sampleLicences)[number];
type LicenceKind = "key" | "file" | "code";

export function LicencesExample({
  navigation,
  onModules,
}: Readonly<{ navigation: ReactNode; onModules: () => void }>): React.JSX.Element {
  const { t } = useT();
  const [empty, setEmpty] = useState(false);
  const [selected, setSelected] = useState<Licence>();
  const [online, setOnline] = useState(false);
  const [kind, setKind] = useState<LicenceKind>("key");
  const [value, setValue] = useState("");
  const [installed, setInstalled] = useState<Readonly<Record<string, boolean>>>({});
  const pick = (licence: Licence) => {
    setKind("key");
    setValue("");
    setSelected(licence);
  };
  const name = (licence: Licence) => (licence.id === "neo4j" ? "neo4j" : t(licence.name));
  const defaultLicence = sampleLicences[1];

  return (
    <>
      <PreviewHeading title={t("nav.system")} body={t("systemRound.lead")}>
        <label className="dw-select-field">
          <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
          <select
            value={empty ? "empty" : "normal"}
            onChange={(event) => {
              setEmpty(event.currentTarget.value === "empty");
            }}
          >
            <option value="normal">{t("system.tab.licences")}</option>
            <option value="empty">{t("systemControls.licence.none")}</option>
          </select>
        </label>
        {!empty && (
          <CapsuleButton
            variant="Prominent"
            icon="Plus"
            onClick={() => {
              pick(defaultLicence);
            }}
          >
            {t("systemControls.licence.add")}
          </CapsuleButton>
        )}
      </PreviewHeading>
      {navigation}
      <div
        role="tabpanel"
        id="system-controls-panel-licences"
        aria-labelledby="system-controls-tab-licences"
      >
        {empty ? (
          <div className="dw-system-licence-empty">
            <EmptyState
              icon="Shield"
              title={t("systemControls.licence.none")}
              body={t("systemControls.licence.noneHelp")}
              action={
                <CapsuleButton variant="Prominent" onClick={onModules}>
                  {t("systemRound.openModules")}
                </CapsuleButton>
              }
            />
          </div>
        ) : (
          <div className="dw-system-licence-grid">
            {sampleLicences.map((licence) => {
              const { id, status, end, detail, tone } = licence;
              const override = installed[id];
              const hasLicence = override ?? (status !== "noNeed" && status !== "missing");
              const overrideStatus = override ? "valid" : "missing";
              const overrideTone = override ? "success" : "neutral";
              const currentStatus = override === undefined ? status : overrideStatus;
              const statusTone = override === undefined ? tone : overrideTone;
              let expiry: string | undefined;
              if (override === true) expiry = "2027-11-20";
              if (override === undefined) expiry = /^\d/.test(end) ? end : t(end);
              return (
                <LicenceCard
                  key={id}
                  name={name(licence)}
                  edition={
                    id === "platform" || id === "neo4j"
                      ? t("system.communityEdition")
                      : t("systemRound.licence.team")
                  }
                  status={t(
                    currentStatus === "noNeed"
                      ? "systemRound.licence.noNeed"
                      : `systemControls.licence.${currentStatus}`,
                  )}
                  statusTone={statusTone}
                  ends={expiry}
                  unlocks={t(detail)}
                  primaryActionLabel={t(
                    hasLicence ? "systemRound.licence.replace" : "systemControls.licence.add",
                  )}
                  onPrimaryAction={() => {
                    pick(licence);
                  }}
                  {...(hasLicence
                    ? {
                        secondaryActionLabel: t("systemControls.remove"),
                        onSecondaryAction: () => {
                          setInstalled({ ...installed, [id]: false });
                        },
                      }
                    : {})}
                />
              );
            })}
          </div>
        )}
      </div>
      {selected !== undefined && (
        <ModalShell
          open={!online}
          size="520"
          title={t("systemRound.licence.addFor", { name: name(selected) })}
          subtitle={t("systemRound.licence.addHelp")}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
          secondaryAction={{
            label: t("common.cancel"),
            onClick: () => {
              setSelected(undefined);
            },
          }}
          primaryAction={{
            label: t("systemControls.apply"),
            disabled: !value.trim(),
            onClick: () => {
              setOnline(true);
            },
          }}
        >
          <div className="dw-review-section">
            <SegmentedControl
              name="system-licence-kind"
              label={t("systemControls.licence.form")}
              value={kind}
              onChange={(next) => {
                setKind(next);
                setValue("");
              }}
              options={
                [
                  { value: "key", label: t("systemControls.licence.key") },
                  { value: "file", label: t("systemControls.licence.file") },
                  { value: "code", label: t("systemControls.licence.code") },
                ] as const
              }
            />
            {kind === "file" ? (
              <TextField
                label={t("systemControls.licence.file")}
                type="file"
                onChange={(event) => {
                  setValue(event.currentTarget.files?.[0]?.name ?? "");
                }}
              />
            ) : (
              <TextField
                label={t(`systemControls.licence.${kind}`)}
                dir="ltr"
                type="password"
                autoComplete="off"
                value={value}
                placeholder={kind === "key" ? "EXAMPLE-1234-••••" : "EXAMPLE-1234"}
                onChange={(event) => {
                  setValue(event.currentTarget.value);
                }}
              />
            )}
            <SettingsGroup>
              <SettingsRow
                label={t("systemRound.licence.covers")}
                control={
                  <bdi>
                    {name(selected)} · {t("systemRound.licence.enterpriseEdition")}
                  </bdi>
                }
              />
              <SettingsRow
                label={t("systemRound.licence.ends")}
                control={<bdi dir="ltr">2027-11-20</bdi>}
              />
            </SettingsGroup>
            {selected.id === "neo4j" && (
              <InlineAlert
                tone="Warning"
                title={t("systemRound.licence.warning")}
                body={t("systemRound.licence.warningHelp")}
              />
            )}
          </div>
        </ModalShell>
      )}
      <Dialog
        open={online}
        icon="Globe"
        title={t("systemRound.licence.online")}
        body={t("systemRound.licence.onlineHelp", { host: "licence.example.org" })}
        onOpenChange={setOnline}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setOnline(false);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                if (selected !== undefined) setInstalled({ ...installed, [selected.id]: true });
                setOnline(false);
                setSelected(undefined);
                setValue("");
              }}
            >
              {t("systemRound.licence.checkOnline")}
            </CapsuleButton>
          </>
        }
      />
    </>
  );
}
