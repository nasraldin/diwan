import { z } from "zod";

import { Device } from "../entities/owner.js";
import { Id } from "../primitives.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { STEP_UP_RULE, commonErrors, ownerUnauthorized, stepUpUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** Every device the owner has signed in on, revoked ones included. */
export const DeviceList = publish(z.object({ devices: z.array(Device) }), "DeviceList");
export type DeviceList = z.infer<typeof DeviceList>;

const DeviceParams = z.object({ deviceId: Id });
const tags = ["devices"] as const;
const notFound = { description: "No such device (not_found)", schema: ApiError } as const;

export const listDevices = defineRoute({
  operationId: "listDevices",
  method: "GET",
  path: "/v1/devices",
  summary: "Devices the owner signed in on",
  tags,
  auth: "owner",
  responses: {
    200: { description: "The devices", schema: DeviceList },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});

export const revokeDevice = defineRoute({
  operationId: "revokeDevice",
  method: "POST",
  path: "/v1/devices/{deviceId}/revoke",
  summary: "Revoke a device",
  description: `Ends its sessions and its device key, closes its event streams (4401) and deletes every single-device passkey bound to it, whatever its transports (a hardware security key used on it must be added again); synced passkeys stay. It must sign in again as a new device. Revoking the calling device signs it out. A device revoked already is answered as it is. Like a credential change, it ${STEP_UP_RULE}`,
  tags,
  auth: "owner",
  params: DeviceParams,
  responses: {
    200: { description: "The revoked device", schema: Device },
    ...commonErrors,
    ...stepUpUnauthorized,
    404: notFound,
  },
});

export const confirmDevice = defineRoute({
  operationId: "confirmDevice",
  method: "POST",
  path: "/v1/devices/{deviceId}/confirm",
  summary: "Confirm a new sign-in was the owner",
  description:
    "Answers the new-device notification with “It was me”. A device confirmed already keeps its first confirmedAt.",
  tags,
  auth: "owner",
  params: DeviceParams,
  responses: {
    200: { description: "The device", schema: Device },
    ...commonErrors,
    ...ownerUnauthorized,
    404: notFound,
  },
});
