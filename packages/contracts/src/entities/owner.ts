import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { Base64Url, Id, Locale, Timestamp, TimeZone, WeeklyWindow } from "../primitives.js";
import { publish } from "../registry.js";

/** How much the owner wants to hear about at first; seeds notification routing. */
export const UpdatePreference = publish(
  z.enum(["needs_me_only", "balanced", "everything"]),
  "UpdatePreference",
);
export type UpdatePreference = z.infer<typeof UpdatePreference>;

/** Days and hours the owner works; outside them is quiet by default. */
export const WorkingHours = WeeklyWindow;
export type WorkingHours = WeeklyWindow;

/** A WebAuthn credential (passkey, Touch ID, Face ID). Holds only public material. */
export const Passkey = publish(
  z.object({
    id: Base64Url.describe("Credential id"),
    name: z.string().trim().min(1).max(64).describe("Name the owner gave it, e.g. “MacBook”"),
    publicKey: Base64Url,
    counter: z.int().nonnegative(),
    transports: z.array(z.enum(["ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"])),
    deviceId: Id.nullable().default(null),
    deviceType: z
      .enum(["singleDevice", "multiDevice"])
      .describe("multiDevice = a synced passkey (iCloud Keychain); singleDevice = bound to one"),
    backedUp: z.boolean().describe("The passkey is backed up (synced) right now"),
    createdAt: Timestamp,
    lastUsedAt: Timestamp.nullable().default(null),
  }),
  "Passkey",
);
export type Passkey = z.infer<typeof Passkey>;

const ownerFields = {
  id: Id,
  fullName: z.string().trim().min(1),
  preferredName: z.string().trim().min(1),
  email: z.email(),
  passkeys: z.array(Passkey),
  timezone: TimeZone,
  workingHours: WorkingHours,
  updatePreference: UpdatePreference,
  createdAt: Timestamp,
};

/**
 * The single owner of a Moca Studio server, as the server stores it. Holds secret material:
 * never send it to a client; use {@link Owner}.
 */
export const OwnerRecord = z.object({
  ...ownerFields,
  passwordHash: z.string().startsWith("$argon2id$", M.passwordHash),
  // The TOTP secret cannot be hashed (the server must read it to check each code), so it is
  // encrypted at rest like code host tokens (docs/14 §3) and the record holds only a
  // reference. `strict` refuses a raw `secret` field, so the plain value is never stored.
  totp: z
    .strictObject({
      secretRef: z.string().min(1).describe("Reference to the encrypted TOTP secret, server-side"),
      confirmedAt: Timestamp,
      lastUsedStep: z
        .int()
        .nonnegative()
        .nullable()
        .default(null)
        .describe("Last 30 s step a code was accepted for; that step and earlier are refused"),
    })
    .nullable()
    .default(null),
  recoveryCodes: z.array(
    z.object({ hash: z.string().min(1), usedAt: Timestamp.nullable().default(null) }),
  ),
  failedAttempts: z.int().nonnegative().describe("Failed password, TOTP or recovery attempts"),
  lockCount: z.int().nonnegative().describe("Consecutive sign-in locks since the last success"),
  lockedUntil: Timestamp.nullable().default(null).describe("Sign-in is locked until then"),
});
export type OwnerRecord = z.infer<typeof OwnerRecord>;

/**
 * The owner as clients see it: no password hash, TOTP secret, recovery codes or lock state.
 * `twoStepEnabled` is derived from `OwnerRecord.totp` (confirmed TOTP present).
 */
export const Owner = publish(
  z.object({
    ...ownerFields,
    twoStepEnabled: z.boolean().describe("Sign-in on a new device asks for a two-step code"),
  }),
  "Owner",
);
export type Owner = z.infer<typeof Owner>;

export const Platform = publish(z.enum(["macos", "ios", "web", "cli"]), "Platform");
export type Platform = z.infer<typeof Platform>;

/** Minutes without use before a session locks, per platform (docs/14 §3). */
export const idleLockMinutes: Readonly<Record<Platform, number>> = Object.freeze({
  macos: 30,
  web: 15,
  ios: 5,
  cli: 30,
});

/**
 * Minutes after a sign-in or passkey unlock (`Session.authenticatedAt`) during which the
 * session may change sign-in credentials (`STEP_UP_OPERATIONS`).
 */
export const REAUTH_WINDOW_MINUTES = 10;

const deviceFields = {
  id: Id,
  name: z.string().trim().min(1),
  platform: Platform,
  locale: Locale,
  lastSeenAt: Timestamp,
  revokedAt: Timestamp.nullable().default(null),
  createdAt: Timestamp,
  confirmedAt: Timestamp.nullable()
    .default(null)
    .describe("When the first sign-in on this device completed; null until then"),
};

/** A device the owner signs in on. The UI language is chosen per device. */
export const Device = publish(z.object(deviceFields), "Device");
export type Device = z.infer<typeof Device>;

/**
 * A device as the server stores it, with the hash of its device key. Never send it to a
 * client; use {@link Device}.
 */
export const DeviceRecord = z.object({
  ...deviceFields,
  keyHash: z.string().min(1).describe("SHA-256 hex of the device key"),
});
export type DeviceRecord = z.infer<typeof DeviceRecord>;

const sessionFields = {
  id: Id,
  deviceId: Id,
  createdAt: Timestamp,
  lastActiveAt: Timestamp.describe("Last request on this session; idle lock counts from here"),
  authenticatedAt: Timestamp.describe(
    "When the owner last proved who they are on this session: sign-in or passkey unlock",
  ),
  expiresAt: Timestamp,
  idleLockMinutes: z.int().positive(),
};

/** A signed-in session as the server stores it. Never send it to a client; use {@link Session}. */
export const SessionRecord = z.object({
  ...sessionFields,
  accessTokenHash: z.string().min(1).describe("SHA-256 hex of the current access token"),
  accessExpiresAt: Timestamp,
  refreshTokenHash: z.string().min(1).describe("SHA-256 hex of the current rotating refresh token"),
  previousRefreshTokenHash: z
    .string()
    .min(1)
    .nullable()
    .default(null)
    .describe("SHA-256 hex of the refresh token it replaced; accepted once within the grace"),
  refreshedAt: Timestamp.describe("When the current refresh token was issued"),
  revokedAt: Timestamp.nullable().default(null),
});
export type SessionRecord = z.infer<typeof SessionRecord>;

/** A signed-in session as clients see it. */
export const Session = publish(z.object(sessionFields), "Session");
export type Session = z.infer<typeof Session>;
