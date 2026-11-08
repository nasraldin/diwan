import { listEvents } from "./events.js";
import { getHealth } from "./system.js";

export * from "./route.js";
export * from "./errors.js";
export * from "./system.js";
export * from "./events.js";

/** Every HTTP route, in the order OpenAPI lists them. The server registers each one. */
export const apiRoutes = [getHealth, listEvents] as const;
