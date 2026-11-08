import { randomUUID } from "node:crypto";

import type {
  CreateOwnerResult,
  DeviceInfo,
  DeviceRecord,
  Platform,
  SessionRecord,
  TokenPair,
} from "@diwan/contracts";

import { hashPassword } from "../src/auth/password.js";
import { hashRecoveryCode, newRecoveryCodes } from "../src/auth/recovery-codes.js";
import { hashToken, newToken } from "../src/auth/tokens.js";
import type { RunningServer } from "../src/server.js";

/** The owner every test signs up, unless it overrides a field. */
export const OWNER = {
  fullName: "Layla Haddad",
  preferredName: "Layla",
  email: "layla@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
} as const;

export const MAC: DeviceInfo = { name: "Layla’s MacBook", platform: "macos", locale: "en" };

export interface SignUpOverrides {
  owner?: Partial<typeof OWNER>;
  device?: Partial<DeviceInfo>;
}

/** A signed-in device as a test holds it: what the client keeps, plus the server's records. */
export interface SignedInDevice {
  device: DeviceRecord;
  deviceKey: string;
  session: SessionRecord;
  tokens: TokenPair;
}

/** `Authorization: Bearer <token>`. */
export const authHeaders = (accessToken: string): Record<string, string> => ({
  authorization: `Bearer ${accessToken}`,
});

/**
 * Inserts a device and signs it in, straight through `AuthStore` and `SessionService`
 * (the sign-in routes arrive in DIW-106 Task 8).
 */
export async function signInNewDevice(
  server: RunningServer,
  info: Partial<DeviceInfo> = {},
): Promise<SignedInDevice> {
  const { store, sessions } = server.auth;
  const at = server.auth.sessions.now().toISOString();
  const deviceKey = newToken("device");
  const platform: Platform = info.platform ?? MAC.platform;
  const device: DeviceRecord = {
    id: randomUUID(),
    name: info.name ?? MAC.name,
    platform,
    locale: info.locale ?? MAC.locale,
    keyHash: hashToken(deviceKey),
    lastSeenAt: at,
    createdAt: at,
    confirmedAt: at,
    revokedAt: null,
  };
  await store.insertDevice(device);
  const { session, tokens } = await sessions.issue(device.id, platform);
  return { device, deviceKey, session, tokens };
}

/**
 * Creates the owner and signs in on a first device. Until DIW-106 Task 7 adds `POST /v1/owner`,
 * it writes through `AuthStore`; Task 7 switches it to the route and keeps this signature.
 */
export async function signUpOwner(
  server: RunningServer,
  overrides: SignUpOverrides = {},
): Promise<CreateOwnerResult & SignedInDevice> {
  const { store } = server.auth;
  const values = { ...OWNER, ...overrides.owner };
  const at = server.auth.sessions.now();
  const codes = newRecoveryCodes();
  await store.insertOwner(
    {
      id: randomUUID(),
      fullName: values.fullName,
      preferredName: values.preferredName,
      email: values.email,
      timezone: values.timezone,
      workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
      updatePreference: "balanced",
      passwordHash: await hashPassword(values.password),
    },
    at,
  );
  await store.insertRecoveryCodes(codes.map(hashRecoveryCode), at);
  const signedIn = await signInNewDevice(server, overrides.device);
  const record = await store.getOwnerRecord();
  if (record === null) throw new Error("owner was not created");
  return {
    ...signedIn,
    owner: store.toOwner(record),
    deviceKey: signedIn.deviceKey,
    recoveryCodesLeft: codes.length,
    recoveryCodes: { codes },
  };
}
