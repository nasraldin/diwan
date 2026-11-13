import { z } from "zod";

import { Device, Owner, Passkey, Platform, Session } from "../entities/owner.js";
import { ValidationMessage as M } from "../messages.js";
import { Id, Locale, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { revokeDevice } from "./devices.js";
import { createRunnerEnrollment, revokeRunner } from "./runners.js";
import {
  commonErrors,
  retryAfterHeader,
  sessionUnauthorized,
  STEP_UP_RULE,
  stepUpUnauthorized,
} from "./responses.js";
import { defineRoute } from "./route.js";
import {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "./webauthn.js";

// Tokens and device keys are 32 random bytes in base64url (43 characters) behind a prefix.
const secret = (prefix: string): RegExp => new RegExp(`^${prefix}_[A-Za-z0-9_-]{43}$`);

// Counting code points, not UTF-16 units, is the point here: an emoji is one character.
const codePoints = (value: string): number => Array.from(value.normalize("NFC")).length;

const PASSWORD_TRANSPORT_MAX = 4096;

/**
 * A new password: 12 to 1,024 Unicode code points after NFC. The `maxLength` in the published
 * schema is only a transport limit; the server also refuses breached passwords. Each bound
 * reports one issue: past the transport limit the code-point check does not run.
 */
export const NewPassword = z
  .string()
  .max(PASSWORD_TRANSPORT_MAX, M.passwordTooLong)
  .superRefine((value, context) => {
    if (value.length > PASSWORD_TRANSPORT_MAX) return;
    const length = codePoints(value);
    if (length < 12) context.addIssue({ code: "custom", message: M.passwordTooShort });
    else if (length > 1024) context.addIssue({ code: "custom", message: M.passwordTooLong });
  });

/** The password typed at sign-in. Never checked for length here, so no rule leaks. */
const SignInPassword = z.string().min(1).max(4096);

/** A 6-digit TOTP code from an authenticator app. */
export const TwoStepCode = z.string().regex(/^\d{6}$/, M.twoStepCode);

/** A recovery code as typed: 10 letters or digits, in any case, with spaces or hyphens. */
export const RecoveryCodeInput = z
  .string()
  .regex(/^[\s-]*([0-9A-Za-z][\s-]*){10}$/, M.recoveryCode);

/** A setup code as typed: 12 letters or digits, in any case, with spaces or hyphens. */
export const SetupCodeInput = z.string().regex(/^[\s-]*([0-9A-Za-z][\s-]*){12}$/, M.setupCode);

/** What a client says about the device it signs in on. */
export const DeviceInfo = publish(
  z.object({
    name: z.string().trim().min(1).max(80).describe("e.g. “Layla’s MacBook”"),
    platform: Platform,
    locale: Locale,
  }),
  "DeviceInfo",
);
export type DeviceInfo = z.infer<typeof DeviceInfo>;

/** Proof that a request comes from a device that signed in before. */
export const DeviceCredential = publish(
  z.object({
    deviceId: Id,
    deviceKey: z.string().regex(secret("dwd"), M.deviceKey),
  }),
  "DeviceCredential",
  { description: "The device id and the device key the server gave it at its first sign-in" },
);
export type DeviceCredential = z.infer<typeof DeviceCredential>;

const signInDeviceFields = {
  device: DeviceInfo,
  credential: DeviceCredential.nullable()
    .default(null)
    .describe("Set on a device that signed in before; null on a new device"),
};

/** The device part of every sign-in body; its fields are spread into each one. */
export const SignInDevice = publish(z.object(signInDeviceFields), "SignInDevice");
export type SignInDevice = z.infer<typeof SignInDevice>;

/** A session's bearer tokens. */
export const TokenPair = publish(
  z.object({
    accessToken: z
      .string()
      .regex(secret("dwa"), M.accessToken)
      .describe("Send as `Authorization: Bearer`; lasts 15 minutes"),
    accessExpiresAt: Timestamp,
    refreshToken: z
      .string()
      .regex(secret("dwr"), M.refreshToken)
      .describe("Single use: each refresh returns a new pair"),
    refreshExpiresAt: Timestamp,
  }),
  "TokenPair",
);
export type TokenPair = z.infer<typeof TokenPair>;

/** Crockford base32, `XXXXX-XXXXX`. */
const RecoveryCode = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);

/** A fresh set of recovery codes. Shown once; the server keeps only their hashes. */
export const RecoveryCodeSet = publish(
  z.object({ codes: z.array(RecoveryCode).length(10) }),
  "RecoveryCodeSet",
);
export type RecoveryCodeSet = z.infer<typeof RecoveryCodeSet>;

const signInResultFields = {
  owner: Owner,
  device: Device,
  session: Session,
  tokens: TokenPair,
  deviceKey: z
    .string()
    .regex(secret("dwd"), M.deviceKey)
    .nullable()
    .default(null)
    .describe("Set only when this sign-in created the device: store it, it is not sent again"),
  recoveryCodesLeft: z.int().min(0).max(10),
};

/** What every successful sign-in returns. */
export const SignInResult = publish(z.object(signInResultFields), "SignInResult");
export type SignInResult = z.infer<typeof SignInResult>;

/** Creating the owner signs in, and hands out the first recovery codes. */
export const CreateOwnerResult = publish(
  z.object({ ...signInResultFields, recoveryCodes: RecoveryCodeSet }),
  "CreateOwnerResult",
);
export type CreateOwnerResult = z.infer<typeof CreateOwnerResult>;

/** What a client needs before anyone signs in: create the owner, or sign in. */
export const AuthStatus = publish(
  z.object({
    ownerExists: z.boolean(),
    setupCodeRequired: z
      .boolean()
      .describe("Creating the owner from this client needs the setup code the server printed"),
  }),
  "AuthStatus",
);
export type AuthStatus = z.infer<typeof AuthStatus>;

/** A TOTP secret to add to an authenticator app; it is not active until confirmed. */
export const TotpEnrolment = publish(
  z.object({
    otpauthUri: z.string().startsWith("otpauth://totp/").describe("For a QR code"),
    secret: z
      .string()
      .regex(/^[A-Z2-7]+$/)
      .describe("Base32, for typing in by hand"),
  }),
  "TotpEnrolment",
);
export type TotpEnrolment = z.infer<typeof TotpEnrolment>;

export const TotpCodeRequest = publish(z.strictObject({ code: TwoStepCode }), "TotpCodeRequest");
export type TotpCodeRequest = z.infer<typeof TotpCodeRequest>;

export const PasskeySignInOptions = publish(
  z.object({
    challengeId: Id.describe("Send back with the response; the challenge lasts 5 minutes"),
    options: PublicKeyCredentialRequestOptionsJSON,
  }),
  "PasskeySignInOptions",
);
export type PasskeySignInOptions = z.infer<typeof PasskeySignInOptions>;

export const PasskeyRegistrationOptions = publish(
  z.object({
    challengeId: Id.describe("Send back with the response; the challenge lasts 5 minutes"),
    options: PublicKeyCredentialCreationOptionsJSON,
  }),
  "PasskeyRegistrationOptions",
);
export type PasskeyRegistrationOptions = z.infer<typeof PasskeyRegistrationOptions>;

export const PasswordSignInRequest = publish(
  z.strictObject({
    password: SignInPassword,
    twoStepCode: TwoStepCode.nullable()
      .default(null)
      .describe("Needed when the owner has two-step sign-in and the device is new"),
    ...signInDeviceFields,
  }),
  "PasswordSignInRequest",
);
export type PasswordSignInRequest = z.infer<typeof PasswordSignInRequest>;

export const RecoveryCodeSignInRequest = publish(
  z.strictObject({ recoveryCode: RecoveryCodeInput, ...signInDeviceFields }),
  "RecoveryCodeSignInRequest",
);
export type RecoveryCodeSignInRequest = z.infer<typeof RecoveryCodeSignInRequest>;

export const PasskeySignInRequest = publish(
  z.strictObject({ challengeId: Id, response: AuthenticationResponseJSON, ...signInDeviceFields }),
  "PasskeySignInRequest",
);
export type PasskeySignInRequest = z.infer<typeof PasskeySignInRequest>;

export const RefreshSessionRequest = publish(
  z.strictObject({
    refreshToken: z.string().regex(secret("dwr"), M.refreshToken),
    credential: DeviceCredential.describe("The device the session belongs to"),
  }),
  "RefreshSessionRequest",
);
export type RefreshSessionRequest = z.infer<typeof RefreshSessionRequest>;

export const UnlockSessionRequest = publish(
  z.strictObject({ challengeId: Id, response: AuthenticationResponseJSON }),
  "UnlockSessionRequest",
);
export type UnlockSessionRequest = z.infer<typeof UnlockSessionRequest>;

export const AddPasskeyRequest = publish(
  z.strictObject({ challengeId: Id, name: Passkey.shape.name, response: RegistrationResponseJSON }),
  "AddPasskeyRequest",
);
export type AddPasskeyRequest = z.infer<typeof AddPasskeyRequest>;

const tags = ["auth"] as const;
const STEP_UP = `Changes sign-in credentials, so it ${STEP_UP_RULE}`;
const signedIn = { description: "Signed in", schema: SignInResult } as const;
const locked = {
  description:
    "Sign-in is locked after repeated failures (too_many_attempts); retry after retryAfterSeconds",
  schema: ApiError,
  headers: retryAfterHeader,
} as const;

export const getAuthStatus = defineRoute({
  operationId: "getAuthStatus",
  method: "GET",
  path: "/v1/auth/status",
  summary: "Whether to create the owner or sign in",
  tags,
  auth: "public",
  responses: { 200: { description: "Status", schema: AuthStatus }, ...commonErrors },
});

export const signInWithPassword = defineRoute({
  operationId: "signInWithPassword",
  method: "POST",
  path: "/v1/auth/sign-in/password",
  summary: "Sign in with the password",
  tags,
  auth: "public",
  body: PasswordSignInRequest,
  responses: {
    200: signedIn,
    ...commonErrors,
    401: {
      description:
        "Wrong password or code (unauthorized), or a two-step code is needed (totp_required)",
      schema: ApiError,
    },
    429: locked,
  },
});

export const signInWithRecoveryCode = defineRoute({
  operationId: "signInWithRecoveryCode",
  method: "POST",
  path: "/v1/auth/sign-in/recovery-code",
  summary: "Sign in with a recovery code",
  description: "Uses up the code. recoveryCodesLeft in the result says how many remain.",
  tags,
  auth: "public",
  body: RecoveryCodeSignInRequest,
  responses: {
    200: signedIn,
    ...commonErrors,
    401: { description: "Wrong or used code (unauthorized)", schema: ApiError },
    429: locked,
  },
});

export const getPasskeySignInOptions = defineRoute({
  operationId: "getPasskeySignInOptions",
  method: "POST",
  path: "/v1/auth/sign-in/passkey/options",
  summary: "Start a passkey sign-in",
  description:
    "At most 60 anonymous challenges per rolling 60 seconds across this server's database. Exhaustion does not affect authenticated unlock or verification of an already issued challenge. Retry after retryAfterSeconds (also in Retry-After).",
  tags,
  auth: "public",
  responses: {
    200: { description: "A new challenge", schema: PasskeySignInOptions },
    ...commonErrors,
    429: {
      description:
        "Anonymous challenge budget exhausted (challenge_rate_limited); retry after retryAfterSeconds",
      schema: ApiError,
      headers: retryAfterHeader,
    },
  },
});

export const signInWithPasskey = defineRoute({
  operationId: "signInWithPasskey",
  method: "POST",
  path: "/v1/auth/sign-in/passkey",
  summary: "Sign in with a passkey",
  description: "Works while password sign-in is locked.",
  tags,
  auth: "public",
  body: PasskeySignInRequest,
  responses: {
    200: signedIn,
    ...commonErrors,
    401: {
      description: "Unknown passkey, failed check, or an expired or used challenge (unauthorized)",
      schema: ApiError,
    },
  },
});

export const refreshSession = defineRoute({
  operationId: "refreshSession",
  method: "POST",
  path: "/v1/auth/refresh",
  summary: "Get new tokens for a session",
  description:
    "The refresh token is single use. The token it replaced is accepted once more within a short grace, from the same device only.",
  tags,
  auth: "public",
  body: RefreshSessionRequest,
  responses: {
    200: { description: "New tokens", schema: TokenPair },
    ...commonErrors,
    401: {
      description: "Expired, revoked or reused refresh token, or another device (unauthorized)",
      schema: ApiError,
    },
  },
});

export const signOut = defineRoute({
  operationId: "signOut",
  method: "POST",
  path: "/v1/auth/sign-out",
  summary: "End this session",
  tags,
  auth: "session",
  responses: {
    200: { description: "The ended session", schema: Session },
    ...commonErrors,
    ...sessionUnauthorized,
  },
});

export const getUnlockOptions = defineRoute({
  operationId: "getUnlockOptions",
  method: "POST",
  path: "/v1/auth/unlock/options",
  summary: "Start unlocking an idle-locked session",
  tags,
  auth: "session",
  responses: {
    200: { description: "A new challenge", schema: PasskeySignInOptions },
    ...commonErrors,
    ...sessionUnauthorized,
    409: { description: "The owner has no passkey (no_passkey)", schema: ApiError },
  },
});

export const unlockSession = defineRoute({
  operationId: "unlockSession",
  method: "POST",
  path: "/v1/auth/unlock",
  summary: "Unlock an idle-locked session with a passkey",
  tags,
  auth: "session",
  body: UnlockSessionRequest,
  responses: {
    200: { description: "The unlocked session", schema: Session },
    ...commonErrors,
    401: {
      description:
        "No valid session, or the passkey check failed or the challenge expired (unauthorized)",
      schema: ApiError,
    },
  },
});

export const getPasskeyRegistrationOptions = defineRoute({
  operationId: "getPasskeyRegistrationOptions",
  method: "POST",
  path: "/v1/auth/passkeys/options",
  summary: "Start adding a passkey",
  description: STEP_UP,
  tags,
  auth: "owner",
  responses: {
    200: { description: "A new challenge", schema: PasskeyRegistrationOptions },
    ...commonErrors,
    ...stepUpUnauthorized,
  },
});

export const addPasskey = defineRoute({
  operationId: "addPasskey",
  method: "POST",
  path: "/v1/auth/passkeys",
  summary: "Add a passkey",
  description: STEP_UP,
  tags,
  auth: "owner",
  body: AddPasskeyRequest,
  responses: {
    201: { description: "The new passkey", schema: Passkey },
    ...commonErrors,
    400: {
      description:
        "The request failed validation, the passkey check failed, the challenge is expired, used or another session's, or the passkey is added already (bad_request)",
      schema: ApiError,
    },
    ...stepUpUnauthorized,
  },
});

export const startTotpEnrolment = defineRoute({
  operationId: "startTotpEnrolment",
  method: "POST",
  path: "/v1/auth/totp",
  summary: "Start setting up two-step sign-in",
  description: `Returns a new secret, once; it replaces any setup not yet confirmed. Two-step sign-in stays off until confirmTotp. To replace the secret of two-step sign-in that is on, turn it off first with disableTotp. ${STEP_UP}`,
  tags,
  auth: "owner",
  responses: {
    200: { description: "The secret to add to an authenticator app", schema: TotpEnrolment },
    ...commonErrors,
    ...stepUpUnauthorized,
    409: {
      description: "Two-step sign-in is already on; turn it off first (two_step_enabled)",
      schema: ApiError,
    },
  },
});

export const confirmTotp = defineRoute({
  operationId: "confirmTotp",
  method: "POST",
  path: "/v1/auth/totp/confirm",
  summary: "Turn on two-step sign-in with a code from the new secret",
  description: STEP_UP,
  tags,
  auth: "owner",
  body: TotpCodeRequest,
  responses: {
    200: { description: "The owner, with twoStepEnabled", schema: Owner },
    ...commonErrors,
    400: {
      description:
        "The request failed validation, or the code does not match the secret startTotpEnrolment returned: wrong, already used, or no setup started (bad_request, with an issue at body.code: validation.twoStepCodeWrong)",
      schema: ApiError,
    },
    ...stepUpUnauthorized,
  },
});

export const disableTotp = defineRoute({
  operationId: "disableTotp",
  method: "POST",
  path: "/v1/auth/totp/disable",
  summary: "Turn off two-step sign-in with a current code",
  description: STEP_UP,
  tags,
  auth: "owner",
  body: TotpCodeRequest,
  responses: {
    200: { description: "The owner, without twoStepEnabled", schema: Owner },
    ...commonErrors,
    400: {
      description:
        "The request failed validation, or the code is not a current code: wrong, already used, or two-step sign-in is off (bad_request, with an issue at body.code: validation.twoStepCodeWrong)",
      schema: ApiError,
    },
    ...stepUpUnauthorized,
  },
});

export const regenerateRecoveryCodes = defineRoute({
  operationId: "regenerateRecoveryCodes",
  method: "POST",
  path: "/v1/auth/recovery-codes",
  summary: "Replace every recovery code",
  description: `The old codes stop working. ${STEP_UP}`,
  tags,
  auth: "owner",
  responses: {
    200: { description: "Ten new codes, shown once", schema: RecoveryCodeSet },
    ...commonErrors,
    ...stepUpUnauthorized,
  },
});

/**
 * Operations that change sign-in credentials, and revoking a device. A stolen session that is
 * still unlocked must not mint lasting credentials or lock the owner's other devices out, so the
 * server refuses these with 401 `reauth_required` unless the session's `authenticatedAt` is
 * within `REAUTH_WINDOW_MINUTES`.
 */
export const STEP_UP_OPERATIONS = [
  getPasskeyRegistrationOptions.operationId,
  addPasskey.operationId,
  startTotpEnrolment.operationId,
  confirmTotp.operationId,
  disableTotp.operationId,
  regenerateRecoveryCodes.operationId,
  revokeDevice.operationId,
  createRunnerEnrollment.operationId,
  revokeRunner.operationId,
] as const;
