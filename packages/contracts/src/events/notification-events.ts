import { z } from "zod";

import { publish } from "../registry.js";
import type { Severity } from "../entities/notification.js";

const deepFreeze = <T extends Record<string, readonly unknown[]>>(table: T): Readonly<T> => {
  for (const value of Object.values(table)) Object.freeze(value);
  return Object.freeze(table);
};

/** Notification event ids, v1 (docs/08 §3). */
export const NotificationEventId = publish(
  z.enum([
    "approval.requested",
    "run.question",
    "task.failed",
    "budget.exceeded",
    "provider.unavailable",
    "provider.auth_failed",
    "security.finding",
    "pr.ready",
    "task.done",
    "provider.switched",
    "plan.proposed",
    "catchup.daily",
    "auth.new_device",
    "auth.failed_attempts",
    "project.provisioned",
    "project.provision_failed",
    "repo.drift_detected",
    "machine.offline",
    "assistant.basic_mode",
  ]),
  "NotificationEventId",
  { extensible: true },
);
export type NotificationEventId = z.infer<typeof NotificationEventId>;

/**
 * Severities each event may carry (docs/08 §3). The first is the default; events with two
 * pick one per occurrence (for example a high-risk security finding is critical).
 */
export const notificationEventCatalog: Readonly<
  Record<NotificationEventId, readonly [Severity, ...Severity[]]>
> = deepFreeze({
  "approval.requested": ["needs_you"],
  "run.question": ["needs_you"],
  "task.failed": ["needs_you"],
  "budget.exceeded": ["critical"],
  "provider.unavailable": ["critical"],
  "provider.auth_failed": ["critical"],
  "security.finding": ["critical", "needs_you"],
  "pr.ready": ["update"],
  "task.done": ["update"],
  "provider.switched": ["info", "update"],
  "plan.proposed": ["update"],
  "catchup.daily": ["info"],
  "auth.new_device": ["critical"],
  "auth.failed_attempts": ["critical"],
  "project.provisioned": ["update"],
  "project.provision_failed": ["needs_you"],
  "repo.drift_detected": ["needs_you"],
  "machine.offline": ["update"],
  "assistant.basic_mode": ["info"],
});
