import {
  CapsuleButton,
  ConfirmationCard,
  EmptyState,
  InlineAlert,
  LogoSymbol,
  ModalShell,
  ProvisioningStep,
  SettingsGroup,
  SettingsRow,
  SideSheetShell,
  Tag,
  TextField,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const systemStates = [
  "running",
  "stopped",
  "starting",
  "unreachable",
  "background",
  "settings",
  "tray",
] as const;
type SystemState = (typeof systemStates)[number];
type ServiceAction = "stop" | "remove" | "update";

export function SystemStatusPreview(): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<SystemState>("starting");
  const [step, setStep] = useState(1);
  const [login, setLogin] = useState(true);
  const [notch, setNotch] = useState(false);
  const [action, setAction] = useState<ServiceAction>();
  const [keepData, setKeepData] = useState(true);

  function start(): void {
    setStep(0);
    setState("starting");
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.system")}>
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value as SystemState);
              setAction(undefined);
            }}
          >
            {systemStates.map((id) => (
              <option key={id} value={id}>
                {t(`systemPreview.${id}`)}
              </option>
            ))}
          </select>
        </label>
      </PreviewHeading>
      {state === "starting" && (
        <div className="dw-review-card dw-review-section">
          <h2>{t("systemPreview.starting")}</h2>
          <p>{t("systemPreview.startingBody")}</p>
          {(["postgres", "temporal", "server"] as const).map((service, index) => (
            <ProvisioningStep
              key={service}
              label={t(`controlPlane.component.${service}`)}
              state={index < step ? "done" : index === step ? "running" : "pending"}
            />
          ))}
          <CapsuleButton
            onClick={() => {
              if (step < 2) setStep(step + 1);
              else setState("running");
            }}
          >
            {t("common.continue")}
          </CapsuleButton>
        </div>
      )}
      {state === "stopped" && (
        <EmptyState
          icon="Server"
          title={t("systemPreview.stopped")}
          body={t("systemPreview.stoppedBody")}
          action={
            <div className="dw-review-actions">
              <CapsuleButton onClick={start}>{t("systemPreview.start")}</CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  navigate({ page: "system" });
                }}
              >
                {t("installation.processes")}
              </CapsuleButton>
            </div>
          }
        />
      )}
      {state === "unreachable" && (
        <EmptyState
          icon="Server"
          title={t("systemPreview.unreachable")}
          body={t("systemPreview.unreachableBody")}
          action={
            <div className="dw-review-actions">
              <CapsuleButton variant="Glass" onClick={start}>
                {t("controlPlane.action.retry")}
              </CapsuleButton>
              <CapsuleButton onClick={start}>{t("systemPreview.local")}</CapsuleButton>
            </div>
          }
        />
      )}
      {state === "background" && (
        <>
          <PreviewRows
            title={t("installation.processes")}
            rows={[
              {
                title: t("controlPlane.component.postgres"),
                description: t("installation.process.ready"),
              },
              {
                title: t("controlPlane.component.temporal"),
                description: t("installation.process.ready"),
              },
              {
                title: t("controlPlane.component.server"),
                description: t("installation.process.ready"),
              },
            ]}
          />
          <ModalShell
            open
            onOpenChange={() => { setState("running"); }}
            title={t("systemPreview.backgroundTitle")}
            subtitle={t("systemPreview.backgroundBody")}
            size="568"
            closeLabel={t("common.close")}
            primaryAction={{ label: t("common.done"), onClick: () => { setState("running"); } }}
          >
            <label>
              <input type="checkbox" /> {t("systemPreview.hideNotice")}
            </label>
          </ModalShell>
        </>
      )}
      {state === "running" && <InlineAlert tone="Info" title={t("systemPreview.running")} />}
      {state === "tray" && (
        <div className="dw-review-two-columns">
          {(["running", "stopped"] as const).map((status) => (
            <div key={status} className="dw-review-card dw-review-section">
              <Tag tone={status === "running" ? "success" : "neutral"}>
                {t(`systemPreview.${status}`)}
              </Tag>
              {status === "running" && (
                <p>
                  {t("installation.running")} <bdi>3</bdi>
                </p>
              )}
              <CapsuleButton
                variant="Plain"
                onClick={() => { navigate({ page: "design", screen: "home" }); }}
              >
                {t("systemPreview.openApp")}
              </CapsuleButton>
              <CapsuleButton
                variant="Plain"
                onClick={() => { navigate({ page: "design", screen: "assistant" }); }}
              >
                {t("assistant.ask")}
              </CapsuleButton>
              <CapsuleButton
                variant="Plain"
                onClick={() => { navigate({ page: "design", screen: "system-controls" }); }}
              >
                {t("installation.processes")}
              </CapsuleButton>
              <CapsuleButton variant="Plain" onClick={() => { setState("settings"); }}>
                {t("nav.settings")}
              </CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={status === "stopped" ? start : () => { setAction("stop"); }}
              >
                {t(status === "stopped" ? "systemPreview.start" : "systemPreview.stop")}
              </CapsuleButton>
            </div>
          ))}
        </div>
      )}
      {state === "settings" && (
        <SettingsGroup>
          <SettingsRow
            icon="Laptop"
            label={t("systemPreview.local")}
            description={t("systemPreview.host")}
          />
          <SettingsRow
            icon="Clock"
            label={t("systemPreview.startLogin")}
            control={
              <Toggle label={t("systemPreview.startLogin")} checked={login} onChange={setLogin} />
            }
          />
          <SettingsRow
            icon="Activity"
            label={t("systemPreview.notch")}
            control={
              <Toggle label={t("systemPreview.notch")} checked={notch} onChange={setNotch} />
            }
          />
        </SettingsGroup>
      )}
      {(["running", "settings", "tray"] as const).some((id) => id === state) && (
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setAction("stop");
            }}
          >
            {t("systemPreview.stop")}
          </CapsuleButton>
          {state === "settings" && (
            <>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setAction("update");
                }}
              >
                {t("systemPreview.update")}
              </CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setAction("remove");
                }}
              >
                {t("systemPreview.remove")}
              </CapsuleButton>
            </>
          )}
        </div>
      )}
      {action !== undefined && (
        <SideSheetShell
          open
          title={t(`systemPreview.${action}`)}
          closeLabel={t("common.close")}
          onClose={() => {
            setAction(undefined);
          }}
        >
          <div className="dw-review-section">
            {action === "remove" && (
              <label>
                <input
                  type="checkbox"
                  checked={keepData}
                  onChange={(event) => {
                    setKeepData(event.target.checked);
                  }}
                />{" "}
                {t("systemPreview.keepData")}
              </label>
            )}
            <ConfirmationCard
              title={t(`systemPreview.${action}`)}
              description={t(`systemPreview.${action}Body`)}
              risk={action === "update" ? "normal" : "high"}
              confirmLabel={t(`systemPreview.${action}`)}
              cancelLabel={t("common.cancel")}
              onCancel={() => {
                setAction(undefined);
              }}
              onConfirm={() => {
                if (action === "update") start();
                else setState("stopped");
                setAction(undefined);
              }}
            />
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}

type MemberState = "active" | "invited" | "expired" | "removed" | "noMethod";
type MemberRole = "owner" | "admin" | "member" | "viewer";
interface Member {
  readonly id: string;
  readonly name: string;
  readonly role: MemberRole;
  readonly state: MemberState;
  readonly device?: string;
}
const memberRoles = ["admin", "member", "viewer"] as const;
const initialMembers: readonly Member[] = [
  { id: "m1", name: "Maya", role: "owner", state: "active", device: "Studio Mac" },
  { id: "m2", name: "Samir", role: "member", state: "active", device: "MacBook Pro" },
  { id: "m3", name: "review@example.test", role: "viewer", state: "invited" },
  { id: "m4", name: "operations@example.test", role: "admin", state: "expired" },
  { id: "m5", name: "Noor", role: "member", state: "noMethod" },
];

export function MembersPreview(): React.JSX.Element {
  const { t } = useT();
  const [members, setMembers] = useState(initialMembers);
  const [nextId, setNextId] = useState(6);
  const [selected, setSelected] = useState<string>();
  const [invite, setInvite] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [inviteKind, setInviteKind] = useState<"address" | "link">("address");
  const [role, setRole] = useState<MemberRole>("member");
  const [confirm, setConfirm] = useState<"remove" | "signOut">();
  const [notice, setNotice] = useState(false);
  const person = members.find(({ id }) => id === selected);

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.members")}>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setSignIn(true);
          }}
        >
          {t("membersPreview.signInExample")}
        </CapsuleButton>
        <CapsuleButton
          icon="Plus"
          onClick={() => {
            setNotice(false);
            setInvite(true);
          }}
        >
          {t("membersPreview.invite")}
        </CapsuleButton>
      </PreviewHeading>
      {notice && <InlineAlert tone="Info" title={t("membersPreview.invitePreview")} />}
      {signIn && (
        <MemberSignInExample
          onClose={() => {
            setSignIn(false);
          }}
        />
      )}

      <PreviewRows
        title={t("nav.members")}
        rows={members.map((member) => ({
          id: member.id,
          title: <bdi>{member.name}</bdi>,
          description: t(`membersPreview.role.${member.role}`),
          end: (
            <div className="dw-review-actions">
              <Tag tone="neutral">{t(`membersPreview.state.${member.state}`)}</Tag>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setSelected(member.id);
                  setConfirm(undefined);
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            </div>
          ),
        }))}
      />
      {invite && (
        <SideSheetShell
          open
          title={t("membersPreview.invite")}
          onClose={() => {
            setInvite(false);
          }}
          closeLabel={t("common.close")}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("invite");
              const name =
                inviteKind === "link"
                  ? t("membersPreview.link")
                  : typeof value === "string"
                    ? value.trim()
                    : "";
              if (!name) return;
              setMembers([...members, { id: String(nextId), name, role, state: "invited" }]);
              setNextId(nextId + 1);
              setInvite(false);
              setNotice(true);
            }}
          >
            <div className="dw-review-actions">
              <CapsuleButton
                type="button"
                variant={inviteKind === "address" ? "Prominent" : "Glass"}
                onClick={() => {
                  setInviteKind("address");
                }}
              >
                {t("settingsPreview.channel.email")}
              </CapsuleButton>
              <CapsuleButton
                type="button"
                variant={inviteKind === "link" ? "Prominent" : "Glass"}
                onClick={() => {
                  setInviteKind("link");
                }}
              >
                {t("membersPreview.link")}
              </CapsuleButton>
            </div>
            {inviteKind === "address" && (
              <TextField
                name="invite"
                label={t("settingsPreview.channel.email")}
                type="email"
                required
              />
            )}
            <label>
              {t("membersPreview.roleLabel")}{" "}
              <select
                value={role}
                onChange={(event) => {
                  setRole(event.target.value as MemberRole);
                }}
              >
                {memberRoles.map((id) => (
                  <option key={id} value={id}>
                    {t(`membersPreview.role.${id}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" defaultChecked /> <bdi>Work</bdi>
            </label>
            <CapsuleButton type="submit">{t("membersPreview.addPreview")}</CapsuleButton>
          </form>
        </SideSheetShell>
      )}
      {person !== undefined && (
        <SideSheetShell
          open
          title={person.name}
          onClose={() => {
            setSelected(undefined);
          }}
          closeLabel={t("common.close")}
        >
          <div className="dw-review-section">
            <p>{t(`membersPreview.role.${person.role}`)}</p>
            <InlineAlert tone="Info" title={t(`membersPreview.state.${person.state}`)} />
            {person.device !== undefined && (
              <PreviewRows
                title={t("prefs.nav.devices")}
                rows={[
                  {
                    title: person.device,
                    end: (
                      <CapsuleButton
                        variant="Glass"
                        onClick={() => {
                          setConfirm("signOut");
                        }}
                      >
                        {t("membersPreview.signOut")}
                      </CapsuleButton>
                    ),
                  },
                ]}
              />
            )}
            {person.state !== "removed" &&
              (person.role === "owner" ? (
                <InlineAlert tone="Warning" title={t("membersPreview.lastOwner")} />
              ) : (
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setConfirm("remove");
                  }}
                >
                  {t("membersPreview.remove")}
                </CapsuleButton>
              ))}
            {confirm !== undefined && (
              <ConfirmationCard
                title={t(`membersPreview.${confirm}`)}
                description={t("membersPreview.actionPreview")}
                confirmLabel={t("common.continue")}
                cancelLabel={t("common.cancel")}
                onCancel={() => {
                  setConfirm(undefined);
                }}
                onConfirm={() => {
                  setMembers(
                    members.map((member) => {
                      if (member.id !== person.id) return member;
                      const { id, name, role, state } = member;
                      return confirm === "remove"
                        ? { ...member, state: "removed" }
                        : { id, name, role, state };
                    }),
                  );
                  setConfirm(undefined);
                }}
              />
            )}
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}

function MemberSignInExample({ onClose }: Readonly<{ onClose: () => void }>): React.JSX.Element {
  const { t } = useT();
  const [system, setSystem] = useState("https://studio.example.test");
  const [changingSystem, setChangingSystem] = useState(false);
  const [selected, setSelected] = useState(false);

  return (
    <ModalShell
      open
      onOpenChange={onClose}
      title={t("signIn.submit")}
      size="568"
      closeLabel={t("common.close")}
    >
      <div className="dw-review-fields">
        <LogoSymbol variant="Color" size={48} />
        <p>
          <bdi dir="ltr">{system}</bdi>
        </p>
        {selected ? (
          <>
            <h3>{t("installation.signInMethods")}</h3>
            <InlineAlert tone="Info" title={t("membersPreview.chooseMethod")} />
            <div className="dw-review-actions">
              <Tag tone="neutral">{t("signIn.password")}</Tag>
              <Tag tone="neutral">{t("signIn.touchId")}</Tag>
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setSelected(false);
                }}
              >
                {t("common.back")}
              </CapsuleButton>
            </div>
          </>
        ) : (
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const newSystem = new FormData(event.currentTarget).get("system");
              if (changingSystem && typeof newSystem === "string") {
                setSystem(newSystem);
                setChangingSystem(false);
              } else setSelected(true);
            }}
          >
            {changingSystem ? (
              <TextField
                label={t("membersPreview.systemAddress")}
                name="system"
                required
                type="url"
                defaultValue={system}
                dir="ltr"
              />
            ) : (
              <TextField
                type="email"
                label={t("settingsPreview.channel.email")}
                defaultValue="maya@example.test"
                required
                dir="ltr"
              />
            )}
            <div className="dw-review-actions">
              <CapsuleButton type="submit">{t("common.continue")}</CapsuleButton>
              <CapsuleButton
                variant="Plain"
                type="button"
                onClick={() => {
                  setChangingSystem(!changingSystem);
                }}
              >
                {t(changingSystem ? "common.back" : "membersPreview.otherSystem")}
              </CapsuleButton>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
