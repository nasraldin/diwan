import { z } from "zod";

import { Owner } from "../entities/owner.js";
import { ValidationMessage } from "../messages.js";
import { publish } from "../registry.js";
import { CreateOwnerResult, NewPassword, SetupCodeInput, SignInDevice } from "./auth.js";
import { ApiError } from "./errors.js";
import { commonErrors, ownerUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** Creates the server's one owner and signs in on this device. */
export const CreateOwnerRequest = publish(
  z.strictObject({
    ...Owner.pick({ fullName: true, preferredName: true, email: true, timezone: true }).shape,
    password: NewPassword,
    ...SignInDevice.shape,
    setupCode: SetupCodeInput.nullable()
      .default(null)
      .describe("Needed when AuthStatus.setupCodeRequired is true"),
  }),
  "CreateOwnerRequest",
);
export type CreateOwnerRequest = z.infer<typeof CreateOwnerRequest>;

const tags = ["owner"] as const;

export const createOwner = defineRoute({
  operationId: "createOwner",
  method: "POST",
  path: "/v1/owner",
  summary: "Create the owner account",
  description:
    "Only once per server. Needs the setup code the server printed, unless the request is local and the server listens only on loopback.",
  tags,
  auth: "public",
  body: CreateOwnerRequest,
  responses: {
    201: { description: "Created and signed in", schema: CreateOwnerResult },
    ...commonErrors,
    403: {
      description:
        "The setup code is missing, wrong or expired (setup_code_required), or the request came from a web origin or host name the server does not accept (forbidden)",
      schema: ApiError,
    },
    409: { description: "The server already has an owner (owner_exists)", schema: ApiError },
  },
});

/**
 * First run B2 "About you" and later Settings: the owner's timezone, working hours and how much
 * they want to hear. Only the fields sent change; at least one is needed.
 */
export const UpdateOwnerRequest = publish(
  Owner.pick({ timezone: true, workingHours: true, updatePreference: true })
    .partial()
    .strict()
    .refine((body) => Object.keys(body).length > 0, { message: ValidationMessage.nothingToUpdate }),
  "UpdateOwnerRequest",
);
export type UpdateOwnerRequest = z.infer<typeof UpdateOwnerRequest>;

export const getOwner = defineRoute({
  operationId: "getOwner",
  method: "GET",
  path: "/v1/owner",
  summary: "The owner account",
  tags,
  auth: "owner",
  responses: {
    200: { description: "The owner", schema: Owner },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});

export const updateOwner = defineRoute({
  operationId: "updateOwner",
  method: "PATCH",
  path: "/v1/owner",
  summary: "Change the owner's timezone, working hours or update preference",
  description: "Publishes owner.updated.",
  tags,
  auth: "owner",
  body: UpdateOwnerRequest,
  responses: {
    200: { description: "The owner", schema: Owner },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});
