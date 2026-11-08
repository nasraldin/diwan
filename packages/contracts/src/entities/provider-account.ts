import { z } from "zod";

import { Duration, Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

/** Agent vendors and tools Diwan has adapters for. Add one here when its adapter lands. */
export const Provider = publish(z.enum(["claude", "codex", "gemini", "opencode"]), "Provider", {
  extensible: true,
});
export type Provider = z.infer<typeof Provider>;

/** `localCli` = implicit account from a signed-in CLI on a runner. */
export const ProviderAccountKind = publish(
  z.enum(["subscription", "apiKey", "localCli"]),
  "ProviderAccountKind",
);
export type ProviderAccountKind = z.infer<typeof ProviderAccountKind>;

/** docs/04 §3.4. */
export const ProviderAccountState = publish(
  z.enum(["active", "cooling", "exhausted", "disabled", "error"]),
  "ProviderAccountState",
);
export type ProviderAccountState = z.infer<typeof ProviderAccountState>;

/** A usage limit learned from observed limit events and reset windows (docs/06 §7). */
export const LimitEstimate = publish(
  z.object({
    window: Duration,
    limit: z.number().nonnegative(),
    unit: z.enum(["tokens", "requests", "usd"]),
    confidence: z.number().min(0).max(1),
  }),
  "LimitEstimate",
);
export type LimitEstimate = z.infer<typeof LimitEstimate>;

const providerAccountFields = {
  id: Id,
  provider: Provider,
  kind: ProviderAccountKind,
  label: z.string().trim().min(1),
  state: ProviderAccountState,
  resetAt: Timestamp.nullable().default(null).describe("When Cooling ends"),
  limits: z.array(LimitEstimate),
  runnerId: Id.nullable()
    .default(null)
    .describe("The machine whose signed-in CLI this is; set only for localCli"),
};

/** A provider account as the server stores it, with its keychain reference. */
export const ProviderAccountRecord = z.object({
  ...providerAccountFields,
  secretRef: z.string().min(1).describe("Points to the runner keychain, never the secret"),
});
export type ProviderAccountRecord = z.infer<typeof ProviderAccountRecord>;

/** A provider account as clients see it: no keychain reference. */
export const ProviderAccount = publish(z.object(providerAccountFields), "ProviderAccount");
export type ProviderAccount = z.infer<typeof ProviderAccount>;
