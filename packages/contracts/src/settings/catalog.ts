import { z } from "zod";

import { ClockTime, Duration } from "../primitives.js";
import { type SettingDefinition, defineSetting } from "./define.js";

/** Only critical notifications break through (docs/07 §1, docs/08 §4). */
export const quietHours = defineSetting({
  key: "notifications.quietHours",
  type: z.object({ start: ClockTime, end: ClockTime }).nullable(),
  default: { start: "23:00", end: "07:00" },
  scopes: ["global", "workspace"],
  risk: "low",
  surface: ["desktop", "web", "ios", "cli"],
});

/** How long an approval waits before its timeout behaviour applies (docs/07 §5). */
export const approvalsTimeout = defineSetting({
  key: "approvals.timeout",
  type: Duration,
  default: "12h",
  scopes: ["global", "workspace", "project"],
  risk: "medium",
  surface: ["desktop", "web", "cli"],
});

/** What happens when an approval times out (docs/07 §5, docs/04 §3.3). */
export const approvalsOnTimeout = defineSetting({
  key: "approvals.onTimeout",
  type: z.enum(["deny", "escalate"]),
  default: "deny",
  scopes: ["global", "workspace", "project"],
  risk: "high",
  surface: ["desktop", "web", "cli"],
});

/**
 * Highest risk you can approve from Telegram, WhatsApp or email (docs/07 §7). High-risk
 * approvals require an authenticated in-app decision.
 */
export const approvalsRemoteChannelsMaxRisk = defineSetting({
  key: "approvals.remoteChannels.maxRisk",
  type: z.enum(["low", "medium"]),
  default: "medium",
  scopes: ["global"],
  risk: "high",
  surface: ["desktop", "web", "cli"],
});

/** A run with no events for this long is stalled: nudge, restart from checkpoint, then fail (docs/06 §6). */
export const agentsStallTimeout = defineSetting({
  key: "agents.stallTimeout",
  type: Duration,
  default: "10m",
  scopes: ["global", "workspace", "project", "agentProfile"],
  risk: "low",
  surface: ["desktop", "web", "cli"],
});

const sealedMaps = new WeakSet<object>();

/** A map that refuses changes once built, so no caller can alter the shared catalog. */
class FrozenMap<K, V> extends Map<K, V> {
  constructor(entries: Iterable<readonly [K, V]>) {
    super(entries); // Map's constructor calls set(), so seal only afterwards.
    sealedMaps.add(this);
    Object.freeze(this);
  }
  override set(key: K, value: V): this {
    if (sealedMaps.has(this)) throw new TypeError("The settings catalog cannot be changed");
    return super.set(key, value);
  }
  override delete(): boolean {
    throw new TypeError("The settings catalog cannot be changed");
  }
  override clear(): void {
    throw new TypeError("The settings catalog cannot be changed");
  }
}

/**
 * Every setting Diwan knows, by key. Feature tasks add theirs here. Action modes are not
 * settings: they live in the action catalog and policy rules.
 */
export const settingsCatalog: ReadonlyMap<string, SettingDefinition> = new FrozenMap(
  [
    quietHours,
    approvalsTimeout,
    approvalsOnTimeout,
    approvalsRemoteChannelsMaxRisk,
    agentsStallTimeout,
  ].map((definition): [string, SettingDefinition] => [definition.key, definition]),
);
