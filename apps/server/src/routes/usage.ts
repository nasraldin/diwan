import { type ProviderAccount, getUsage } from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import { registerRoute } from "../http/route.js";
import type { UsageStore } from "../usage/store.js";

export interface UsageRouteOptions {
  usage: UsageStore;
  /** Every provider account, shown with or without usage. */
  accounts: () => Promise<ProviderAccount[]>;
  now: () => Date;
}

/**
 * Usage (S08, DIW-114): today's tokens and cost in the owner's time zone, by provider account,
 * with the runs that cost the most. Figures come from usage records, which the server writes
 * from `usage` run events as they arrive.
 */
export function registerUsageRoutes(app: FastifyInstance, options: UsageRouteOptions): void {
  registerRoute(app, getUsage, async () => ({
    status: 200,
    body: await options.usage.today(options.now(), await options.accounts()),
  }));
}
