import { z } from "zod";

import { ClockTime, Id, Locale, Timestamp, TimeZone } from "../primitives.js";
import { publish } from "../registry.js";

/** How much the owner wants to hear about at first; seeds notification routing. */
export const UpdatePreference = publish(
  z.enum(["needs_me_only", "balanced", "everything"]),
  "UpdatePreference",
);
export type UpdatePreference = z.infer<typeof UpdatePreference>;

/** Days (ISO weekday, 1 = Monday) and hours the owner works; outside them is quiet by default. */
export const WorkingHours = publish(
  z.object({
    days: z.array(z.int().min(1).max(7)).min(1).max(7),
    start: ClockTime,
    end: ClockTime,
  }),
  "WorkingHours",
);
export type WorkingHours = z.infer<typeof WorkingHours>;

// A plain pattern rather than z.base64url(): its `contentEncoding: base64url` breaks the Swift generator.
const Base64Url = z.string().regex(/^[A-Za-z0-9_-]+$/, "Expected base64url text");

/** A WebAuthn credential (passkey, Touch ID, Face ID). Holds only public material. */
export const Passkey = publish(
  z.object({
    id: Base64Url.describe("Credential id"),
    publicKey: Base64Url,
    counter: z.int().nonnegative(),
    transports: z.array(z.enum(["ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"])),
    deviceId: Id.nullable(),
    createdAt: Timestamp,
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
};

/**
 * The single owner of a Diwan server, as the server stores it. Holds secret material:
 * never send it to a client; use {@link Owner}.
 */
export const OwnerRecord = z.object({
  ...ownerFields,
  passwordHash: z.string().startsWith("$argon2id$"),
  totp: z.object({ secret: z.string().min(1), confirmedAt: Timestamp }).nullable(),
  recoveryCodes: z.array(z.object({ hash: z.string().min(1), usedAt: Timestamp.nullable() })),
});
export type OwnerRecord = z.infer<typeof OwnerRecord>;

/** The owner as clients see it: no password hash, TOTP secret or recovery codes. */
export const Owner = publish(z.object(ownerFields), "Owner");
export type Owner = z.infer<typeof Owner>;

export const Platform = publish(z.enum(["macos", "ios", "web", "cli"]), "Platform");
export type Platform = z.infer<typeof Platform>;

/** A device the owner signs in on. The UI language is chosen per device. */
export const Device = publish(
  z.object({
    id: Id,
    name: z.string().trim().min(1),
    platform: Platform,
    locale: Locale,
    lastSeenAt: Timestamp,
    revokedAt: Timestamp.nullable(),
  }),
  "Device",
);
export type Device = z.infer<typeof Device>;

const sessionFields = {
  id: Id,
  deviceId: Id,
  expiresAt: Timestamp,
  idleLockMinutes: z.int().positive(),
};

/** A signed-in session as the server stores it. Never send it to a client; use {@link Session}. */
export const SessionRecord = z.object({
  ...sessionFields,
  refreshTokenHash: z.string().min(1).describe("Hash of the current rotating refresh token"),
});
export type SessionRecord = z.infer<typeof SessionRecord>;

/** A signed-in session as clients see it. */
export const Session = publish(z.object(sessionFields), "Session");
export type Session = z.infer<typeof Session>;
