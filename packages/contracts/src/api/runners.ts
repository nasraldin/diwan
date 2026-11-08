import { z } from "zod";

import { ProviderAccount } from "../entities/provider-account.js";
import { Runner, RunnerOs } from "../entities/runner.js";
import { ValidationMessage as M } from "../messages.js";
import { Base64Url, Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { STEP_UP_RULE, commonErrors, ownerUnauthorized, stepUpUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** Minutes an enrollment token is valid (docs/14 §3a). */
export const RUNNER_ENROLLMENT_MINUTES = 15;
/** Seconds a connect challenge is valid. */
export const RUNNER_CHALLENGE_SECONDS = 60;

/** An enrollment token: `dwe_` and 32 random bytes in base64url. */
export const EnrollmentToken = z.string().regex(/^dwe_[A-Za-z0-9_-]{43}$/, M.enrollmentToken);

/** A one-time token that lets one new machine enroll. Shown once; the server keeps a hash. */
export const RunnerEnrollment = publish(
  z.object({
    token: EnrollmentToken,
    expiresAt: Timestamp,
  }),
  "RunnerEnrollment",
  {
    description: `Single use, valid for ${String(RUNNER_ENROLLMENT_MINUTES)} minutes. The server stores only its SHA-256.`,
  },
);
export type RunnerEnrollment = z.infer<typeof RunnerEnrollment>;

/**
 * What a new runner sends to enroll: the token, its name and OS, and the public half of the
 * Ed25519 key pair it made. The private key never leaves the machine's keychain.
 */
export const EnrollRunnerRequest = publish(
  z.object({
    token: EnrollmentToken,
    name: z.string().trim().min(1).max(64),
    os: RunnerOs,
    publicKey: Base64Url.max(128).describe("Ed25519 public key, SPKI DER in base64url"),
  }),
  "EnrollRunnerRequest",
);
export type EnrollRunnerRequest = z.infer<typeof EnrollRunnerRequest>;

/** A single-use nonce the runner signs to open its connection. */
export const RunnerChallenge = publish(
  z.object({
    challengeId: Id,
    nonce: Base64Url.describe("32 random bytes"),
    expiresAt: Timestamp,
  }),
  "RunnerChallenge",
);
export type RunnerChallenge = z.infer<typeof RunnerChallenge>;

export const RunnerList = publish(z.object({ runners: z.array(Runner) }), "RunnerList");
export type RunnerList = z.infer<typeof RunnerList>;

export const ProviderAccountList = publish(
  z.object({ accounts: z.array(ProviderAccount) }),
  "ProviderAccountList",
);
export type ProviderAccountList = z.infer<typeof ProviderAccountList>;

const RunnerParams = z.object({ runnerId: Id });
const tags = ["runners"] as const;

export const createRunnerEnrollment = defineRoute({
  operationId: "createRunnerEnrollment",
  method: "POST",
  path: "/v1/runners/enrollments",
  summary: "Create a one-time enrollment token for a new machine",
  description: `The token lets one machine enroll within ${String(RUNNER_ENROLLMENT_MINUTES)} minutes, once. An enrolled machine runs agents, so like a credential change this ${STEP_UP_RULE}`,
  tags,
  auth: "owner",
  responses: {
    201: { description: "The token, shown once", schema: RunnerEnrollment },
    ...commonErrors,
    ...stepUpUnauthorized,
  },
});

export const enrollRunner = defineRoute({
  operationId: "enrollRunner",
  method: "POST",
  path: "/v1/runners",
  summary: "Enroll this machine as a runner",
  description:
    "Uses up the enrollment token and registers the runner with its Ed25519 public key. The runner then opens its connection with a signed challenge.",
  tags,
  auth: "public",
  body: EnrollRunnerRequest,
  responses: {
    201: { description: "The new runner", schema: Runner },
    ...commonErrors,
    401: {
      description: "The token is wrong, used or expired (enrollment_invalid)",
      schema: ApiError,
    },
  },
});

export const createRunnerChallenge = defineRoute({
  operationId: "createRunnerChallenge",
  method: "POST",
  path: "/v1/runners/{runnerId}/challenge",
  summary: "Get a nonce to sign for the runner connection",
  description: `Valid for ${String(RUNNER_CHALLENGE_SECONDS)} s and once; a new challenge replaces the runner's previous one. The runner signs \`runnerConnectMessage\` with its private key and opens /v1/runners/connect.`,
  tags,
  auth: "public",
  params: RunnerParams,
  responses: {
    200: { description: "The challenge", schema: RunnerChallenge },
    ...commonErrors,
    401: { description: "No such runner, or it was revoked (unauthorized)", schema: ApiError },
  },
});

export const listRunners = defineRoute({
  operationId: "listRunners",
  method: "GET",
  path: "/v1/runners",
  summary: "Machines that run agents",
  description: "Every enrolled machine that was not revoked, with its last tool scan.",
  tags,
  auth: "owner",
  responses: {
    200: { description: "The runners", schema: RunnerList },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});

export const revokeRunner = defineRoute({
  operationId: "revokeRunner",
  method: "POST",
  path: "/v1/runners/{runnerId}/revoke",
  summary: "Revoke a machine",
  description: `Its key stops working, its connection closes (4401) and its implicit local CLI accounts are disabled. Enroll it again with a new token to use it. Like revoking a device, it ${STEP_UP_RULE}`,
  tags,
  auth: "owner",
  params: RunnerParams,
  responses: {
    200: { description: "The revoked runner, offline", schema: Runner },
    ...commonErrors,
    ...stepUpUnauthorized,
    404: { description: "No such runner (not_found)", schema: ApiError },
  },
});

export const listProviderAccounts = defineRoute({
  operationId: "listProviderAccounts",
  method: "GET",
  path: "/v1/provider-accounts",
  summary: "Provider accounts",
  description:
    "Every provider account, including the implicit `localCli` accounts of CLIs signed in on a machine.",
  tags: ["providers"],
  auth: "owner",
  responses: {
    200: { description: "The accounts", schema: ProviderAccountList },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});
