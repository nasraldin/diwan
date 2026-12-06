import { randomUUID } from "node:crypto";

import { type DeviceRecord, type LocalizedText, Notification } from "@diwan/contracts";
import { type Locale, type MessageKey, createI18n, locales } from "@diwan/i18n";

/** The auth notifications (docs/08 §3), rendered in every UI language. */
export interface AuthNotify {
  /** A device signed in for the first time: “It was me” or “Revoke”. */
  newDevice(device: DeviceRecord): Notification;
  /** Sign-in locked after `count` failed attempts, for `minutes`. */
  failedAttempts(count: number, minutes: number): Notification;
}

type Translate = (key: MessageKey, values: Record<string, unknown>) => string;

/** Loads the English and Arabic catalogs once; the returned functions render synchronously. */
export async function createAuthNotify(): Promise<AuthNotify> {
  const instances = await Promise.all(locales.map((locale) => createI18n(locale)));
  const translators = Object.fromEntries(
    locales.map((locale, index) => {
      const instance = instances[index];
      if (instance === undefined) throw new Error(`no i18n for ${locale}`);
      const translate: Translate = (key, values) => instance.t(key, values);
      return [locale, translate];
    }),
  ) as Record<Locale, Translate>;

  const text = (key: MessageKey, values: Record<string, unknown>): LocalizedText => ({
    en: translators.en(key, values),
    ar: translators.ar(key, values),
  });

  return {
    newDevice(device) {
      const values = { device: device.name };
      return Notification.parse({
        id: randomUUID(),
        event: "auth.new_device",
        severity: "critical",
        title: text("notification.auth.new_device.title", values),
        body: text("notification.auth.new_device.body", values),
        deviceId: device.id,
        threadKey: `device:${device.id}`,
        actions: [
          { id: "device.confirm", labelKey: "notificationAction.itWasMe" },
          { id: "device.revoke", labelKey: "notificationAction.revoke" },
        ],
        deliveries: [],
      });
    },
    failedAttempts(count, minutes) {
      return Notification.parse({
        id: randomUUID(),
        event: "auth.failed_attempts",
        severity: "critical",
        title: text("notification.auth.failed_attempts.title", { count }),
        body: text("notification.auth.failed_attempts.body", { minutes }),
        threadKey: "auth",
        actions: [{ id: "devices.open", labelKey: "notificationAction.openDevices" }],
        deliveries: [],
      });
    },
  };
}
