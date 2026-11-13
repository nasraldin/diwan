import { describe, expect, it } from "vitest";
import { z } from "zod";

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

  it.each(["AJR-147", "RUN-12", "AJ2-1", "A1B2C-90"])(
    "a run takes any work item key, digits included: %s",
    (taskKey) => {
      expect(contracts.Run.safeParse({ ...samples.Run, taskKey }).error).toBeUndefined();
    },
  );

  it.each(["ajr-1", "AJR-0", "ABCDEF-1", "1AB-1", "AJR"])("a run refuses the key %s", (taskKey) => {
    expect(contracts.Run.safeParse({ ...samples.Run, taskKey }).success).toBe(false);
  });

  it("keeps pauseReason for a paused run, and only for one (docs/04 §2)", () => {
    const run = samples.Run;
    expect(
      contracts.Run.safeParse({ ...run, state: "paused", pauseReason: "requested" }).error,
    ).toBeUndefined();
    expect(contracts.Run.safeParse({ ...run, state: "paused", pauseReason: null }).success).toBe(
      false,
    );
    expect(
      contracts.Run.safeParse({ ...run, state: "running", pauseReason: "requested" }).success,
    ).toBe(false);
  });

  it("ties a localCli account to its machine, and only a localCli account (docs/04 §2)", () => {
    const account = samples.ProviderAccount;
    const secretRef = `localCli:${account.runnerId}/claude-code`;
    expect(contracts.ProviderAccount.safeParse(account).error).toBeUndefined();
    expect(contracts.ProviderAccount.safeParse({ ...account, runnerId: null }).success).toBe(false);
    expect(
      contracts.ProviderAccount.safeParse({ ...account, kind: "apiKey", runnerId: null }).error,
    ).toBeUndefined();
    expect(contracts.ProviderAccount.safeParse({ ...account, kind: "apiKey" }).success).toBe(false);
    expect(
      contracts.ProviderAccountRecord.safeParse({ ...account, secretRef }).error,
    ).toBeUndefined();
    for (const wrong of [
      "keychain:claude",
      `localCli:${id(7)}/claude-code`,
      `localCli:${account.runnerId}/`,
      `localCli:${account.runnerId}/claude-code/extra`,
    ]) {
      expect(
        contracts.ProviderAccountRecord.safeParse({ ...account, secretRef: wrong }).success,
        wrong,
      ).toBe(false);
    }
    expect(
      contracts.ProviderAccountRecord.safeParse({
        ...account,
        kind: "apiKey",
        runnerId: null,
        secretRef: "keychain:claude-api",
      }).error,
    ).toBeUndefined();
  });

  it("keeps a scanned tool's signedIn and version in line with its status (docs/04 §2)", () => {
    const tool = {
      name: "claude-code",
      kind: "agent",
      version: "2.3.1",
      signedIn: true,
      status: "signed_in",
    };
    expect(contracts.RunnerTool.safeParse(tool).error).toBeUndefined();
    expect(contracts.RunnerTool.safeParse({ ...tool, status: "signed_out" }).success).toBe(false);
    expect(
      contracts.RunnerTool.safeParse({ ...tool, signedIn: false, status: "signed_out" }).error,
    ).toBeUndefined();
    expect(contracts.RunnerTool.safeParse({ ...tool, version: null }).success).toBe(false);
    expect(
      contracts.RunnerTool.safeParse({ ...tool, version: null, signedIn: false, status: "missing" })
        .error,
    ).toBeUndefined();
    expect(
      contracts.RunnerTool.safeParse({ ...tool, signedIn: false, status: "missing" }).success,
    ).toBe(false);
  });

  it("takes repository paths, never ones that climb out, for approvals and answer sources", () => {
    const context = { branch: null, paths: ["src/refunds.ts"], diffStats: null, costUsd: null };
    expect(contracts.ApprovalContext.safeParse(context).error).toBeUndefined();
    expect(
      contracts.ApprovalContext.safeParse({ ...context, paths: ["../../etc/passwd"] }).success,
    ).toBe(false);
    const file = { kind: "file", title: "refunds.ts", projectId: id(10), path: "src/refunds.ts" };
    expect(contracts.AssistantSource.safeParse(file).error).toBeUndefined();
    expect(contracts.AssistantSource.safeParse({ ...file, path: "/etc/passwd" }).success).toBe(
      false,
    );
  });

  it("links answer sources to https pages only (docs/04 §2)", () => {
    const web = { kind: "web", title: "Refund rules", url: "https://example.com/refunds" };
    expect(contracts.AssistantSource.safeParse(web).error).toBeUndefined();
    expect(
      contracts.AssistantSource.safeParse({ ...web, url: "http://example.com/refunds" }).success,
    ).toBe(false);
    expect(
      contracts.AssistantSource.safeParse({ ...web, url: "javascript:alert(1)" }).success,
    ).toBe(false);
  });

  it("names a provider in a policy condition, never free text (docs/07 §5)", () => {
    expect(contracts.PolicyConditions.safeParse({ provider: "claude" }).error).toBeUndefined();
    expect(contracts.PolicyConditions.safeParse({ provider: "Claude Max" }).success).toBe(false);
  });

  it("keeps a workspace to the documented colours, icons and name length", () => {
    const workspace = samples.Workspace;
    expect(contracts.Workspace.safeParse(workspace).error).toBeUndefined();
    expect(contracts.Workspace.safeParse({ ...workspace, color: "workspace/teal" }).success).toBe(
      false,
    );
    expect(contracts.Workspace.safeParse({ ...workspace, icon: "Briefcase" }).success).toBe(false);
    expect(contracts.Workspace.safeParse({ ...workspace, name: "W".repeat(41) }).success).toBe(
      false,
    );
    expect(contracts.Workspace.safeParse({ ...workspace, name: "../etc" }).success).toBe(false);
    expect(contracts.Workspace.parse({ ...workspace, name: "W".repeat(40) }).name).toHaveLength(40);
  });

  it("lists the workspace colours and icons of docs/04", () => {
    expect(contracts.WorkspaceColor.options).toEqual(
      ["indigo", "green", "orange", "red", "teal", "blue", "gray"].map((name) => `tile/${name}`),
    );
    expect(contracts.WorkspaceIcon.options).toEqual([
      "Home",
      "Board",
      "Folder",
      "Rocket",
      "Sparkle",
      "Terminal",
    ]);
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
    totp: { secretRef: "sealed:owner-totp", confirmedAt: at, lastUsedStep: 59_000_000 },
    recoveryCodes: [{ hash: "h1", usedAt: null }],
    failedAttempts: 2,
    lockCount: 1,
    lockedUntil: null,
  };

  const sessionRecord = {
    ...samples.Session,
    accessTokenHash: "a".repeat(64),
    accessExpiresAt: at,
    refreshTokenHash: "b".repeat(64),
    previousRefreshTokenHash: null,
    refreshedAt: at,
    revokedAt: null,
  };

  const deviceRecord = { ...samples.Device, keyHash: "c".repeat(64) };

  it("stores the owner's secrets only on the record", () => {
    expect(contracts.OwnerRecord.safeParse(ownerRecord).error).toBeUndefined();
    const publicOwner = contracts.Owner.parse(ownerRecord);
    for (const field of [
      "passwordHash",
      "totp",
      "recoveryCodes",
      "failedAttempts",
      "lockCount",
      "lockedUntil",
    ]) {
      expect(publicOwner).not.toHaveProperty(field);
    }
    expect(publicOwner.twoStepEnabled).toBe(true);
  });

  it("derives two-step state from the TOTP record instead of storing it", () => {
    expect(contracts.OwnerRecord.parse(ownerRecord)).not.toHaveProperty("twoStepEnabled");
  });

  it("counts failed attempts and escalating locks on the owner record", () => {
    const parsed = contracts.OwnerRecord.parse(ownerRecord);
    expect(parsed).toMatchObject({ failedAttempts: 2, lockCount: 1, lockedUntil: null });
    expect(parsed.totp?.lastUsedStep).toBe(59_000_000);
    expect(contracts.OwnerRecord.safeParse({ ...ownerRecord, failedAttempts: -1 }).success).toBe(
      false,
    );
    expect(contracts.OwnerRecord.safeParse({ ...ownerRecord, lockCount: 1.5 }).success).toBe(false);
  });

  it("never stores the TOTP secret itself, only a reference to the encrypted value", () => {
    const plain = { secret: "JBSWY3DPEHPK3PXP", confirmedAt: at, lastUsedStep: null };
    expect(contracts.OwnerRecord.safeParse({ ...ownerRecord, totp: plain }).success).toBe(false);
    expect(
      contracts.OwnerRecord.safeParse({
        ...ownerRecord,
        totp: { ...plain, secretRef: "sealed:owner-totp" },
      }).success,
    ).toBe(false);
    expect(contracts.OwnerRecord.parse(ownerRecord).totp?.secretRef).toBe("sealed:owner-totp");
  });

  it("accepts only argon2id password hashes", () => {
    expect(
      contracts.OwnerRecord.safeParse({ ...ownerRecord, passwordHash: "$2b$10$bcrypt" }).success,
    ).toBe(false);
  });

  it("keeps session token hashes off the public session", () => {
    expect(contracts.SessionRecord.safeParse(sessionRecord).error).toBeUndefined();
    const session = contracts.Session.parse(sessionRecord);
    for (const field of [
      "accessTokenHash",
      "accessExpiresAt",
      "refreshTokenHash",
      "previousRefreshTokenHash",
      "refreshedAt",
      "revokedAt",
    ]) {
      expect(session).not.toHaveProperty(field);
    }
  });

  it("keeps the device key hash off the public device", () => {
    expect(contracts.DeviceRecord.safeParse(deviceRecord).error).toBeUndefined();
    expect(contracts.Device.parse(deviceRecord)).not.toHaveProperty("keyHash");
    expect(contracts.apiRegistry.get(contracts.DeviceRecord)).toBeUndefined();
  });

  it("locks an idle session after the per-platform minutes", () => {
    expect(contracts.idleLockMinutes).toEqual({ macos: 30, web: 15, ios: 5, cli: 30 });
    expect(contracts.idleLockMinutes.ios).toBe(5);
  });

  it("asks for a fresh sign-in or unlock within 10 minutes before credential changes", () => {
    expect(contracts.REAUTH_WINDOW_MINUTES).toBe(10);
    const withoutAuthenticatedAt: Record<string, unknown> = { ...samples.Session };
    delete withoutAuthenticatedAt["authenticatedAt"];
    expect(contracts.Session.safeParse(withoutAuthenticatedAt).success).toBe(false);
  });

  it("keeps code host secret refs off the public view", () => {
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

describe("auth fields", () => {
  const passkey = samples.Owner.passkeys[0];

  it("names each passkey and records whether it syncs", () => {
    expect(contracts.Passkey.safeParse(passkey).error).toBeUndefined();
    expect(contracts.Passkey.safeParse({ ...passkey, name: "" }).success).toBe(false);
    expect(contracts.Passkey.safeParse({ ...passkey, name: "x".repeat(65) }).success).toBe(false);
    expect(contracts.Passkey.safeParse({ ...passkey, deviceType: "roaming" }).success).toBe(false);
    expect(contracts.Passkey.parse({ ...passkey, lastUsedAt: at }).lastUsedAt).toBe(at);
  });

  it("ties a notification to a device only when it is about one", () => {
    const withoutDevice: Record<string, unknown> = { ...samples.Notification };
    delete withoutDevice["deviceId"];
    expect(contracts.Notification.parse(withoutDevice).deviceId).toBeNull();
    expect(
      contracts.Notification.parse({ ...samples.Notification, deviceId: id(2) }).deviceId,
    ).toBe(id(2));
  });

  it("leaves a new device unconfirmed until its first sign-in completes", () => {
    expect(contracts.Device.parse({ ...samples.Device, confirmedAt: null }).confirmedAt).toBeNull();
  });
});

/** Top-level fields per entity, copied from docs/04 §2 (public views, see docs/04 §5). */
const DOC_04_FIELDS: Record<Exclude<EntityName, "RunEvent">, readonly string[]> = {
  Owner: [
    "id",
    "fullName",
    "preferredName",
    "email",
    "passkeys",
    "timezone",
    "workingHours",
    "updatePreference",
    "createdAt",
    "twoStepEnabled",
  ],
  Device: [
    "id",
    "name",
    "platform",
    "locale",
    "lastSeenAt",
    "revokedAt",
    "createdAt",
    "confirmedAt",
  ],
  Session: [
    "id",
    "deviceId",
    "createdAt",
    "lastActiveAt",
    "authenticatedAt",
    "expiresAt",
    "idleLockMinutes",
  ],
  SetupChecklist: ["workspaceId", "items"],
  CodeHostConnection: ["id", "kind", "baseUrl", "account", "scopes", "state"],
  WorkspaceCodeHostDefaults: [
    "workspaceId",
    "defaultHostId",
    "defaultOwner",
    "defaultVisibility",
    "defaultBranch",
  ],
  Workspace: ["id", "name", "color", "icon", "defaultPresetId", "archivedAt"],
  Project: [
    "id",
    "workspaceId",
    "key",
    "name",
    "color",
    "source",
    "repo",
    "context",
    "machines",
    "provisioning",
    "defaultAgents",
    "wipLimits",
    "budget",
    "state",
  ],
  WorkItem: [
    "id",
    "projectId",
    "key",
    "type",
    "title",
    "description",
    "acceptanceCriteria",
    "labels",
    "priority",
    "size",
    "parentId",
    "dependsOn",
    "column",
    "assignedProfileId",
    "branch",
    "prNumber",
    "flags",
    "cost",
  ],
  AgentProfile: [
    "id",
    "name",
    "role",
    "instructions",
    "skills",
    "providerChain",
    "allowedTools",
    "deniedCommands",
    "maxConcurrentRuns",
    "budget",
    "scope",
  ],
  ProviderAccount: ["id", "provider", "kind", "label", "state", "resetAt", "limits", "runnerId"],
  Runner: [
    "id",
    "name",
    "os",
    "homeFolder",
    "tools",
    "adapters",
    "maxConcurrency",
    "workspaces",
    "state",
    "lastHeartbeatAt",
  ],
  ProjectClone: ["projectId", "runnerId", "path", "headSha", "state", "lastSyncedAt"],
  ProvisioningRun: ["id", "projectId", "plan", "steps", "createdRepo"],
  AssistantConversation: ["id", "title", "context", "pinned", "createdAt"],
  AssistantMessage: [
    "id",
    "conversationId",
    "role",
    "content",
    "cards",
    "sources",
    "answeredBy",
    "usage",
    "createdAt",
  ],
  Run: [
    "id",
    "workItemId",
    "profileId",
    "providerAccountId",
    "runnerId",
    "adapter",
    "taskKey",
    "title",
    "branch",
    "folder",
    "stage",
    "state",
    "activity",
    "criteriaProgress",
    "startedAt",
    "endedAt",
    "durationMs",
    "usage",
    "handoffFrom",
    "checkpointSha",
    "pauseReason",
  ],
  Approval: [
    "id",
    "workItemId",
    "runId",
    "action",
    "context",
    "risk",
    "policyRuleId",
    "lockedAt",
    "state",
    "decidedBy",
    "decidedAt",
    "note",
    "expiresAt",
  ],
  PolicyRule: [
    "id",
    "scope",
    "action",
    "conditions",
    "mode",
    "requireReview",
    "perTaskUsd",
    "locked",
    "version",
    "createdBy",
    "createdAt",
  ],
  Setting: ["key", "scope", "value", "locked", "version"],
  Notification: [
    "id",
    "event",
    "severity",
    "title",
    "body",
    "workItemId",
    "deviceId",
    "threadKey",
    "actions",
    "readAt",
    "deliveries",
  ],
  Skill: ["id", "name", "description", "content", "scope", "targets", "version"],
  UsageRecord: ["runId", "providerAccountId", "at", "tokens", "costUsd", "exact"],
};

/** The object a field holds, through `nullable`, `optional`, `default` and arrays. */
const objectOf = (schema: z.ZodType): z.ZodObject => {
  let current: z.ZodType = schema;
  for (;;) {
    if (current instanceof z.ZodObject) return current;
    if (
      current instanceof z.ZodNullable ||
      current instanceof z.ZodOptional ||
      current instanceof z.ZodDefault
    ) {
      current = current.def.innerType as z.ZodType;
    } else if (current instanceof z.ZodArray) {
      current = current.element as z.ZodType;
    } else {
      throw new Error(`Not an object schema: ${current.def.type}`);
    }
  }
};

const shapeKeys = (schema: z.ZodType): string[] => Object.keys(objectOf(schema).shape);

/** Fields of the shapes docs/04 §2 nests inside an entity. */
const DOC_04_NESTED_FIELDS: readonly (readonly [string, z.ZodType, readonly string[]])[] = [
  [
    "Owner.passkeys[] (Passkey)",
    contracts.Passkey,
    [
      "id",
      "name",
      "publicKey",
      "counter",
      "transports",
      "deviceId",
      "deviceType",
      "backedUp",
      "createdAt",
      "lastUsedAt",
    ],
  ],
  [
    "Runner.tools[] (RunnerTool)",
    contracts.RunnerTool,
    ["name", "kind", "version", "signedIn", "status"],
  ],
  [
    "Project.repo",
    contracts.ProjectRepo,
    ["hostId", "fullName", "url", "defaultBranch", "visibility"],
  ],
  [
    "Project.context",
    contracts.ProjectContext,
    ["summary", "stack", "commands", "environments", "sensitivePaths", "rules"],
  ],
  [
    "Project.context.commands",
    contracts.ProjectContext.shape.commands,
    ["install", "build", "test", "lint", "run"],
  ],
  [
    "ProvisioningRun.steps[] (ProvisioningStep)",
    contracts.ProvisioningStep,
    ["id", "state", "error", "startedAt", "endedAt"],
  ],
  ["Notification.deliveries[] (Delivery)", contracts.Delivery, ["channel", "state", "at", "error"]],
  [
    "Run.usage (RunUsage)",
    contracts.RunUsage,
    ["inputTokens", "outputTokens", "cacheTokens", "costUsd", "exact", "capped"],
  ],
  [
    "UsageRecord.tokens (TokenUsage)",
    contracts.TokenUsage,
    ["inputTokens", "outputTokens", "cacheTokens"],
  ],
  [
    "OwnerRecord.totp",
    contracts.OwnerRecord.shape.totp,
    ["secretRef", "confirmedAt", "lastUsedStep"],
  ],
  ["OwnerRecord.recoveryCodes[]", contracts.OwnerRecord.shape.recoveryCodes, ["hash", "usedAt"]],
  ["Project.provisioning", contracts.Project.shape.provisioning, ["state", "lastRunId"]],
  ["Project.budget (Budget)", contracts.Budget, ["daily", "monthly"]],
  [
    "WorkItem.acceptanceCriteria[] (AcceptanceCriterion)",
    contracts.AcceptanceCriterion,
    ["id", "text", "evidence"],
  ],
  ["WorkItem.flags (WorkItemFlags)", contracts.WorkItemFlags, ["blocked", "needsYou", "failed"]],
  [
    "ProviderAccount.limits[] (LimitEstimate)",
    contracts.LimitEstimate,
    ["window", "limit", "unit", "confidence"],
  ],
  ["ProvisioningRun.plan[]", contracts.ProvisioningRun.shape.plan, ["id", "text"]],
  [
    "AssistantMessage.answeredBy (AnsweredBy)",
    contracts.AnsweredBy,
    ["providerAccountId", "model", "tier"],
  ],
  ["Approval.decidedBy (ApprovalDecider)", contracts.ApprovalDecider, ["deviceId", "channel"]],
  ["PolicyRule.scope (Scope)", contracts.Scope, ["level", "refId"]],
  [
    "PolicyRule.conditions (PolicyConditions, docs/07 §5)",
    contracts.PolicyConditions,
    [
      "branch",
      "paths",
      "labels",
      "diffLines",
      "filesChanged",
      "costUsd",
      "provider",
      "profile",
      "timeWindow",
      "risk",
    ],
  ],
  ["Notification.actions[] (NotificationAction)", contracts.NotificationAction, ["id", "labelKey"]],
  ["Skill.content", contracts.Skill.shape.content, ["markdown", "files"]],
  ["Skill.content.files[]", contracts.Skill.shape.content.shape.files, ["path", "content"]],
];

describe("canonical field names (docs/04 §2)", () => {
  it.each(Object.entries(DOC_04_FIELDS))("%s has exactly the documented fields", (name, fields) => {
    expect(shapeKeys(schemaOf(name as EntityName)).sort()).toEqual([...fields].sort());
  });

  it.each(DOC_04_NESTED_FIELDS)("%s has exactly the documented fields", (_name, schema, fields) => {
    expect(shapeKeys(schema).sort()).toEqual([...fields].sort());
  });

  it("gives every run event the documented envelope (runId, seq, type, payload, at)", () => {
    for (const option of contracts.RunEvent.options) {
      expect(Object.keys(option.shape).sort()).toEqual(["at", "payload", "runId", "seq", "type"]);
    }
  });

  it("keeps secrets on the server records only", () => {
    expect(Object.keys(contracts.OwnerRecord.shape)).toEqual(
      expect.arrayContaining(["passwordHash", "totp", "recoveryCodes"]),
    );
    expect(Object.keys(contracts.OwnerRecord.shape)).toEqual(
      expect.arrayContaining(["failedAttempts", "lockCount", "lockedUntil"]),
    );
    expect(Object.keys(contracts.SessionRecord.shape)).toEqual(
      expect.arrayContaining([
        "accessTokenHash",
        "refreshTokenHash",
        "previousRefreshTokenHash",
        "refreshedAt",
        "revokedAt",
      ]),
    );
    expect(Object.keys(contracts.DeviceRecord.shape)).toContain("keyHash");
    expect(Object.keys(contracts.ProviderAccountRecord.shape)).toContain("secretRef");
    expect(Object.keys(contracts.CodeHostConnectionRecord.shape)).toContain("secretRef");
    expect(Object.keys(contracts.ProviderAccount.shape)).not.toContain("secretRef");
    expect(Object.keys(contracts.CodeHostConnection.shape)).not.toContain("secretRef");
  });
});
