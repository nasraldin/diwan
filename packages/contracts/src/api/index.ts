import {
  addPasskey,
  confirmTotp,
  disableTotp,
  getAuthStatus,
  getPasskeyRegistrationOptions,
  getPasskeySignInOptions,
  getUnlockOptions,
  refreshSession,
  regenerateRecoveryCodes,
  signInWithPasskey,
  signInWithPassword,
  signInWithRecoveryCode,
  signOut,
  startTotpEnrolment,
  unlockSession,
} from "./auth.js";
import { confirmDevice, listDevices, revokeDevice } from "./devices.js";
import { listEvents } from "./events.js";
import { createOwner, getOwner } from "./owner.js";
import { getHealth } from "./system.js";

export * from "./route.js";
export * from "./errors.js";
export * from "./system.js";
export * from "./events.js";
export * from "./webauthn.js";
export * from "./auth.js";
export * from "./owner.js";
export * from "./devices.js";

/** Every HTTP route, in the order OpenAPI lists them. The server registers each one. */
export const apiRoutes = [
  getHealth,
  listEvents,
  getAuthStatus,
  createOwner,
  getOwner,
  signInWithPassword,
  signInWithRecoveryCode,
  getPasskeySignInOptions,
  signInWithPasskey,
  refreshSession,
  signOut,
  getUnlockOptions,
  unlockSession,
  getPasskeyRegistrationOptions,
  addPasskey,
  startTotpEnrolment,
  confirmTotp,
  disableTotp,
  regenerateRecoveryCodes,
  listDevices,
  revokeDevice,
  confirmDevice,
] as const;
