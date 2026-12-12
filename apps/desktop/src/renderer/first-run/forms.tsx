import {
  type ActionId,
  type AutonomyMode,
  type PresetId,
  type UpdatePreference,
  type WorkspaceIcon,
  defaultForAction,
  presetMode,
} from "@diwan/contracts";
import { type Locale, catalogs } from "@diwan/i18n";
import {
  type ActionMode,
  CapsuleButton,
  Checkbox,
  Chip,
  ColourSwatch,
  Icon,
  IconCell,
  type IconName,
  InlineAlert,
  ModeMenu,
  PasswordStrength,
  PresetTile,
  RadioGroup,
  RecoveryCodes,
  SectionHeader,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  type SwatchColour,
  TimeRange,
  type TileColor,
  isTimeValue,
} from "@diwan/ui";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { ControlPlaneStatus } from "../../main/api.js";
import { useT } from "../i18n.js";
import { EASE_SMOOTH, SPRING_SNAPPY } from "../motion.js";
import {
  type DaysPreset,
  type FlowState,
  type OwnerForm,
  looksLikeEmail,
  ownerFormProblem,
  passwordError,
  passwordStrength,
} from "./flow.js";
import { FirstRunTextField, useAdvanceInput } from "./first-run-text-field.js";
import type { FirstRunActions } from "./use-first-run.js";
import "./forms.css";

/**
 * The form bodies of S12 B1 → B3b, shared by both layouts: the Step-by-step page (`variant="page"`,
 * the 880-wide column) and the Conversation's rich panel (`variant="panel"`, the 510-wide
 * inspector). They render the flow state and dispatch; buttons and footers belong to the layout.
 */
export type FormVariant = "page" | "panel";

/** What every form body takes. */
export interface FormProps {
  state: FlowState;
  actions: FirstRunActions;
  /** `page`: Step by step (880 wide); `panel`: the Conversation's inspector (510 wide). */
  variant: FormVariant;
}

type OwnerField = keyof OwnerForm;

/** Whether B1 shows the setup code field: only a server that asks for one (A2 checked it). */
export function needsSetupCode(state: FlowState): boolean {
  return (
    state.where === "server" && state.server.state === "reachable" && state.server.setupCodeRequired
  );
}

/** Twelve letters or digits once spaces and hyphens are stripped (setup-code shape only). */
function looksLikeSetupCode(input: string): boolean {
  const chars = input.replace(/[\s-]/g, "");
  return chars.length === 12 && /^[0-9A-Za-z]{12}$/u.test(chars);
}

/**
 * The i18n key to show under each B1 field now: the server's or Continue's refusal first
 * (`state.ownerError`, the breached password), then what is wrong with a field the owner has
 * left (`touched`), so nothing turns red while it is first being typed.
 */
export function ownerFieldErrors(
  state: FlowState,
  touched: ReadonlySet<OwnerField>,
): Partial<Record<OwnerField, string>> {
  const { owner } = state;
  const errors: Partial<Record<OwnerField, string>> = {};
  const seen = (field: OwnerField) => touched.has(field);
  if (seen("fullName") && owner.fullName.trim() === "") errors.fullName = "firstRun.owner.required";
  if (seen("preferredName") && owner.preferredName.trim() === "") {
    errors.preferredName = "firstRun.owner.required";
  }
  if (seen("email") && !looksLikeEmail(owner.email.trim()))
    errors.email = "firstRun.owner.emailInvalid";
  if (
    seen("password") &&
    owner.password !== "" &&
    passwordStrength(owner.password, false) === "Weak"
  ) {
    errors.password = "firstRun.owner.passwordShort";
  }
  if (seen("confirm") && owner.confirm !== "" && owner.confirm !== owner.password) {
    errors.confirm = "firstRun.owner.passwordMismatch";
  }
  if (seen("setupCode") && needsSetupCode(state) && !looksLikeSetupCode(owner.setupCode)) {
    errors.setupCode = "firstRun.owner.setupCodeNeeded";
  }
  const password = passwordError(state);
  if (password !== null) errors.password = password;
  const refused = state.ownerError;
  if (refused !== null && refused.field !== "form") errors[refused.field] = refused.key;
  return errors;
}

/**
 * B1 on this Mac waits for the embedded control plane: `starting` until it can take requests
 * (Continue shows “Diwan is starting…”), `failed` when it stopped (its message and Try again).
 * Both false on a server.
 */
export function embeddedWait(
  state: FlowState,
  controlPlane: ControlPlaneStatus | null,
): { starting: boolean; failed: boolean } {
  if (state.where !== "this_mac") return { starting: false, failed: false };
  const failed = controlPlane?.phase === "failed";
  const ready = controlPlane?.phase === "ready" || controlPlane?.phase === "degraded";
  return { starting: !ready && !failed, failed };
}

/** B1's alert when the embedded control plane failed: what went wrong, and Try again. */
export function ControlPlaneFailed({
  controlPlane,
  onRetry,
}: Readonly<{
  controlPlane: ControlPlaneStatus | null;
  onRetry: () => void;
}>): React.JSX.Element | null {
  const { t } = useT();
  if (controlPlane?.phase !== "failed" || controlPlane.error === null) return null;
  return (
    <InlineAlert
      tone="Error"
      title={t(controlPlane.error.messageKey)}
      secondary={{ label: t("controlPlane.action.retry"), onClick: onRetry }}
    />
  );
}

/** Whether B1's Continue can be pressed (Figma: off until strong, not breached and confirmed). */
export function ownerReady(state: FlowState): boolean {
  return ownerFormProblem(state, needsSetupCode(state)) === null;
}

const STRENGTH_LABEL = {
  Weak: "firstRun.owner.strengthWeak",
  Fair: "firstRun.owner.strengthFair",
  Strong: "firstRun.owner.strengthStrong",
} as const;

/**
 * B1 · the owner account fields (Figma 49:7805 panel, 49:12271 page): full name, preferred name,
 * email, password with reveal and strength, confirmation, the setup code (only on a server that
 * asks for it), and the lock footnote. `page` sets them in two-column rows; `panel` stacks them.
 * Field errors sit under their field; a refusal of the whole form is an Inline Alert.
 */
export function OwnerFields({ state, actions, variant }: Readonly<FormProps>): React.JSX.Element {
  const { t } = useT();
  const [touched, setTouched] = useState<ReadonlySet<OwnerField>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const strengthId = useId();
  const errors = ownerFieldErrors(state, touched);
  const error = (field: OwnerField) => {
    const key = errors[field];
    return key === undefined ? undefined : t(key);
  };
  const field = (name: OwnerField) => ({
    value: state.owner[name],
    disabled: state.busy,
    error: error(name),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      actions.dispatch({ type: "owner_field", field: name, value: event.currentTarget.value });
    },
    onBlur: () => {
      setTouched((before) => (before.has(name) ? before : new Set(before).add(name)));
    },
  });
  const strength = passwordStrength(
    state.owner.password,
    state.breachedPassword === state.owner.password,
  );
  const formError = state.ownerError?.field === "form" ? state.ownerError.key : null;

  const fullName = (
    <FirstRunTextField
      label={t("firstRun.owner.fullName")}
      autoComplete="name"
      {...field("fullName")}
    />
  );
  const preferredName = (
    <FirstRunTextField
      label={t("firstRun.owner.preferredName")}
      autoComplete="nickname"
      {...field("preferredName")}
    />
  );
  const password = (
    <div className="dw-fr-form__password">
      <FirstRunTextField
        label={t("firstRun.owner.password")}
        type={revealed ? "text" : "password"}
        autoComplete="new-password"
        dir="ltr"
        spellCheck={false}
        aria-describedby={state.owner.password === "" ? undefined : strengthId}
        trailing={
          <button
            type="button"
            className="dw-fr-form__reveal"
            aria-label={t(revealed ? "firstRun.owner.hidePassword" : "firstRun.owner.showPassword")}
            aria-pressed={revealed}
            onClick={() => {
              setRevealed((value) => !value);
            }}
          >
            <Icon name="Eye" size={16} />
          </button>
        }
        {...field("password")}
      />
      {state.owner.password !== "" && (
        <PasswordStrength id={strengthId} strength={strength} label={t(STRENGTH_LABEL[strength])} />
      )}
    </div>
  );
  const confirm = (
    <FirstRunTextField
      label={t("firstRun.owner.confirm")}
      type="password"
      autoComplete="new-password"
      dir="ltr"
      {...field("confirm")}
    />
  );
  return (
    <div className="dw-fr-form" data-variant={variant}>
      {variant === "page" ? (
        <div className="dw-fr-form__row">
          {fullName}
          {preferredName}
        </div>
      ) : (
        <>
          {fullName}
          {preferredName}
        </>
      )}
      <FirstRunTextField
        label={t("firstRun.owner.email")}
        type="email"
        autoComplete="email"
        dir="ltr"
        spellCheck={false}
        helper={t("firstRun.owner.emailHelper")}
        {...field("email")}
      />
      {variant === "page" ? (
        <div className="dw-fr-form__row">
          {password}
          {confirm}
        </div>
      ) : (
        <>
          {password}
          {confirm}
        </>
      )}
      {needsSetupCode(state) && (
        <FirstRunTextField
          label={t("firstRun.owner.setupCode")}
          autoComplete="one-time-code"
          dir="ltr"
          spellCheck={false}
          className="dw-fr-form__code"
          helper={t("firstRun.owner.setupCodeHelper")}
          {...field("setupCode")}
        />
      )}
      {formError !== null && <InlineAlert tone="Error" title={t(formError)} />}
      <p className="dw-fr-form__footnote">
        <Icon name="Lock" size={14} />
        {t("firstRun.owner.footnote")}
      </p>
    </div>
  );
}

/**
 * A step-up action (adding a passkey, new recovery codes) found the sign-in too old: the
 * password again (docs/14 §3), then `reauthenticate` retries the action. No Figma frame.
 * Not a <form>: the Step-by-step page is one already; ↵ in the field confirms.
 */
export function ReauthPrompt({
  state,
  actions,
}: Readonly<Omit<FormProps, "variant">>): React.JSX.Element {
  const { t } = useT();
  const [password, setPassword] = useState("");
  const confirm = () => {
    if (password === "" || state.busy) return;
    void actions.reauthenticate(password);
  };
  const error = state.reauth?.error ?? null;
  return (
    <div className="dw-fr-reauth">
      <InlineAlert
        tone="Info"
        title={t("firstRun.reauth.title")}
        body={t("firstRun.reauth.body")}
      />
      <FirstRunTextField
        label={t("signIn.password")}
        type="password"
        autoComplete="current-password"
        dir="ltr"
        spellCheck={false}
        autoFocus
        value={password}
        disabled={state.busy}
        error={error === null ? undefined : t(error)}
        onChange={(event) => {
          setPassword(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.metaKey || event.ctrlKey) return;
          event.preventDefault();
          confirm();
        }}
      />
      <CapsuleButton
        className="dw-fr-reauth__confirm"
        variant="Glass"
        size="MD"
        disabled={password === ""}
        loading={state.busy}
        onClick={confirm}
      >
        {t("firstRun.reauth.confirm")}
      </CapsuleButton>
    </div>
  );
}

/**
 * B1b · Touch ID (Figma 50:10848 panel, 50:14410 page): the fingerprint tile, "Touch the
 * sensor…" while waiting, the two facts, and a Warning alert when the prompt was closed or Touch ID
 * is not available. `state.error` (a refused registration) shows as an Error alert; a sign-in
 * that is too old to add a passkey asks for the password (`ReauthPrompt`).
 */
export function TouchIdBody({ state, actions, variant }: Readonly<FormProps>): React.JSX.Element {
  const { t } = useT();
  const waiting = state.touchId === "waiting";
  let alert: React.JSX.Element | null = null;
  if (state.reauth?.for === "passkey") {
    alert = <ReauthPrompt state={state} actions={actions} />;
  } else if (state.error !== null) {
    alert = <InlineAlert tone="Error" title={t(state.error)} />;
  } else if (state.touchId === "cancelled") {
    alert = (
      <InlineAlert
        tone="Warning"
        title={t("firstRun.touchId.cancelledTitle")}
        body={t("firstRun.touchId.cancelledBody")}
      />
    );
  } else if (state.touchId === "unavailable") {
    alert = (
      <InlineAlert
        tone="Warning"
        title={t("firstRun.touchId.unavailableTitle")}
        body={t("firstRun.touchId.unavailableBody")}
      />
    );
  }
  return (
    <div className="dw-fr-touch" data-variant={variant}>
      <div className="dw-fr-touch__hero">
        <span className="dw-fr-touch__tile" data-waiting={waiting || undefined} aria-hidden="true">
          <Icon name="Fingerprint" size={44} />
        </span>
        <output className="dw-fr-touch__waiting">
          {waiting ? t("firstRun.touchId.touchSensor") : ""}
        </output>
      </div>
      <ul className="dw-fr-facts">
        <li>
          <Icon name="Key" size={18} />
          <span>{t("firstRun.touchId.factEnclave")}</span>
        </li>
        <li>
          <Icon name="Shield" size={18} />
          <span>{t("firstRun.touchId.factApprovals")}</span>
        </li>
      </ul>
      {alert}
    </div>
  );
}

/** The file name of B1c "Download .txt" (a file name, like code: not translated). */
export const RECOVERY_FILE_NAME = "diwan-recovery-codes.txt";

/** The downloaded .txt: a header line, a note, then the numbered codes, one per line. */
export function recoveryFileText(
  t: (key: string, values?: Record<string, unknown>) => string,
  email: string,
  codes: readonly string[],
): string {
  const lines = codes.map((code, index) => `${String(index + 1).padStart(2, "0")}  ${code}`);
  return [
    t("firstRun.recovery.fileTitle", { email }),
    t("firstRun.recovery.fileNote"),
    "",
    ...lines,
    "",
  ].join("\n");
}

/**
 * B1c · recovery codes (Figma 50:16645 panel, 50:19092 page): the codes with Download .txt and
 * Copy, then "I’ve saved my recovery codes somewhere safe" (dispatches `codes_saved`) and, until
 * it is ticked, its helper. The codes are the server's (`XXXXX-XXXXX`), not Figma's samples.
 * After a restart there are none until new ones arrive (`loadCodes`): a loading line, the
 * password when the sign-in is too old, or Try again after a failure (the layout shows it).
 */
export function RecoveryBody({ state, actions, variant }: Readonly<FormProps>): React.JSX.Element {
  const { t } = useT();
  const helperId = useId();
  const codes = state.recoveryCodes;
  if (codes.length === 0) {
    let empty: React.JSX.Element;
    if (state.reauth?.for === "codes") {
      empty = <ReauthPrompt state={state} actions={actions} />;
    } else if (state.error !== null && !state.busy) {
      empty = (
        <CapsuleButton
          className="dw-fr-recovery__retry"
          variant="Glass"
          size="MD"
          onClick={() => {
            void actions.loadCodes();
          }}
        >
          {t("firstRun.recovery.retry")}
        </CapsuleButton>
      );
    } else {
      empty = <output className="dw-fr-caption">{t("firstRun.recovery.loading")}</output>;
    }
    return (
      <div className="dw-fr-recovery" data-variant={variant}>
        {empty}
      </div>
    );
  }
  return (
    <div className="dw-fr-recovery" data-variant={variant}>
      <RecoveryCodes
        codes={codes}
        label={t("firstRun.recovery.listLabel")}
        downloadLabel={t("firstRun.recovery.download")}
        copyLabel={t("firstRun.recovery.copy")}
        onDownload={() => {
          void actions.downloadCodes(
            RECOVERY_FILE_NAME,
            recoveryFileText(t, state.owner.email, codes),
          );
        }}
        onCopy={() => {
          void actions.copyCodes(codes.join("\n"));
        }}
      />
      <Checkbox
        className="dw-fr-recovery__confirm"
        checked={state.codesSaved}
        onChange={(saved) => {
          actions.dispatch({ type: "codes_saved", saved });
        }}
        label={t("firstRun.recovery.saved")}
        aria-describedby={state.codesSaved ? undefined : helperId}
      />
      {!state.codesSaved && (
        <p id={helperId} className="dw-fr-caption">
          {t("firstRun.recovery.savedHelper")}
        </p>
      )}
    </div>
  );
}

/** ISO weekdays in the order the week reads in S12 (Sunday first, docs/17 B2). */
export const WEEK: readonly number[] = [7, 1, 2, 3, 4, 5, 6];

/** The locale's short name of an ISO weekday (7 = Sunday). 2024-01-01 was a Monday. */
export function weekdayName(
  intl: string,
  isoDay: number,
  width: "short" | "long" = "short",
): string {
  return new Intl.DateTimeFormat(intl, { weekday: width, timeZone: "UTC" }).format(
    new Date(Date.UTC(2024, 0, isoDay)),
  );
}

/** Why B2's Continue is off (an i18n key), or null: unreadable times, or custom with no day. */
export function aboutProblem(about: FlowState["about"]): string | null {
  if (!isTimeValue(about.start) || !isTimeValue(about.end)) return "firstRun.about.timeInvalid";
  if (about.days === "custom" && about.customDays.length === 0) return "firstRun.about.noDays";
  return null;
}

const DAYS_LABEL: Record<DaysPreset, string> = {
  sun_thu: "firstRun.about.sunThu",
  mon_fri: "firstRun.about.monFri",
  custom: "firstRun.about.custom",
};

const HEAR: readonly {
  value: UpdatePreference;
  icon: IconName;
  tone: "amber" | "iris" | "teal";
}[] = [
  { value: "needs_me_only", icon: "Bell", tone: "amber" },
  { value: "balanced", icon: "Sparkle", tone: "iris" },
  { value: "everything", icon: "Zap", tone: "teal" },
];

/** The IANA zone this Mac reports (B2 "Detected automatically"). */
const detectedZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

interface TimezoneEntry {
  id: string;
  label: string;
  offset: string;
  search: string;
}

let cachedZones: readonly TimezoneEntry[] | null = null;

function formatUtcOffset(timeZone: string, now: Date): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(now);
    const raw = parts.find((part) => part.type === "timeZoneName")?.value ?? "";
    if (raw === "GMT" || raw === "UTC") return "UTC+00:00";
    const match = /^(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?$/u.exec(raw);
    if (match === null) return raw;
    const [, sign = "+", hours = "0", minutes = "00"] = match;
    return `UTC${sign}${hours.padStart(2, "0")}:${minutes}`;
  } catch {
    return "";
  }
}

function worldTimezones(): readonly TimezoneEntry[] {
  if (cachedZones !== null) return cachedZones;
  let ids: string[];
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
      .supportedValuesOf;
    ids = typeof supported === "function" ? supported("timeZone") : [];
  } catch {
    ids = [];
  }
  if (ids.length === 0) {
    ids = [
      "UTC",
      "America/New_York",
      "America/Chicago",
      "America/Denver",
      "America/Los_Angeles",
      "Europe/London",
      "Europe/Berlin",
      "Europe/Paris",
      "Africa/Cairo",
      "Asia/Riyadh",
      "Asia/Dubai",
      "Asia/Kolkata",
      "Asia/Singapore",
      "Asia/Tokyo",
      "Australia/Sydney",
    ];
  }
  const now = new Date();
  // Intl accepts UTC as a time zone but supportedValuesOf can leave it out.
  const entries = [...new Set(["UTC", ...ids])].map((id) => {
    const label = id.replaceAll("_", " ");
    const offset = formatUtcOffset(id, now);
    return {
      id,
      label,
      offset,
      search: `${id} ${label} ${offset}`.toLowerCase(),
    };
  });
  cachedZones = entries;
  return entries;
}

/** Searchable world IANA timezone combobox with live UTC offsets and keyboard navigation. */
function TimezoneSelect({
  value,
  disabled,
  onChange,
}: Readonly<{
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);
  const zones = useMemo(() => worldTimezones(), []);

  const inputValue = query ?? value;
  const filtered = useMemo(() => {
    const needle = (query ?? "").trim().toLowerCase();
    if (needle === "") {
      // Pin the current/detected timezone first so it is easy to spot when opening the list.
      const current = zones.find((zone) => zone.id === value);
      if (current === undefined) return zones.slice(0, 80);
      return [current, ...zones.filter((zone) => zone.id !== value).slice(0, 79)];
    }
    return zones.filter((zone) => zone.search.includes(needle)).slice(0, 80);
  }, [zones, query, value]);
  const activeZone = filtered[highlight];
  const activeOptionId =
    open && activeZone !== undefined ? `${listId}-${activeZone.id}` : undefined;

  useEffect(() => {
    if (activeOptionId === undefined) return;
    containerRef.current?.ownerDocument
      .getElementById(activeOptionId)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeOptionId]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current !== null &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
        setQuery(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const pick = (zoneId: string) => {
    onChange(zoneId);
    setQuery(null);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="dw-fr-tz" data-open={open || undefined}>
      <FirstRunTextField
        label={t("firstRun.about.timezone")}
        value={inputValue}
        placeholder={t("firstRun.about.timezonePlaceholder")}
        dir="ltr"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={activeOptionId}
        aria-autocomplete="list"
        spellCheck={false}
        autoComplete="off"
        disabled={disabled}
        helper={value === detectedZone() ? t("firstRun.about.timezoneHelper") : undefined}
        trailing={
          <button
            type="button"
            className="dw-fr-tz__toggle"
            aria-label={t("firstRun.about.timezoneList")}
            aria-expanded={open}
            disabled={disabled}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              setOpen((was) => !was);
              setQuery(null);
              setHighlight(0);
            }}
          >
            <Icon name="Chevron Down" size={16} />
          </button>
        }
        onFocus={() => {
          setHighlight(0);
          setOpen(true);
        }}
        onChange={(event) => {
          const typed = event.currentTarget.value;
          setQuery(typed);
          setHighlight(0);
          setOpen(true);
          onChange(typed);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) {
              setHighlight(0);
              setOpen(true);
            } else if (filtered.length > 0) {
              setHighlight((i) => Math.min(filtered.length - 1, i + 1));
            }
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlight((i) => Math.max(0, i - 1));
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            setOpen(false);
            setQuery(null);
          } else if (event.key === "Enter" && open && filtered.length > 0) {
            const chosen = filtered[highlight];
            if (chosen !== undefined && chosen.id !== value) {
              event.preventDefault();
              pick(chosen.id);
            } else {
              setOpen(false);
              setQuery(null);
            }
          }
        }}
      />
      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            className="dw-fr-tz__menu"
            role="listbox"
            aria-label={t("firstRun.about.timezoneList")}
            initial={{ opacity: 0, y: -4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          >
            {filtered.length === 0 ? (
              <li className="dw-fr-tz__empty">{t("firstRun.about.timezoneEmpty")}</li>
            ) : (
              filtered.map((zone, index) => {
                const selected = zone.id === value;
                const active = index === highlight;
                return (
                  <li
                    key={zone.id}
                    id={`${listId}-${zone.id}`}
                    role="option"
                    aria-selected={active}
                    className="dw-fr-tz__option"
                    data-active={active || undefined}
                    data-selected={selected || undefined}
                    onMouseMove={() => {
                      setHighlight(index);
                    }}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pick(zone.id);
                    }}
                  >
                    <span className="dw-fr-tz__name" dir="ltr">
                      {zone.label}
                    </span>
                    <span className="dw-fr-tz__meta" dir="ltr">
                      {zone.offset}
                      {selected && <Icon name="Check" size={14} />}
                    </span>
                  </li>
                );
              })
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * B2 · about you (Figma 51:15276): searchable world timezone, working days (Sun–Thu, Mon–Fri,
 * Custom) and hours, quiet-hours caption, and standardized uniquely colored assistant cadence
 * cards across both Conversation and Step-by-step modes.
 */
export function AboutFields({
  state,
  actions,
  variant,
}: FormProps & { hear?: "segmented" | "cards" }): React.JSX.Element {
  const { t, intl } = useT();
  const advance = useAdvanceInput();
  const daysId = useId();
  const hearId = useId();
  const { about } = state;
  const change = (change: Partial<FlowState["about"]>) => {
    actions.dispatch({ type: "about", change });
  };
  const problem = aboutProblem(about);
  const timesWrong = problem === "firstRun.about.timeInvalid";
  return (
    <div className="dw-fr-form" data-variant={variant} data-section="about">
      <TimezoneSelect
        value={about.timezone}
        disabled={state.busy}
        onChange={(timezone) => {
          change({ timezone });
        }}
      />
      <p id={daysId} className="dw-fr-overline">
        {t("firstRun.about.daysHours")}
      </p>
      <div className="dw-fr-about__hours">
        <SegmentedControl<DaysPreset>
          name={`${daysId}-days`}
          label={t("firstRun.about.days")}
          options={(["sun_thu", "mon_fri", "custom"] as const).map((value) => ({
            value,
            label: t(DAYS_LABEL[value]),
          }))}
          value={about.days}
          disabled={state.busy}
          onChange={(days) => {
            change({ days });
          }}
        />
        <TimeRange
          onInputKeyDown={advance}
          label={t("firstRun.about.hours")}
          startLabel={t("firstRun.about.start")}
          endLabel={t("firstRun.about.end")}
          start={about.start}
          end={about.end}
          disabled={state.busy}
          onStartChange={(start) => {
            change({ start });
          }}
          onEndChange={(end) => {
            change({ end });
          }}
        />
      </div>
      {about.days === "custom" && (
        <fieldset className="dw-fr-chips" aria-label={t("firstRun.about.customDays")}>
          {WEEK.map((day) => {
            const name = weekdayName(intl, day);
            const chosen = about.customDays.includes(day);
            return (
              <Chip
                key={day}
                type={chosen ? "Added" : "Suggested"}
                label={name}
                disabled={state.busy}
                onAdd={() => {
                  change({ customDays: [...about.customDays, day] });
                }}
                onRemove={() => {
                  change({ customDays: about.customDays.filter((other) => other !== day) });
                }}
                removeLabel={t("firstRun.about.dayRemove", { day: weekdayName(intl, day, "long") })}
              />
            );
          })}
        </fieldset>
      )}
      {problem !== null && (
        <p className="dw-fr-caption" data-tone="danger" role="alert">
          {t(problem)}
        </p>
      )}
      {!timesWrong && (
        <p className="dw-fr-caption dw-fr-caption--icon">
          <Icon name="Moon" size={14} />
          {t("firstRun.about.quietCaption")}
        </p>
      )}
      <p id={hearId} className="dw-fr-overline dw-fr-about__hear">
        {t("firstRun.about.hear")}
      </p>
      <RadioGroup
        labelledBy={hearId}
        className={
          variant === "page" ? "dw-fr-hear dw-fr-hear--page" : "dw-fr-hear dw-fr-hear--panel"
        }
      >
        {HEAR.map(({ value, icon, tone }, index) => {
          const checked = about.hear === value;
          return (
            <motion.label
              key={value}
              className="dw-fr-hear__card"
              data-tone={tone}
              data-checked={checked || undefined}
              data-disabled={state.busy || undefined}
              {...(state.busy ? {} : { whileHover: { y: -1 }, whileTap: { scale: 0.99 } })}
              transition={SPRING_SNAPPY}
            >
              <input
                type="radio"
                className="dw-visually-hidden"
                name={`${hearId}-hear`}
                value={value}
                checked={checked}
                disabled={state.busy}
                onChange={() => {
                  change({ hear: value });
                }}
              />
              <span className="dw-fr-hear__icon" aria-hidden="true">
                <Icon name={icon} size={18} />
              </span>
              <span className="dw-fr-hear__copy">
                <span className="dw-fr-hear__head">
                  <span className="dw-fr-hear__title">{t(`firstRun.about.hear.${value}`)}</span>
                  {value === "balanced" && (
                    <span className="dw-fr-hear__tag">{t("firstRun.where.recommended")}</span>
                  )}
                  {variant === "page" && (
                    <span className="dw-fr-hear__shortcut" aria-hidden="true">
                      {String(index + 1)}
                    </span>
                  )}
                </span>
                <span className="dw-fr-hear__desc">
                  {t(`firstRun.about.hear.${value}.description`)}
                </span>
              </span>
              <span className="dw-fr-hear__check" aria-hidden="true">
                {checked && <Icon name="Check" size={14} />}
              </span>
            </motion.label>
          );
        })}
      </RadioGroup>
    </div>
  );
}

/** The B3 name suggestions, in Figma's order. */
const SUGGESTIONS = [
  "firstRun.workspace.suggestWork",
  "firstRun.workspace.suggestHome",
  "firstRun.workspace.suggestPersonal",
] as const;

/** The seven workspace colours (`tile/*`), in Figma's order. */
export const COLOURS: readonly SwatchColour[] = [
  "indigo",
  "green",
  "orange",
  "red",
  "teal",
  "blue",
  "gray",
];

/** The six workspace icons, in Figma's order. */
export const ICONS: readonly WorkspaceIcon[] = [
  "Home",
  "Board",
  "Folder",
  "Rocket",
  "Sparkle",
  "Terminal",
];

/**
 * A suggestion's text in `locale` when `name` is that suggestion in another language: an untouched
 * or suggested name follows a language switch (“Home” → «المنزل»), at B3 and B3b alike (`FirstRun`
 * applies it). Null when it is the owner's own.
 */
export function localisedSuggestion(name: string, locale: Locale): string | null {
  for (const key of SUGGESTIONS) {
    const here = catalogs[locale][key];
    if (name === here) return null;
    const other = (Object.keys(catalogs) as Locale[]).some((each) => catalogs[each][key] === name);
    if (other) return here;
  }
  return null;
}

/**
 * B3 · the workspace fields (Figma 52:17024): name with the Work · Home · Personal suggestions
 * (the chosen one shows as Added), the seven Colour Swatches and the six Icon Cells. `page`
 * puts colour and icon side by side; `panel` stacks them. A suggestion is stored as the text the
 * owner sees («المنزل» in Arabic).
 */
export function WorkspaceFields({
  state,
  actions,
  variant,
}: Readonly<FormProps>): React.JSX.Element {
  const { t } = useT();
  const id = useId();
  const [touched, setTouched] = useState(false);
  const { workspace } = state;
  const set = (change: Partial<FlowState["workspace"]>) => {
    actions.dispatch({ type: "workspace", change });
  };
  const empty = workspace.name.trim() === "";
  const colour = workspace.color.replace("tile/", "") as SwatchColour;
  return (
    <div className="dw-fr-form" data-variant={variant} data-section="workspace">
      <FirstRunTextField
        label={t("firstRun.workspace.name")}
        value={workspace.name}
        maxLength={40}
        disabled={state.busy}
        error={touched && empty ? t("firstRun.workspace.nameNeeded") : undefined}
        onChange={(event) => {
          set({ name: event.currentTarget.value });
        }}
        onBlur={() => {
          setTouched(true);
        }}
      />
      <div className="dw-fr-chips">
        <span className="dw-fr-chips__label">{t("firstRun.workspace.suggestions")}</span>
        {SUGGESTIONS.map((key) => {
          const label = t(key);
          return label === workspace.name.trim() ? (
            <Chip
              key={key}
              type="Added"
              label={label}
              disabled={state.busy}
              removeLabel={t("firstRun.workspace.remove", { name: label })}
              onRemove={() => {
                set({ name: "" });
              }}
            />
          ) : (
            <Chip
              key={key}
              type="Suggested"
              label={label}
              disabled={state.busy}
              onAdd={() => {
                set({ name: label });
              }}
            />
          );
        })}
      </div>
      <div className="dw-fr-workspace__looks">
        <div className="dw-fr-workspace__look">
          <p id={`${id}-colour`} className="dw-fr-overline">
            {t("firstRun.workspace.colour")}
          </p>
          <RadioGroup labelledBy={`${id}-colour`} className="dw-fr-workspace__swatches">
            {COLOURS.map((each) => (
              <ColourSwatch<SwatchColour>
                key={each}
                name={`${id}-colour`}
                value={each}
                colour={each}
                checked={colour === each}
                disabled={state.busy}
                label={t(`firstRun.workspace.colour.${each}`)}
                onChange={(next) => {
                  set({ color: `tile/${next}` });
                }}
              />
            ))}
          </RadioGroup>
        </div>
        <div className="dw-fr-workspace__look">
          <p id={`${id}-icon`} className="dw-fr-overline">
            {t("firstRun.workspace.icon")}
          </p>
          <RadioGroup labelledBy={`${id}-icon`} className="dw-fr-workspace__icons">
            {ICONS.map((each) => (
              <IconCell<WorkspaceIcon>
                key={each}
                name={`${id}-icon`}
                value={each}
                icon={each}
                checked={workspace.icon === each}
                disabled={state.busy}
                label={t(`firstRun.workspace.icon.${each.toLowerCase()}`)}
                onChange={(next) => {
                  set({ icon: next });
                }}
              />
            ))}
          </RadioGroup>
        </div>
      </div>
    </div>
  );
}

/** The presets, their Preset Tile level and lead icon. */
export const PRESETS: readonly { id: PresetId; level: 1 | 2 | 3; icon: IconName }[] = [
  { id: "supervised", level: 1, icon: "Eye" },
  { id: "balanced", level: 2, icon: "Sliders" },
  { id: "autopilot", level: 3, icon: "Rocket" },
];

interface FreedomAction {
  id: ActionId;
  icon: IconName;
  tile: TileColor;
  /** The default-branch row of the action (`git.merge`: Merge to main). */
  onDefaultBranch?: boolean;
}

/**
 * Figma "What agents do alone": the actions that change with the preset, as Building and
 * Shipping on the Step by step page. Their modes come from `presetMode` (`@diwan/contracts`,
 * docs/07 §8), never from here.
 */
const BUILDING_ACTIONS: readonly FreedomAction[] = [
  { id: "agent.run.start", icon: "Play", tile: "green" },
  { id: "git.push", icon: "Commit", tile: "teal" },
  { id: "ci.run", icon: "Flask", tile: "indigo" },
];
const SHIPPING_ACTIONS: readonly FreedomAction[] = [
  { id: "git.pr.open", icon: "Pull Request", tile: "blue" },
  { id: "deps.add", icon: "Package", tile: "orange" },
  { id: "git.merge", icon: "Merge", tile: "indigo", onDefaultBranch: true },
];

/** The actions locked in every preset (docs/07 §8, Figma "Protected"). */
export const PROTECTED_ACTIONS: readonly FreedomAction[] = [
  { id: "secrets.read", icon: "Key", tile: "gray" },
  { id: "deploy.production", icon: "Rocket", tile: "red" },
];

const MODE: Record<AutonomyMode, ActionMode> = {
  auto: "Auto",
  notify: "Notify",
  ask: "Ask",
  off: "Off",
};

/**
 * B3b · agent freedom (Figma 53:18271): the three Preset Tiles (dispatch the workspace preset),
 * "What agents do alone" with each action's mode under the chosen preset and Reset to Balanced,
 * then Protected and the caption; the Step by step page (53:23484) splits the actions into
 * Building and Shipping columns and names the lock in Protected's header instead. The modes are
 * read-only here; a row locked at Global (Merge to main, the protected actions) shows the lock.
 */
export function FreedomBody({ state, actions, variant }: Readonly<FormProps>): React.JSX.Element {
  const { t } = useT();
  const id = useId();
  const { preset } = state.workspace;
  const modeLabels: Record<ActionMode, string> = {
    Auto: t("mode.auto"),
    Notify: t("mode.notify"),
    Ask: t("mode.ask"),
    Off: t("mode.off"),
  };
  const choose = (next: PresetId) => {
    actions.dispatch({ type: "workspace", change: { preset: next } });
  };
  const rows = (list: readonly FreedomAction[]) =>
    list.map((action, index) => {
      const label = t(`firstRun.freedom.action.${action.id}`);
      const options = { onDefaultBranch: action.onDefaultBranch === true };
      const mode = presetMode(action.id, preset, options);
      const locked = defaultForAction(action.id, options).lockedAtGlobal;
      return (
        <SettingsRow
          key={action.id}
          icon={action.icon}
          tile={action.tile}
          label={label}
          locked={locked}
          lockedLabel={t("glossary.locked")}
          separator={index < list.length - 1}
          control={
            <ModeMenu
              mode={MODE[mode]}
              modeLabels={modeLabels}
              label={label}
              disabled
              onChange={() => undefined}
            />
          }
        />
      );
    });
  const reset = {
    label: t("firstRun.freedom.reset", { preset: t("preset.balanced") }),
    onClick: () => {
      if (!state.busy) choose("balanced");
    },
  };
  const section = (
    key: string,
    label: string,
    list: readonly FreedomAction[],
    action?: typeof reset,
  ) => (
    <section className="dw-fr-freedom__section" aria-labelledby={`${id}-${key}`}>
      <SectionHeader
        id={`${id}-${key}`}
        label={label}
        {...(action === undefined ? {} : { action })}
      />
      <SettingsGroup labelledBy={`${id}-${key}`}>{rows(list)}</SettingsGroup>
    </section>
  );
  const page = variant === "page";
  return (
    <div className="dw-fr-freedom" data-variant={variant}>
      <RadioGroup label={t("glossary.preset")} className="dw-fr-freedom__presets">
        {PRESETS.map(({ id: each, level, icon }, index) => (
          <PresetTile<PresetId>
            key={each}
            name={`${id}-preset`}
            value={each}
            level={level}
            icon={icon}
            checked={preset === each}
            disabled={state.busy}
            title={t(`preset.${each}`)}
            description={t(`firstRun.freedom.preset.${each}`)}
            shortcut={String(index + 1)}
            onChange={choose}
          />
        ))}
      </RadioGroup>
      {page ? (
        <div className="dw-fr-freedom__columns">
          {section("building", t("firstRun.freedom.building"), BUILDING_ACTIONS, reset)}
          {section("shipping", t("firstRun.freedom.shipping"), SHIPPING_ACTIONS)}
        </div>
      ) : (
        section(
          "alone",
          t("firstRun.freedom.alone"),
          [...BUILDING_ACTIONS, ...SHIPPING_ACTIONS],
          reset,
        )
      )}
      {section(
        "protected",
        t(page ? "firstRun.freedom.protectedLocked" : "firstRun.freedom.protected"),
        PROTECTED_ACTIONS,
      )}
      {!page && <p className="dw-fr-caption">{t("firstRun.freedom.lockedCaption")}</p>}
    </div>
  );
}
