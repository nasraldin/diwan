import { describe, expect, it } from "vitest";

import * as contracts from "./index.js";
import { sampleIds, samples } from "./fixtures.test-helper.js";

const { id } = sampleIds;

const without = (sample: object, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(Object.entries(sample).filter(([key]) => !keys.includes(key)));

describe("timestamps", () => {
  it.each(["2026-11-07T07:13:00Z", "2026-11-07T07:13:00.000Z", "2026-11-07T11:13:00.25+04:00"])(
    "accepts %s, including what JSON.stringify(new Date()) writes",
    (value) => {
      expect(contracts.Timestamp.safeParse(value).success).toBe(true);
    },
  );

  it("accepts a real JavaScript date string", () => {
    expect(contracts.Timestamp.safeParse(new Date().toISOString()).success).toBe(true);
  });
});

describe("links", () => {
  it.each(["javascript:alert(1)", "file:///etc/passwd", "ftp://example.com", "data:text/html,hi"])(
    "refuses %s",
    (url) => {
      expect(contracts.HttpUrl.safeParse(url).success).toBe(false);
      expect(
        contracts.ProjectRepo.safeParse({ ...samples.Project.repo, url }).success,
        "ProjectRepo.url",
      ).toBe(false);
      expect(
        contracts.CodeHostConnection.safeParse({ ...samples.CodeHostConnection, baseUrl: url })
          .success,
        "CodeHostConnection.baseUrl",
      ).toBe(false);
    },
  );

  it("accepts https and http", () => {
    expect(contracts.HttpUrl.safeParse("https://gitlab.example.com").success).toBe(true);
    expect(contracts.HttpUrl.safeParse("http://localhost:8080").success).toBe(true);
  });

  it("types assistant sources instead of taking free text", () => {
    const parse = (source: unknown) => contracts.AssistantSource.safeParse(source).success;
    expect(parse({ kind: "workItem", title: "AJR-142", refId: id(11) })).toBe(true);
    expect(
      parse({ kind: "file", title: "refunds.ts", projectId: id(10), path: "src/refunds.ts" }),
    ).toBe(true);
    expect(parse({ kind: "web", title: "Docs", url: "https://docs.example.com" })).toBe(true);
    expect(parse({ kind: "web", title: "Bad", url: "javascript:alert(1)" })).toBe(false);
    expect(parse({ kind: "workItem", title: "No id" })).toBe(false);
  });
});

describe("shared catalogs cannot be changed by a caller", () => {
  it("returns a fresh default every time", () => {
    const first = contracts.defaultForAction("git.merge", { onDefaultBranch: true });
    first.mode = "auto";
    first.lockedAtGlobal = false;
    expect(contracts.defaultForAction("git.merge", { onDefaultBranch: true })).toEqual({
      mode: "ask",
      lockedAtGlobal: true,
    });
    const unknown = contracts.defaultForAction("not.in.the.catalog");
    unknown.mode = "auto";
    expect(contracts.UNKNOWN_ACTION_DEFAULT.mode).toBe("off");
    expect(contracts.defaultForAction("not.in.the.catalog").mode).toBe("off");
  });

  it("freezes every action entry and its default-branch override", () => {
    for (const entry of contracts.actionCatalog) {
      expect(Object.isFrozen(entry), entry.id).toBe(true);
      if (entry.onDefaultBranch !== undefined)
        expect(Object.isFrozen(entry.onDefaultBranch)).toBe(true);
    }
  });

  it("freezes notification severities", () => {
    expect(Object.isFrozen(contracts.notificationEventCatalog["security.finding"])).toBe(true);
  });

  it("refuses changes to the settings catalog", () => {
    const catalog = contracts.settingsCatalog as Map<string, contracts.SettingDefinition>;
    expect(() => catalog.set("x.y", contracts.quietHours)).toThrow(TypeError);
    expect(() => catalog.delete("notifications.quietHours")).toThrow(TypeError);
    expect(() => {
      catalog.clear();
    }).toThrow(TypeError);
    expect(catalog.size).toBe(5);
  });
});

describe("time zones", () => {
  it.each([
    "Asia/Dubai",
    "Asia/Kolkata",
    "Europe/London",
    "UTC",
    "Etc/GMT+4",
    "America/Argentina/Buenos_Aires",
  ])("accepts %s", (zone) => {
    expect(contracts.TimeZone.safeParse(zone).success).toBe(true);
  });

  it.each([
    "asia/dubai",
    "Asia/dubai",
    "ASIA/DUBAI",
    "Europe/LONDON",
    "+04:00",
    "utc",
    "GMT+4",
    "Mars/Olympus",
    "",
  ])("refuses %s", (zone) => {
    expect(contracts.TimeZone.safeParse(zone).success).toBe(false);
  });
});

describe("stored settings are checked against their definition", () => {
  const setting = (change: Record<string, unknown>) =>
    contracts.Setting.safeParse({ ...samples.Setting, ...change });

  it("accepts a valid value at an allowed scope", () => {
    expect(setting({}).success).toBe(true);
    expect(setting({ value: null }).success).toBe(true);
  });

  it("refuses an unknown key", () => {
    expect(setting({ key: "notifications.madeUp" }).error?.issues[0]?.message).toBe(
      contracts.ValidationMessage.settingUnknown,
    );
  });

  it("rejects timeout grants and high-risk remote approvals", () => {
    expect(setting({ key: "approvals.onTimeout", value: "auto" }).success).toBe(false);
    expect(setting({ key: "approvals.remoteChannels.maxRisk", value: "high" }).success).toBe(false);
    expect(contracts.ApprovalState.safeParse("auto_approved").success).toBe(false);
    expect(contracts.defaultForAction("git.merge").mode).toBe("ask");
  });

  it("refuses a value of the wrong type", () => {
    const result = setting({ key: "approvals.remoteChannels.maxRisk", value: "extreme" });
    expect(result.error?.issues.map((issue) => issue.message)).toContain(
      contracts.ValidationMessage.settingValue,
    );
  });

  it("refuses a scope the setting does not allow", () => {
    const result = setting({
      key: "approvals.remoteChannels.maxRisk",
      scope: { level: "project", refId: id(10) },
      value: "medium",
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      contracts.ValidationMessage.settingScope,
    ]);
  });
});

describe("notifications", () => {
  it("refuses a severity the event does not carry (docs/08 §3)", () => {
    const result = contracts.Notification.safeParse({ ...samples.Notification, severity: "info" });
    expect(result.error?.issues[0]?.message).toBe(contracts.ValidationMessage.severityForEvent);
  });

  it("accepts either severity of a two-severity event", () => {
    for (const severity of ["critical", "needs_you"]) {
      expect(
        contracts.Notification.safeParse({
          ...samples.Notification,
          event: "security.finding",
          severity,
        }).success,
      ).toBe(true);
    }
  });
});

describe("nullable fields", () => {
  it("may be left out on input and come back as null", () => {
    const parsed = contracts.Approval.parse(
      without(samples.Approval, ["decidedBy", "decidedAt", "note"]),
    );
    expect(parsed.decidedBy).toBeNull();
    expect(parsed.decidedAt).toBeNull();
    expect(parsed.note).toBeNull();
  });

  it("still refuses a missing required field", () => {
    expect(contracts.Approval.safeParse(without(samples.Approval, ["risk"])).success).toBe(false);
  });
});

describe("policy rule options from docs/07 §5", () => {
  it("keeps requireReview and perTaskUsd", () => {
    const rule = contracts.PolicyRule.parse({
      ...samples.PolicyRule,
      action: "files.write.sensitive",
      requireReview: ["security"],
      perTaskUsd: 5,
    });
    expect(rule.requireReview).toEqual(["security"]);
    expect(rule.perTaskUsd).toBe(5);
  });

  it("defaults to no review and no per-task limit", () => {
    const rule = contracts.PolicyRule.parse(samples.PolicyRule);
    expect(rule.requireReview).toEqual([]);
    expect(rule.perTaskUsd).toBeNull();
  });
});

describe("validation messages are i18n keys", () => {
  it.each([
    [contracts.ClockTime, "9:00", contracts.ValidationMessage.clockTime],
    [contracts.Duration, "soon", contracts.ValidationMessage.duration],
    [contracts.TimeZone, "+04:00", contracts.ValidationMessage.timeZone],
    [contracts.HttpUrl, "javascript:x", contracts.ValidationMessage.httpUrl],
    [contracts.ProjectKey, "a", contracts.ValidationMessage.projectKey],
    [contracts.WorkItemKey, "AJR", contracts.ValidationMessage.workItemKey],
  ] as const)("%#: custom checks report a key", (schema, value, key) => {
    expect(schema.safeParse(value).error?.issues[0]?.message).toBe(key);
  });

  it("every key lives under validation.", () => {
    for (const key of Object.values(contracts.ValidationMessage)) {
      expect(key).toMatch(/^validation\.[a-zA-Z0-9]+$/);
    }
  });
});

describe("shared shapes are defined once", () => {
  it("uses one weekly window for working hours and policy time windows", () => {
    expect(contracts.WorkingHours).toBe(contracts.WeeklyWindow);
    expect(contracts.TimeWindow).toBe(contracts.WeeklyWindow);
  });

  it("uses RunUsageDelta for the usage run event, with the fields of RunUsage", () => {
    expect(contracts.RunEventUsage.shape.payload).toBe(contracts.RunUsageDelta);
    expect(
      Object.keys(contracts.RunUsage.shape)
        .filter((key) => key !== "capped")
        .sort(),
    ).toEqual(Object.keys(contracts.RunUsageDelta.shape).sort());
  });
});
