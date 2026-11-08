import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";
import { NotificationEventId, notificationEventCatalog } from "../events/notification-events.js";

/** Notification severities (glossary). */
export const Severity = publish(z.enum(["critical", "needs_you", "update", "info"]), "Severity");
export type Severity = z.infer<typeof Severity>;

/** Delivery channels (docs/08 §4–5). */
export const Channel = publish(
  z.enum(["inapp", "push", "telegram", "whatsapp", "email", "webhook"]),
  "Channel",
  { extensible: true },
);
export type Channel = z.infer<typeof Channel>;

export const Delivery = publish(
  z.object({
    channel: Channel,
    state: z.enum(["pending", "sent", "delivered", "failed"]),
    at: Timestamp,
    error: z.string().min(1).nullable().default(null),
  }),
  "Delivery",
);
export type Delivery = z.infer<typeof Delivery>;

/** An inline action on a notification (`Approve`, `Open`, …), resolved to a label by i18n. */
export const NotificationAction = publish(
  z.object({ id: z.string().min(1), labelKey: z.string().min(1).describe("i18n message key") }),
  "NotificationAction",
);
export type NotificationAction = z.infer<typeof NotificationAction>;

/** Text rendered in every UI language; each device shows its own. */
export const LocalizedText = publish(z.object({ en: z.string(), ar: z.string() }), "LocalizedText");
export type LocalizedText = z.infer<typeof LocalizedText>;

export const Notification = publish(
  z
    .object({
      id: Id,
      event: NotificationEventId,
      severity: Severity,
      title: LocalizedText,
      body: LocalizedText,
      workItemId: Id.nullable().default(null),
      deviceId: Id.nullable()
        .default(null)
        .describe("The device this is about (new sign-in, revoked device), if any"),
      threadKey: z.string().min(1).describe("Groups notifications per task"),
      actions: z.array(NotificationAction),
      readAt: Timestamp.nullable().default(null),
      deliveries: z.array(Delivery),
    })
    .refine(
      (notification) =>
        notificationEventCatalog[notification.event].includes(notification.severity),
      {
        message: M.severityForEvent,
        path: ["severity"],
      },
    ),
  "Notification",
);
export type Notification = z.infer<typeof Notification>;
