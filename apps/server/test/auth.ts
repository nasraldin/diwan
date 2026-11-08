import { randomUUID } from "node:crypto";

import {
  CreateOwnerResult,
  type DeviceInfo,
  type DeviceRecord,
  type Platform,
  type SessionRecord,
  type TokenPair,
} from "@diwan/contracts";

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
 * (quicker than the sign-in routes when a test only needs a signed-in device).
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
 * Creates the owner through `POST /v1/owner` from loopback (so no setup code) and returns the
 * result with the server's records of the first device and its session.
 */
export async function signUpOwner(
  server: RunningServer,
  overrides: SignUpOverrides = {},
): Promise<CreateOwnerResult & SignedInDevice> {
  const { store } = server.auth;
  const values = { ...OWNER, ...overrides.owner };
  const response = await fetch(`${server.url}/v1/owner`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fullName: values.fullName,
      preferredName: values.preferredName,
      email: values.email,
      timezone: values.timezone,
      password: values.password,
      device: { ...MAC, ...overrides.device },
      credential: null,
    }),
  });
  const body: unknown = await response.json();
  if (response.status !== 201) {
    throw new Error(`createOwner answered ${String(response.status)}: ${JSON.stringify(body)}`);
  }
  const result = CreateOwnerResult.parse(body);
  const device = await store.findDevice(result.device.id);
  const session = await store.findSessionById(result.session.id);
  if (device === null || session === null || result.deviceKey === null) {
    throw new Error("createOwner did not sign in a device");
  }
  return { ...result, device, session, deviceKey: result.deviceKey };
}
