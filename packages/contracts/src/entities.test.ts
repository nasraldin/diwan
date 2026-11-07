import { describe, expect, it } from "vitest";
import type { z } from "zod";

import * as contracts from "./index.js";
import { sampleIds, samples } from "./fixtures.test-helper.js";

const { id, at } = sampleIds;

/** Every entity in docs/04 §2 (with Workspace code-host defaults from the CodeHostConnection section). */
const DOC_04_ENTITIES = [
  "Owner",
  "Device",
  "Session",
  "SetupChecklist",
  "CodeHostConnection",
  "WorkspaceCodeHostDefaults",
  "Workspace",
  "Project",
  "WorkItem",
  "AgentProfile",
  "ProviderAccount",
  "Runner",
  "ProjectClone",
  "ProvisioningRun",
  "AssistantConversation",
  "AssistantMessage",
  "Run",
  "RunEvent",
  "Approval",
  "PolicyRule",
  "Setting",
  "Notification",
  "Skill",
  "UsageRecord",
] as const;

type EntityName = (typeof DOC_04_ENTITIES)[number];

const schemaOf = (name: EntityName): z.ZodType => contracts[name];

const withChange = (
  name: EntityName,
  change: Record<string, unknown>,
): Record<string, unknown> => ({
  ...samples[name],
  ...change,
});

describe("docs/04 entities", () => {
  it.each(DOC_04_ENTITIES)("%s is exported and published under its own name", (name) => {
    const schema = schemaOf(name);
    expect(contracts.apiRegistry.get(schema)?.id).toBe(name);
  });

  it.each(DOC_04_ENTITIES)("%s accepts a valid sample", (name) => {
    expect(schemaOf(name).safeParse(samples[name]).error).toBeUndefined();
  });

  it.each(DOC_04_ENTITIES)("%s rejects a sample missing its first field", (name) => {
    const [, ...rest] = Object.entries(samples[name]);
    expect(schemaOf(name).safeParse(Object.fromEntries(rest)).success).toBe(false);
  });
});

describe("field rules", () => {
  it.each([
    ["AJR", true],
    ["AB", true],
    ["A1B2C", true],
    ["A", false],
    ["ABCDEF", false],
    ["ajr", false],
    ["1AB", false],
  ])("project key %s → %s", (key, valid) => {
    expect(contracts.ProjectKey.safeParse(key).success).toBe(valid);
  });

  it.each([
    ["AJR-142", true],
    ["AJR-0", false],
    ["AJR142", false],
    ["ajr-1", false],
  ])("work item key %s → %s", (key, valid) => {
    expect(contracts.WorkItemKey.safeParse(key).success).toBe(valid);
  });

  it("uses the docs/04 board columns in order", () => {
    expect(contracts.BoardColumn.options).toEqual([
      "backlog",
      "ready",
      "in_progress",
      "review",
      "qa",
      "awaiting_you",
      "done",
    ]);
  });

  it("uses the docs/04 §3.2 run states", () => {
    expect(contracts.RunState.options).toEqual([
      "queued",
      "starting",
      "running",
      "waiting",
      "paused",
      "rate_limited",
      "handed_off",
      "succeeded",
      "failed",
      "cancelled",
    ]);
  });

  it("uses the docs/04 §3.3 approval states and §3.4 provider account states", () => {
    expect(contracts.ApprovalState.options).toEqual([
      "pending",
      "approved",
      "denied",
      "expired",
      "auto_approved",
      "escalated",
    ]);
    expect(contracts.ProviderAccountState.options).toEqual([
      "active",
      "cooling",
      "exhausted",
      "disabled",
      "error",
    ]);
  });

  it("orders the status badge by docs/04 §4 priority", () => {
    expect(contracts.StatusBadge.options).toEqual([
      "needs_you",
      "failed",
      "running",
      "in_review",
      "paused",
      "queued",
      "done",
    ]);
  });

  it("rejects timestamps without an offset and bad uuids", () => {
    expect(
      contracts.Device.safeParse(withChange("Device", { lastSeenAt: "2026-11-07 11:13" })).success,
    ).toBe(false);
    expect(contracts.Device.safeParse(withChange("Device", { id: "device-1" })).success).toBe(
      false,
    );
    expect(
      contracts.Device.safeParse(withChange("Device", { lastSeenAt: "2026-11-07T07:13:00Z" }))
        .success,
    ).toBe(true);
  });

  it("keeps the UI language on the device", () => {
    expect(contracts.Device.safeParse(withChange("Device", { locale: "fr" })).success).toBe(false);
    expect(Object.keys(contracts.Owner.shape)).not.toContain("locale");
  });

  it("rejects an unknown time zone and bad working hours", () => {
    expect(
      contracts.Owner.safeParse(withChange("Owner", { timezone: "Mars/Olympus" })).success,
    ).toBe(false);
    expect(
      contracts.Owner.safeParse(
        withChange("Owner", { workingHours: { days: [8], start: "09:00", end: "18:00" } }),
      ).success,
    ).toBe(false);
    expect(
      contracts.Owner.safeParse(
        withChange("Owner", { workingHours: { days: [1], start: "9:00", end: "18:00" } }),
      ).success,
    ).toBe(false);
  });

  it("requires a null baseUrl exactly for local code hosts", () => {
    const local = { ...samples.CodeHostConnection, kind: "local" };
    expect(contracts.CodeHostConnection.safeParse({ ...local, baseUrl: null }).success).toBe(true);
    expect(contracts.CodeHostConnection.safeParse(local).success).toBe(false);
    expect(
      contracts.CodeHostConnection.safeParse({ ...samples.CodeHostConnection, baseUrl: null })
        .success,
    ).toBe(false);
  });

  it("requires a refId at every scope except global", () => {
    expect(contracts.Scope.safeParse({ level: "global", refId: null }).success).toBe(true);
    expect(contracts.Scope.safeParse({ level: "global", refId: id(1) }).success).toBe(false);
    expect(contracts.Scope.safeParse({ level: "project", refId: null }).success).toBe(false);
    expect(contracts.ScopeLevel.options).toEqual([
      "global",
      "workspace",
      "project",
      "agentProfile",
      "workItem",
      "run",
    ]);
  });

  it("checks policy condition comparisons", () => {
    const rule = (conditions: Record<string, unknown>) =>
      contracts.PolicyRule.safeParse({ ...samples.PolicyRule, conditions }).success;
    expect(rule({ diffLines: "<50", costUsd: ">=2.5" })).toBe(true);
    expect(rule({ diffLines: "fifty" })).toBe(false);
    expect(rule({ paths: [] })).toBe(false);
  });

  it("rejects a setup checklist with a repeated item", () => {
    const items = samples.SetupChecklist.items.map((item) => ({ ...item, id: "C1" }));
    expect(contracts.SetupChecklist.safeParse({ ...samples.SetupChecklist, items }).success).toBe(
      false,
    );
  });

  it("rejects criteria progress above the total", () => {
    expect(
      contracts.Run.safeParse(withChange("Run", { criteriaProgress: { met: 2, total: 1 } }))
        .success,
    ).toBe(false);
  });

  it("keeps basic-mode answers free of a provider", () => {
    const answer = (answeredBy: Record<string, unknown>) =>
      contracts.AssistantMessage.safeParse(withChange("AssistantMessage", { answeredBy })).success;
    expect(answer({ providerAccountId: null, model: null, tier: "basic" })).toBe(true);
    expect(answer({ providerAccountId: id(9), model: "claude-haiku-5-5", tier: "basic" })).toBe(
      false,
    );
  });

  it("carries notification text in both languages", () => {
    expect(
      contracts.Notification.safeParse(
        withChange("Notification", { title: { en: "Approve: merge" } }),
      ).success,
    ).toBe(false);
  });
});

describe("server records and public views", () => {
  const ownerRecord = {
    ...samples.Owner,
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA",
    totp: { secret: "JBSWY3DPEHPK3PXP", confirmedAt: at },
    recoveryCodes: [{ hash: "h1", usedAt: null }],
  };

  it("stores the owner's secrets only on the record", () => {
    expect(contracts.OwnerRecord.safeParse(ownerRecord).success).toBe(true);
    const publicOwner = contracts.Owner.parse(ownerRecord);
    expect(publicOwner).not.toHaveProperty("passwordHash");
    expect(publicOwner).not.toHaveProperty("totp");
    expect(publicOwner).not.toHaveProperty("recoveryCodes");
  });

  it("accepts only argon2id password hashes", () => {
    expect(
      contracts.OwnerRecord.safeParse({ ...ownerRecord, passwordHash: "$2b$10$bcrypt" }).success,
    ).toBe(false);
  });

  it("keeps session token hashes and code host secret refs off the public views", () => {
    const session = contracts.Session.parse({ ...samples.Session, refreshTokenHash: "h" });
    expect(session).not.toHaveProperty("refreshTokenHash");
    expect(
      contracts.SessionRecord.safeParse({ ...samples.Session, refreshTokenHash: "h" }).success,
    ).toBe(true);

    const connection = contracts.CodeHostConnection.parse({
      ...samples.CodeHostConnection,
      secretRef: "vault:gh",
    });
    expect(connection).not.toHaveProperty("secretRef");
    expect(
      contracts.CodeHostConnectionRecord.safeParse({
        ...samples.CodeHostConnection,
        secretRef: "vault:gh",
      }).success,
    ).toBe(true);
  });
});
