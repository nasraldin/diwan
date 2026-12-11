import {
  CapsuleButton,
  Checkbox,
  Dialog,
  GlassIconButton,
  Icon,
  InlineAlert,
  ModalShell,
  Tag,
  TextField,
} from "@diwan/ui";
import { useEffect, useRef, useState } from "react";

import { desktop } from "../../bridge.js";
import { BrandLogo, BrandWindow, FlowToolbar } from "../../first-run/chrome.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { useShellChromeContext } from "../../shell/shell-chrome.js";
import { InstallationTable } from "../system.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

type MemberState = "active" | "invited" | "expired" | "removed" | "noMethod" | "accepted";
const roles = ["owner", "admin", "member", "viewer"] as const;
type MemberRole = (typeof roles)[number];
type DeviceName = "MacBook Air" | "Mac mini" | "iPhone";
interface Member {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: MemberRole;
  readonly state: MemberState;
  readonly devices: readonly DeviceName[];
  readonly password?: boolean;
  readonly allProjects?: boolean;
}
const initialMembers: readonly Member[] = [
  {
    id: "owner",
    name: "Maya",
    email: "maya@example.test",
    role: "owner",
    state: "active",
    devices: ["MacBook Air", "Mac mini", "iPhone"],
    password: true,
  },
  {
    id: "admin",
    name: "Layla",
    email: "layla@example.test",
    role: "admin",
    state: "active",
    devices: ["MacBook Air", "iPhone"],
    password: true,
  },
  {
    id: "member",
    name: "Omar",
    email: "omar@example.test",
    role: "member",
    state: "active",
    devices: ["MacBook Air"],
  },
  {
    id: "viewer",
    name: "Sara",
    email: "sara@example.test",
    role: "viewer",
    state: "active",
    devices: ["Mac mini"],
  },
  {
    id: "invited",
    name: "Yusuf",
    email: "yusuf@example.test",
    role: "member",
    state: "invited",
    devices: [],
  },
  {
    id: "expired",
    name: "Huda",
    email: "huda@example.test",
    role: "viewer",
    state: "expired",
    devices: [],
  },
];
const outcomes: Readonly<Partial<Record<string, MemberState>>> = {
  member: "noMethod",
  invited: "accepted",
  expired: "removed",
};
const memberTones = {
  active: "neutral",
  invited: "running",
  expired: "warning",
  removed: "danger",
  noMethod: "warning",
  accepted: "success",
} as const;

function MemberInvite({
  close,
  submit,
}: Readonly<{
  close: () => void;
  submit: (email: string, role: MemberRole, allProjects: boolean) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("member");
  const [allProjects, setAllProjects] = useState(true);
  const [copied, setCopied] = useState(false);
  return (
    <ModalShell
      open
      size="568"
      title={t("membersFrames.inviteTitle")}
      subtitle={t("membersFrames.inviteLead")}
      closeLabel={t("common.close")}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      secondaryAction={{ label: t("common.cancel"), onClick: close }}
      primaryAction={{
        label: t("membersFrames.sendInvite"),
        disabled: !email.trim(),
        onClick: () => {
          form.current?.requestSubmit();
        },
      }}
    >
      <form
        ref={form}
        className="dw-review-fields"
        onSubmit={(event) => {
          event.preventDefault();
          if (email.trim()) submit(email.trim(), role, allProjects);
        }}
      >
        <TextField
          label={t("membersFrames.email")}
          type="email"
          autoFocus
          required
          value={email}
          dir="ltr"
          onChange={(event) => {
            setEmail(event.currentTarget.value);
          }}
        />
        <label className="dw-select-field">
          {t("membersPreview.roleLabel")}
          <select
            value={role}
            onChange={(event) => {
              setRole(event.currentTarget.value as MemberRole);
            }}
          >
            {roles
              .filter((id) => id !== "owner")
              .map((id) => (
                <option key={id} value={id}>
                  {t(`membersPreview.role.${id}`)}
                </option>
              ))}
          </select>
        </label>
        <fieldset className="dw-member-access">
          <legend>{t("membersFrames.access")}</legend>
          <Checkbox
            label={t("membersFrames.allProjects")}
            checked={allProjects}
            onChange={setAllProjects}
          />
          <Checkbox
            label={t("membersFrames.chooseProjects")}
            checked={!allProjects}
            onChange={(checked) => {
              setAllProjects(!checked);
            }}
          />
        </fieldset>
        <CapsuleButton
          variant="Plain"
          type="button"
          icon="Copy"
          onClick={() => {
            void desktop.dialog
              .copyText("https://studio.example.test/invitations/sample")
              .then(setCopied);
          }}
        >
          {t(copied ? "firstRun.codes.copied" : "membersFrames.copyInvite")}
        </CapsuleButton>
      </form>
    </ModalShell>
  );
}

function displayedMemberStatus(member: Member, showOutcomes: boolean): MemberState {
  if (showOutcomes && member.state !== "removed") return outcomes[member.id] ?? member.state;
  return member.state;
}

function memberSignInMethods(
  member: Member,
  state: MemberState,
  t: ReturnType<typeof useT>["t"],
): string {
  if (state !== "active" && state !== "accepted") return t("membersFrames.noMethods");
  return t(member.password ? "membersFrames.bothMethods" : "membersFrames.passkey");
}

function MemberDirectory({
  members,
  notice,
  showOutcomes,
  onInvite,
  onSelect,
  onToggleOutcomes,
}: Readonly<{
  members: readonly Member[];
  notice: boolean;
  showOutcomes: boolean;
  onInvite: () => void;
  onSelect: (id: string) => void;
  onToggleOutcomes: () => void;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const relative = new Intl.RelativeTimeFormat(intl, { numeric: "auto" });
  const roleLabel = (role: MemberRole) => t(`membersPreview.role.${role}`);
  const stateLabel = (state: MemberState) => {
    if (state === "accepted") return t("membersFrames.accepted");
    if (state === "noMethod") return t("membersFrames.cannotSignIn");
    return t(`membersPreview.state.${state}`);
  };
  const lastSeen = (member: Member, state: MemberState) => {
    switch (state) {
      case "invited":
        return t("membersFrames.invitedToday");
      case "expired":
        return t("membersFrames.invitedEarlier");
      case "removed":
        return t("membersFrames.removedToday");
      case "accepted":
      case "active":
      case "noMethod":
        if (member.id === "admin") return relative.format(-2, "hour");
        if (member.id === "member") return relative.format(-1, "day");
        if (member.id === "viewer") return relative.format(-3, "day");
        return t("membersFrames.now");
    }
  };
  return (
    <>
      <PreviewHeading title={t("nav.members")} body={t("membersFrames.lead")}>
        <CapsuleButton variant="Prominent" icon="Plus" onClick={onInvite}>
          {t("membersPreview.invite")}
        </CapsuleButton>
      </PreviewHeading>
      {notice && <InlineAlert tone="Info" title={t("membersPreview.invitePreview")} />}
      <InstallationTable
        label={t("nav.members")}
        columns={[
          t("membersFrames.person"),
          t("membersPreview.roleLabel"),
          t("installation.signInMethods"),
          t("prefs.nav.devices"),
          t("membersFrames.lastSeen"),
          t("membersFrames.actions"),
        ]}
        rows={members.map((member) => {
          const state = displayedMemberStatus(member, showOutcomes);
          return {
            id: member.id,
            cells: [
              <button
                key="member"
                type="button"
                className="dw-member-name"
                onClick={() => {
                  onSelect(member.id);
                }}
              >
                <bdi>{member.name}</bdi>
                <small>
                  <bdi dir="ltr">{member.email}</bdi>
                </small>
              </button>,
              <Tag
                key="role"
                tone={
                  state === "active" && member.role === "owner" ? "running" : memberTones[state]
                }
              >
                {state === "active" ? roleLabel(member.role) : stateLabel(state)}
              </Tag>,
              memberSignInMethods(member, state, t),
              <bdi key="joined" dir="ltr">
                {member.devices.length}
              </bdi>,
              lastSeen(member, state),
              <GlassIconButton
                key="actions"
                icon="More"
                size="SM"
                label={t("membersFrames.memberActions", { name: member.name })}
                onClick={() => {
                  onSelect(member.id);
                }}
              />,
            ],
          };
        })}
      />
      <p className="dw-type-caption dw-text-secondary">{t("membersFrames.ownerLead")}</p>
      <div className="dw-review-actions">
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            onToggleOutcomes();
          }}
        >
          {t("membersFrames.states")}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            navigateWithinWorkflow("member-sign-in");
          }}
        >
          {t("membersPreview.signInExample")}
        </CapsuleButton>
      </div>
    </>
  );
}

function MemberAccess({
  person,
  showOutcomes,
  onBack,
  onChangeRole,
  onSignOut,
  onRemove,
}: Readonly<{
  person: Member;
  showOutcomes: boolean;
  onBack: () => void;
  onChangeRole: (role: MemberRole) => void;
  onSignOut: (device?: DeviceName) => void;
  onRemove: () => void;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const roleLabel = (role: MemberRole) => t(`membersPreview.role.${role}`);
  const relative = new Intl.RelativeTimeFormat(intl, { numeric: "auto" });
  return (
    <>
      <PreviewHeading title={person.name} body={person.email}>
        <Tag tone="neutral">{roleLabel(person.role)}</Tag>
        <CapsuleButton icon="Agent" onClick={onBack}>
          {t("membersFrames.allMembers")}
        </CapsuleButton>
      </PreviewHeading>
      <PreviewRows
        title={t("membersFrames.roleAccess")}
        rows={[
          {
            title: t("membersPreview.roleLabel"),
            description: t("membersFrames.roleLead"),
            end: (
              <select
                aria-label={t("membersPreview.roleLabel")}
                value={person.role}
                onChange={(event) => {
                  const role = event.currentTarget.value as MemberRole;
                  if (role !== person.role) onChangeRole(role);
                }}
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
            ),
          },
          {
            title: t("membersFrames.projects"),
            end: t(
              person.allProjects === false
                ? "membersFrames.chooseProjects"
                : "membersFrames.allProjects",
            ),
          },
        ]}
      />
      <PreviewRows
        title={t("installation.signInMethods")}
        rows={
          person.state !== "active" && person.state !== "accepted"
            ? [
                {
                  title: memberSignInMethods(
                    person,
                    displayedMemberStatus(person, showOutcomes),
                    t,
                  ),
                },
              ]
            : [
                { title: t("membersFrames.passkey"), end: t("membersFrames.methodSet") },
                {
                  title: t("signIn.password"),
                  end: person.password
                    ? t("membersFrames.methodSet")
                    : t("membersFrames.noMethods"),
                },
              ]
        }
      />
      <PreviewRows
        title={t("prefs.nav.devices")}
        rows={
          person.devices.length === 0
            ? [{ title: t("membersFrames.noDevices") }]
            : person.devices.map((device, index) => ({
                id: device,
                title: (
                  <>
                    <Icon name="Laptop" size={14} /> {device}
                  </>
                ),
                description: t("membersFrames.lastSeenAt", {
                  time: index === 0 ? relative.format(-2, "hour") : relative.format(-1, "day"),
                }),
                end: (
                  <CapsuleButton
                    onClick={() => {
                      onSignOut(device);
                    }}
                  >
                    {t("membersPreview.signOut")}
                  </CapsuleButton>
                ),
              }))
        }
      />
      {person.state !== "removed" && (
        <PreviewRows
          title={t("systemControls.remove")}
          rows={[
            {
              title: t("membersFrames.signOutAll"),
              description: t("membersFrames.signOutLead"),
              end: (
                <CapsuleButton
                  disabled={person.devices.length === 0}
                  onClick={() => {
                    onSignOut();
                  }}
                >
                  {t("membersFrames.signOut")}
                </CapsuleButton>
              ),
            },
            {
              title: t("membersPreview.remove"),
              description: t("membersFrames.removeLead"),
              end: <CapsuleButton onClick={onRemove}>{t("systemControls.remove")}</CapsuleButton>,
            },
          ]}
        />
      )}
    </>
  );
}

export function MembersPreview(): React.JSX.Element {
  const { t } = useT();
  const { setChrome } = useShellChromeContext() ?? {};
  const [members, setMembers] = useState(initialMembers);
  const [selected, setSelected] = useState<string>();
  const [invite, setInvite] = useState(false);
  const [notice, setNotice] = useState(false);
  const [showOutcomes, setShowOutcomes] = useState(false);
  const [guard, setGuard] = useState<"last" | "choose">();
  const [replacement, setReplacement] = useState("admin");
  const [confirmation, setConfirmation] = useState<{
    id: string;
    task: "remove" | "signOut";
    device?: DeviceName;
  }>();
  const person = members.find(({ id }) => id === selected);
  const personName = person?.name;
  useEffect(() => {
    const trail = [{ id: "members", content: t("nav.members") }];
    if (personName !== undefined) trail.push({ id: "member", content: personName });
    setChrome?.({ trail });
  }, [personName, setChrome, t]);

  function recordChange(id: string, change: Partial<Member>): void {
    setMembers((current) =>
      current.map((member) => (member.id === id ? { ...member, ...change } : member)),
    );
  }

  function protectLastOwner(member: Member): boolean {
    if (member.role !== "owner" || member.state !== "active") return false;
    const hasOtherOwner = members.some(
      (candidate) =>
        candidate.id !== member.id && candidate.role === "owner" && candidate.state === "active",
    );
    if (hasOtherOwner) return false;
    setSelected(undefined);
    setGuard("last");
    return true;
  }

  function remove(member: Member): void {
    if (protectLastOwner(member)) return;
    setConfirmation({ id: member.id, task: "remove" });
  }

  function applyConfirmation(): void {
    if (confirmation === undefined) return;
    const member = members.find(({ id }) => id === confirmation.id);
    if (member !== undefined) {
      if (confirmation.task === "remove") {
        recordChange(member.id, { state: "removed", devices: [] });
        setSelected(undefined);
      } else {
        const signOut = confirmation.device;
        recordChange(member.id, {
          devices:
            signOut === undefined ? [] : member.devices.filter((device) => device !== signOut),
        });
      }
    }
    setConfirmation(undefined);
  }

  const eligible = members.filter((member) => member.role !== "owner" && member.state === "active");
  const candidate = eligible.find(({ id }) => id === replacement) ?? eligible[0];

  return (
    <div className="dw-review-section dw-members-preview">
      {person === undefined ? (
        <MemberDirectory
          members={members}
          notice={notice}
          showOutcomes={showOutcomes}
          onInvite={() => {
            setNotice(false);
            setInvite(true);
          }}
          onSelect={setSelected}
          onToggleOutcomes={() => {
            setShowOutcomes((current) => !current);
          }}
        />
      ) : (
        <MemberAccess
          person={person}
          showOutcomes={showOutcomes}
          onBack={() => {
            setSelected(undefined);
          }}
          onChangeRole={(role) => {
            if (!protectLastOwner(person)) recordChange(person.id, { role });
          }}
          onSignOut={(device) => {
            setConfirmation({
              id: person.id,
              task: "signOut",
              ...(device === undefined ? {} : { device }),
            });
          }}
          onRemove={() => {
            remove(person);
          }}
        />
      )}
      {invite && (
        <MemberInvite
          close={() => {
            setInvite(false);
          }}
          submit={(email, role, allProjects) => {
            setMembers((current) => [
              ...current,
              {
                id: String(current.length + 1),
                email,
                name: email.split("@")[0] ?? email,
                role,
                state: "invited",
                devices: [],
                allProjects,
              },
            ]);
            setInvite(false);
            setNotice(true);
          }}
        />
      )}
      {guard === "last" && (
        <Dialog
          open
          icon="Lock"
          title={t("membersFrames.lastOwner")}
          body={t("membersFrames.lastOwnerLead")}
          onOpenChange={(open) => {
            if (!open) setGuard(undefined);
          }}
          actions={
            <>
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setGuard(undefined);
                }}
              >
                {t("common.cancel")}
              </CapsuleButton>
              <CapsuleButton
                variant="Prominent"
                onClick={() => {
                  setGuard("choose");
                }}
              >
                {t("membersFrames.newOwner")}
              </CapsuleButton>
            </>
          }
        />
      )}
      {guard === "choose" && (
        <ModalShell
          open
          size="568"
          title={t("membersFrames.newOwner")}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setGuard(undefined);
          }}
          primaryAction={{
            label: t("common.save"),
            disabled: candidate === undefined,
            onClick: () => {
              if (candidate) recordChange(candidate.id, { role: "owner" });
              setGuard(undefined);
            },
          }}
          secondaryAction={{
            label: t("common.cancel"),
            onClick: () => {
              setGuard(undefined);
            },
          }}
        >
          {candidate ? (
            <select
              aria-label={t("membersFrames.newOwner")}
              value={candidate.id}
              onChange={(event) => {
                setReplacement(event.currentTarget.value);
              }}
            >
              {eligible.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          ) : (
            <p>{t("membersFrames.noCandidate")}</p>
          )}
        </ModalShell>
      )}
      {confirmation && (
        <Dialog
          open
          icon={confirmation.task === "remove" ? "Trash" : "Lock"}
          title={t(
            confirmation.task === "remove" ? "membersPreview.remove" : "membersFrames.signOut",
          )}
          body={t(
            confirmation.task === "remove"
              ? "membersFrames.removeLead"
              : "membersFrames.signOutLead",
          )}
          onOpenChange={(open) => {
            if (!open) setConfirmation(undefined);
          }}
          actions={
            <>
              <CapsuleButton
                variant="Plain"
                onClick={() => {
                  setConfirmation(undefined);
                }}
              >
                {t("common.cancel")}
              </CapsuleButton>
              <CapsuleButton variant="Prominent" onClick={applyConfirmation}>
                {t(
                  confirmation.task === "remove"
                    ? "systemControls.remove"
                    : "membersFrames.signOut",
                )}
              </CapsuleButton>
            </>
          }
        />
      )}
    </div>
  );
}

export function MemberSignInExample({
  inWorkflow = false,
}: Readonly<{ inWorkflow?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [system, setSystem] = useState("https://studio.example.test");
  const [step, setStep] = useState<"email" | "system" | "method">("email");
  return (
    <BrandWindow
      toolbar={<FlowToolbar layout="step-by-step" onLayout={() => undefined} showLayout={false} />}
      footer={t("membersFrames.signInFooter")}
    >
      <section className="dw-sign-in dw-member-sign-in">
        <BrandLogo className="dw-sign-in__logo" />
        <h1 className="dw-title-xl">{t("signIn.submit")}</h1>
        {inWorkflow && <InlineAlert tone="Info" title={t("desktopWorkflow.sample")} />}
        <p className="dw-type-caption dw-text-secondary">
          <Icon name="Server" size={14} /> {t("membersFrames.system")} ·{" "}
          <bdi dir="ltr">{system}</bdi>
        </p>
        {step === "method" ? (
          <div className="dw-review-fields">
            <InlineAlert tone="Info" title={t("membersPreview.chooseMethod")} />
            <CapsuleButton
              onClick={() => {
                setStep("email");
              }}
            >
              {t("common.back")}
            </CapsuleButton>
          </div>
        ) : (
          <form
            key={step}
            onSubmit={(event) => {
              event.preventDefault();
              const address = new FormData(event.currentTarget).get("address");
              if (step === "system" && typeof address === "string") {
                setSystem(address);
                setStep("email");
              } else setStep("method");
            }}
          >
            {step === "system" ? (
              <TextField
                name="address"
                label={t("membersPreview.systemAddress")}
                type="url"
                defaultValue={system}
                required
                autoFocus
                dir="ltr"
              />
            ) : (
              <TextField
                label={t("membersFrames.yourEmail")}
                type="email"
                defaultValue="maya@example.test"
                helper={t("membersFrames.signInLead")}
                required
                autoFocus
                dir="ltr"
              />
            )}
            <CapsuleButton variant="Prominent" type="submit">
              {t("common.continue")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              type="button"
              onClick={() => {
                setStep(step === "system" ? "email" : "system");
              }}
            >
              {t(step === "system" ? "common.back" : "membersPreview.otherSystem")}
            </CapsuleButton>
          </form>
        )}
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            navigateWithinWorkflow("members");
          }}
        >
          {t("membersFrames.allMembers")}
        </CapsuleButton>
      </section>
    </BrandWindow>
  );
}
