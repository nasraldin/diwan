import type { DomainEventInput } from "../src/events/log.js";

export const RUN_ID = "00000000-0000-4000-8000-000000000020";

/** A run event as a runner sends it. */
export function runActivity(
  seq: number,
  summary = `Step ${String(seq)}`,
  runId = RUN_ID,
): DomainEventInput {
  return {
    type: "run.event",
    payload: { runId, seq, at: "2026-11-08T07:13:00Z", type: "activity", payload: { summary } },
  };
}

/** A notification event (no run reference). */
export function notification(title: string): DomainEventInput {
  return {
    type: "notification.created",
    payload: {
      id: "00000000-0000-4000-8000-000000000040",
      event: "task.done",
      severity: "update",
      title: { en: title, ar: title },
      body: { en: title, ar: title },
      workItemId: null,
      threadKey: "AJR-142",
      actions: [],
      readAt: null,
      deliveries: [],
    },
  };
}
