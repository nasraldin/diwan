import { z } from "zod";

import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { guardForbidden } from "./responses.js";
import { defineRoute } from "./route.js";

/** Readiness of the control plane. The embedded supervisor and Compose health checks poll it. */
export const Health = publish(
  z.object({
    status: z.enum(["ok", "unavailable"]),
    database: z.enum(["up", "down"]).describe("up = reachable and fully migrated"),
    version: z.string().min(1).describe("Server version"),
  }),
  "Health",
);
export type Health = z.infer<typeof Health>;

export const getHealth = defineRoute({
  operationId: "getHealth",
  method: "GET",
  path: "/v1/health",
  summary: "Server readiness",
  description:
    "200 when the server can serve requests; 503 while the database is down or not migrated.",
  tags: ["system"],
  auth: "public",
  responses: {
    200: { description: "Ready", schema: Health },
    ...guardForbidden,
    503: { description: "Not ready", schema: Health },
    500: { description: "Server fault", schema: ApiError },
  },
});
