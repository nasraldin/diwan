import { Notification } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { createAuthNotify } from "./notify.js";

const device = {
  id: "00000000-0000-4000-8000-000000000042",
  name: "Nasr’s MacBook",
  platform: "macos",
  locale: "ar",
  keyHash: "a".repeat(64),
  lastSeenAt: "2026-11-08T07:00:00.000Z",
  createdAt: "2026-11-08T07:00:00.000Z",
  confirmedAt: null,
  revokedAt: null,
} as const;

describe("auth notifications", () => {
  it("new device: critical, about the device, with It was me and Revoke", async () => {
    const notify = await createAuthNotify();
    const notification = notify.newDevice(device);
    expect(Notification.parse(notification)).toEqual(notification);
    expect(notification).toMatchObject({
      event: "auth.new_device",
      severity: "critical",
      deviceId: device.id,
      workItemId: null,
      threadKey: `device:${device.id}`,
      actions: [
        { id: "device.confirm", labelKey: "notificationAction.itWasMe" },
        { id: "device.revoke", labelKey: "notificationAction.revoke" },
      ],
      readAt: null,
      deliveries: [],
      title: { en: "New sign-in on Nasr’s MacBook" },
      body: { en: "If this wasn’t you, revoke it now." },
    });
    expect(notify.newDevice(device).id).not.toBe(notification.id);
  });

  it("Arabic new-device title isolates the device name", async () => {
    const notify = await createAuthNotify();
    const { title, body } = notify.newDevice(device);
    expect(title.ar).toBe("تسجيل دخول جديد من ⁨Nasr’s MacBook⁩");
    expect(body.ar).toBe("إن لم تكن أنت، فألغِ وصوله الآن.");
  });

  it("failed attempts: critical, on the auth thread, with View devices", async () => {
    const notify = await createAuthNotify();
    const notification = notify.failedAttempts(5, 15);
    expect(Notification.parse(notification)).toEqual(notification);
    expect(notification).toMatchObject({
      event: "auth.failed_attempts",
      severity: "critical",
      deviceId: null,
      threadKey: "auth",
      actions: [{ id: "devices.open", labelKey: "notificationAction.openDevices" }],
      deliveries: [],
      title: { en: "5 failed sign-in attempts", ar: "5 محاولات فاشلة لتسجيل الدخول" },
      body: { en: "Sign-in is locked for 15 minutes.", ar: "تسجيل الدخول مقفل لمدة 15 دقيقة." },
    });
    expect(notify.failedAttempts(1, 1)).toMatchObject({
      title: { en: "1 failed sign-in attempt", ar: "محاولة فاشلة واحدة لتسجيل الدخول" },
      body: { en: "Sign-in is locked for 1 minute.", ar: "تسجيل الدخول مقفل لمدة دقيقة واحدة." },
    });
  });
});
