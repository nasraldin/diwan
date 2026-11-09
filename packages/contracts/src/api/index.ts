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
import {
  createRunnerEnrollment,
  enrollRunner,
  listProviderAccounts,
  listRunners,
  revokeRunner,
} from "./runners.js";
import { getRun, listRunEvents, listRuns, pauseRun, resumeRun, startRun, stopRun } from "./runs.js";
import { getHealth } from "./system.js";
import { getUsage } from "./usage.js";

export * from "./route.js";
export * from "./errors.js";
export * from "./system.js";
export * from "./events.js";
export * from "./webauthn.js";
export * from "./auth.js";
export * from "./owner.js";
export * from "./devices.js";
export * from "./runners.js";
export * from "./runner-channel.js";
export * from "./runs.js";
export * from "./usage.js";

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
  createRunnerEnrollment,
  enrollRunner,
  listRunners,
  revokeRunner,
  listProviderAccounts,
  listRuns,
  startRun,
  getRun,
  listRunEvents,
  pauseRun,
  resumeRun,
  stopRun,
  getUsage,
] as const;
