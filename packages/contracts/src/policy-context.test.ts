import { describe, expect, it } from "vitest";

import {
  ActionContext,
  PolicyRule,
  PolicyRuleDraft,
  PolicyRuleSet,
  StrictPolicyRule,
  PolicyChange,
  ScopeChain,
  ValidationMessage,
  normaliseRepoPath,
} from "./index.js";

const W = "00000000-0000-4000-8000-000000000001";
const P = "00000000-0000-4000-8000-000000000002";
const A = "00000000-0000-4000-8000-000000000003";
const I = "00000000-0000-4000-8000-000000000004";
const R = "00000000-0000-4000-8000-000000000005";

describe("ScopeChain (docs/07 §2)", () => {
  it("accepts a full chain and an empty one", () => {
    expect(
      ScopeChain.parse({
        workspaceId: W,
        projectId: P,
        agentProfileId: A,
        workItemId: I,
        runId: R,
      }),
    ).toEqual({ workspaceId: W, projectId: P, agentProfileId: A, workItemId: I, runId: R });
    expect(ScopeChain.parse({})).toEqual({
      workspaceId: null,
      projectId: null,
      agentProfileId: null,
      workItemId: null,
      runId: null,
    });
  });

  it.each([
    [{ projectId: P }, "workspaceId"],
    [{ workspaceId: W, workItemId: I }, "projectId"],
    [{ workspaceId: W, projectId: P, agentProfileId: A, runId: R }, "workItemId"],
    [{ workspaceId: W, projectId: P, workItemId: I, runId: R }, "agentProfileId"],
  ])("refuses a skipped level (%j needs %s)", (chain, missing) => {
    const issues = ScopeChain.safeParse(chain).error?.issues ?? [];
    expect(issues).toContainEqual(
      expect.objectContaining({ path: [missing], message: ValidationMessage.scopeChain }),
    );
  });

  it("refuses unknown fields, so a misspelt id is never silently dropped", () => {
    expect(ScopeChain.safeParse({ workspace: W }).success).toBe(false);
  });
});

describe("ActionContext (docs/07 §6)", () => {
  const minimal = { scope: {}, now: "2026-11-09T10:00:00Z", timeZone: "Asia/Dubai" };

  it("needs the time and time zone, and leaves every fact unknown by default", () => {
    expect(ActionContext.parse(minimal)).toMatchObject({
      branch: null,
      isDefaultBranch: null,
      paths: null,
      labels: null,
      diffLines: null,
      risk: null,
    });
    expect(ActionContext.safeParse({ scope: {} }).success).toBe(false);
  });

  it("refuses unknown fields and bad facts", () => {
    expect(ActionContext.safeParse({ ...minimal, branchName: "main" }).success).toBe(false);
    expect(ActionContext.safeParse({ ...minimal, diffLines: -1 }).success).toBe(false);
    expect(ActionContext.safeParse({ ...minimal, timeZone: "+04:00" }).success).toBe(false);
  });
});

describe("PolicyChange", () => {
  it("is a set or a remove, proposed by the owner, the Assistant or an agent", () => {
    expect(PolicyChange.safeParse({ kind: "remove", proposedBy: "agent", ruleId: W }).success).toBe(
      true,
    );
    expect(
      PolicyChange.safeParse({ kind: "remove", proposedBy: "manager", ruleId: W }).success,
    ).toBe(false);
    expect(PolicyChange.safeParse({ kind: "rename", proposedBy: "owner" }).success).toBe(false);
  });
});

describe("repository paths in ActionContext (review fix)", () => {
  const minimal = { scope: {}, now: "2026-11-09T10:00:00Z", timeZone: "Asia/Dubai" };

  it.each([
    ["./infra/main.tf", "infra/main.tf"],
    ["infra//main.tf", "infra/main.tf"],
    ["src/../infra/main.tf", "infra/main.tf"],
    ["infra\\main.tf", "infra/main.tf"],
    ["infra/./main.tf", "infra/main.tf"],
  ])("normalises %s to %s", (path, normalised) => {
    expect(normaliseRepoPath(path)).toBe(normalised);
    expect(ActionContext.safeParse({ ...minimal, paths: [path] }).success).toBe(true);
  });

  it.each([
    "/etc/passwd",
    "\\\\server\\share",
    "C:/repo/a",
    "./C:relative",
    "src/../C:/repo/a",
    "../outside",
    "a/../../b",
    ".",
    "./",
  ])("refuses %s: absolute, escaping the repository, or no file at all", (path) => {
    expect(normaliseRepoPath(path)).toBeNull();
    const issues = ActionContext.safeParse({ ...minimal, paths: [path] }).error?.issues ?? [];
    expect(issues).toContainEqual(
      expect.objectContaining({ path: ["paths", 0], message: ValidationMessage.repoPath }),
    );
  });
});

describe("policy schemas refuse unknown keys (PR #36 R1)", () => {
  const base = () => ({
    id: W,
    scope: { level: "project", refId: P },
    action: "shell.exec",
    conditions: {},
    mode: "auto",
    locked: false,
    version: 1,
    createdBy: "user",
    createdAt: "2026-11-09T10:00:00Z",
  });

  it("the engine's rule schema refuses a misspelt condition, rule, scope or time-window field", () => {
    const rule = base();
    expect(StrictPolicyRule.safeParse(rule).success).toBe(true);
    for (const broken of [
      { ...rule, conditions: { branches: ["main"] } },
      { ...rule, lockd: true },
      { ...rule, scope: { ...rule.scope, extra: 1 } },
      {
        ...rule,
        conditions: { timeWindow: { days: [1], start: "09:00", end: "10:00", tz: "UTC" } },
      },
    ]) {
      expect(StrictPolicyRule.safeParse(broken).success, JSON.stringify(broken)).toBe(false);
      expect(PolicyRuleSet.safeParse([broken]).success).toBe(false);
      const draft = Object.fromEntries(
        Object.entries(broken).filter(
          ([key]) => !["createdBy", "createdAt", "version"].includes(key),
        ),
      );
      expect(PolicyRuleDraft.safeParse(draft).success).toBe(false);
    }
  });

  it("keeps the published PolicyRule open for older API clients", () => {
    expect(PolicyRule.safeParse({ ...base(), lockd: true }).success).toBe(true);
  });

  it.each(["infra/\nmain.tf", "a\u0000b", "a\tb", "a\u007Fb"])(
    "refuses a path with a control character (%j) (R3)",
    (path) => {
      expect(
        ActionContext.safeParse({
          scope: {},
          now: "2026-11-09T10:00:00Z",
          timeZone: "Asia/Dubai",
          paths: [path],
        }).success,
      ).toBe(false);
    },
  );
});
