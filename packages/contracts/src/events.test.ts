import { describe, expect, it } from "vitest";

import {
  DomainEvent,
  NotificationEventId,
  RunEvent,
  RunEventType,
  notificationEventCatalog,
} from "./index.js";
import { sampleIds, samples } from "./fixtures.test-helper.js";

const { id, at } = sampleIds;

describe("run events (docs/03 §2.5)", () => {
  it("has exactly the 12 normalised types", () => {
    expect(RunEventType.options).toEqual([
      "started",
      "activity",
      "tool_call",
      "file_changed",
      "command",
      "question",
      "usage",
      "rate_limited",
      "checkpoint",
      "paused",
      "finished",
      "error",
    ]);
  });

  const payloads: Record<RunEventType, Record<string, unknown>> = {
    started: { adapter: "claude-code", adapterVersion: "0.1.0" },
    activity: { summary: "Writing tests for refund rules" },
    tool_call: { tool: "Edit", summary: "Editing src/refunds.ts" },
    file_changed: { path: "src/refunds.ts", change: "modified", previousPath: null },
    command: { command: "pnpm test", exitCode: 0 },
    question: { questionId: id(70), text: "Should refunds include shipping?" },
    usage: { inputTokens: 10, outputTokens: 2, cacheTokens: 0, costUsd: 0.01, exact: true },
    rate_limited: { resetAt: at },
    checkpoint: { sha: "da8930a" },
    paused: { reason: "runner_stopping" },
    finished: { outcome: "succeeded" },
    error: { message: "Adapter crashed", retryable: true, code: "ADAPTER_FAILED" },
  };

  it.each(RunEventType.options)("parses a %s event", (type) => {
    const parsed = RunEvent.safeParse({ runId: id(20), seq: 1, at, type, payload: payloads[type] });
    expect(parsed.error).toBeUndefined();
  });

  it("keeps the server-only pause reasons out of the runner's paused event", () => {
    for (const reason of ["machine_lost", "machine_revoked"]) {
      expect(
        RunEvent.safeParse({ runId: id(20), seq: 1, at, type: "paused", payload: { reason } })
          .success,
      ).toBe(false);
    }
  });

  it("reads a usage event with no known price as null, never as 0 (Codex reports no model)", () => {
    const parsed = RunEvent.parse({
      runId: id(20),
      seq: 1,
      at,
      type: "usage",
      payload: {
        inputTokens: 900,
        outputTokens: 40,
        cacheTokens: 300,
        costUsd: null,
        exact: false,
      },
    });
    expect(parsed.type === "usage" && parsed.payload.costUsd).toBeNull();
    // A missing cost is not an unknown one: the adapter must say null.
    expect(
      RunEvent.safeParse({
        runId: id(20),
        seq: 1,
        at,
        type: "usage",
        payload: { inputTokens: 1, outputTokens: 1, cacheTokens: 0, exact: false },
      }).success,
    ).toBe(false);
  });

  it("reads an error event without a code (older runners, adapters' own errors)", () => {
    const parsed = RunEvent.parse({
      runId: id(20),
      seq: 1,
      at,
      type: "error",
      payload: { message: "Adapter crashed", retryable: true },
    });
    expect(parsed.type === "error" && parsed.payload.code).toBeNull();
  });

  it("sets previousPath on a renamed file, and only then", () => {
    const changed = (payload: Record<string, unknown>) =>
      RunEvent.safeParse({ runId: id(20), seq: 1, at, type: "file_changed", payload }).success;
    expect(changed({ path: "src/b.ts", change: "renamed", previousPath: "src/a.ts" })).toBe(true);
    expect(changed({ path: "src/b.ts", change: "renamed", previousPath: null })).toBe(false);
    expect(changed({ path: "src/b.ts", change: "added", previousPath: "src/a.ts" })).toBe(false);
    expect(changed({ path: "src/b.ts", change: "added" })).toBe(true);
  });

  it("rejects a payload that belongs to another type", () => {
    expect(
      RunEvent.safeParse({
        runId: id(20),
        seq: 1,
        at,
        type: "finished",
        payload: payloads.activity,
      }).success,
    ).toBe(false);
  });

  it("rejects an unknown type", () => {
    expect(
      RunEvent.safeParse({ runId: id(20), seq: 1, at, type: "thinking", payload: {} }).success,
    ).toBe(false);
  });
});

describe("notification events (docs/08 §3)", () => {
  it("lists the 19 v1 event ids", () => {
    expect(NotificationEventId.options).toHaveLength(19);
  });

  it("gives every event its documented severities", () => {
    expect(notificationEventCatalog).toEqual({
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
  });
});

describe("domain events (docs/03 §2.1)", () => {
  it.each([
    ["task.updated", samples.WorkItem],
    ["run.event", samples.RunEvent],
    ["run.updated", samples.Run],
    ["approval.created", samples.Approval],
    ["notification.created", samples.Notification],
    ["device.updated", samples.Device],
    ["owner.updated", samples.Owner],
    ["runner.updated", samples.Runner],
    ["provider_account.updated", samples.ProviderAccount],
    ["workspace.updated", samples.Workspace],
  ])("wraps %s with its entity", (type, payload) => {
    expect(DomainEvent.safeParse({ seq: 1, at, type, payload }).error).toBeUndefined();
  });

  it("has a parse test for every variant", () => {
    expect(DomainEvent.options.map((option) => option.shape.type.value)).toEqual([
      "task.updated",
      "run.event",
      "run.updated",
      "approval.created",
      "notification.created",
      "device.updated",
      "owner.updated",
      "runner.updated",
      "provider_account.updated",
      "workspace.updated",
    ]);
  });

  it("rejects a payload of the wrong entity", () => {
    expect(
      DomainEvent.safeParse({ seq: 1, at, type: "approval.created", payload: samples.WorkItem })
        .success,
    ).toBe(false);
  });
});
