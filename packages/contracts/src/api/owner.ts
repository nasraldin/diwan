import { z } from "zod";

import { Owner } from "../entities/owner.js";
import { publish } from "../registry.js";
import { CreateOwnerResult, NewPassword, SetupCodeInput, SignInDevice } from "./auth.js";
import { ApiError } from "./errors.js";
import { commonErrors, ownerUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** Creates the server's one owner and signs in on this device. */
export const CreateOwnerRequest = publish(
  z.object({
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
        "The setup code is missing, wrong or expired (setup_code_required), or the origin is not allowed (forbidden)",
      schema: ApiError,
    },
    409: { description: "The server already has an owner (owner_exists)", schema: ApiError },
  },
});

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
