import {
  ActionId,
  type AutonomyMode,
  MODE_STRICTNESS,
  type Risk,
  type ScopeLevel,
  type WeeklyWindow,
  actionCatalog,
} from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { MAX_UNSURE_RULES, SCOPE_LEVELS, decide } from "./decide.js";
import {
  OTHER_PROJECT,
  PROJECT,
  fullContext,
  projectContext,
  rule,
} from "./fixtures.test-helper.js";

/**
 * docs/07 §4, one row per catalogued action: default mode, locked at Global, risk, typed
 * confirmation. `git.merge` is its non-default-branch row; the default-branch row is tested
 * on its own. Every id in ActionId must have a row here, so a new action fails until it is added.
 */
const CATALOG: Record<ActionId, [AutonomyMode, boolean, Risk, boolean]> = {
  "agent.run.start": ["auto", false, "low", false],
  "agent.run.resume_after_limit": ["notify", false, "low", false],
  "provider.fallback": ["notify", false, "low", false],
  "provider.use_paid_api": ["ask", false, "medium", false],
  "budget.exceed": ["ask", false, "medium", false],
  "plan.apply": ["ask", false, "medium", false],
  "shell.exec": ["ask", false, "medium", false],
  "shell.network": ["ask", false, "medium", false],
  "deps.add": ["ask", false, "medium", false],
  "files.write.sensitive": ["ask", false, "high", false],
  "files.delete": ["notify", false, "medium", false],
  "git.push": ["auto", false, "low", false],
  "ci.run": ["auto", false, "low", false],
  "git.force_push": ["off", true, "high", false],
  "git.pr.open": ["notify", false, "low", false],
  "git.merge": ["notify", false, "medium", false],
  "deploy.staging": ["notify", false, "medium", false],
  "deploy.production": ["ask", true, "high", false],
  "secrets.read": ["off", true, "high", false],
  "policy.change": ["ask", true, "high", false],
  "task.create": ["notify", false, "low", false],
  "project.create": ["ask", false, "medium", false],
  "repo.create": ["ask", false, "medium", false],
  "repo.protect": ["auto", false, "low", false],
  "repo.settings.change": ["ask", false, "medium", false],
  "repo.delete": ["ask", true, "high", true],
  "assistant.act": ["ask", false, "low", false],
  "assistant.run_command": ["ask", false, "medium", false],
  "language.change": ["ask", true, "high", false],
};

/** Actions whose mode can never go below Ask (docs/07 §4, P4). */
const FLOORED = new Set<ActionId>(["policy.change", "language.change"]);

const ACTIONS = ActionId.options;
const nonDefaultBranch = { isDefaultBranch: false, branch: "feature/x" };

describe("the catalog table in this test", () => {
  it("has exactly one row per catalogued action", () => {
    expect(Object.keys(CATALOG).sort()).toEqual([...ACTIONS].sort());
    expect(actionCatalog.map((entry) => entry.id).sort()).toEqual([...ACTIONS].sort());
  });
});

describe.each(ACTIONS)("%s", (action) => {
  const [mode, locked, risk, typed] = CATALOG[action];

  it(`defaults to ${mode}${locked ? ", locked at Global" : ""}, ${risk} risk`, () => {
    const decision = decide(action, fullContext(nonDefaultBranch), []);
    expect(decision).toMatchObject({
      action,
      mode,
      risk,
      ruleId: null,
      scope: { level: "global", refId: null },
      requiresTypedConfirmation: typed,
      refusal: null,
      requireReview: [],
      perTaskUsd: null,
    });
    expect(decision.lock).toEqual(
      locked
        ? {
            scope: { level: "global", refId: null },
            source: "catalog",
            ruleId: null,
            lockedAt: null,
            lockedOn: null,
          }
        : null,
    );
    expect(decision.chain.map((row) => row.scope.level)).toEqual(SCOPE_LEVELS);
    expect(decision.chain[0]).toMatchObject({ mode, locked, source: "catalog" });
  });

  const looser: AutonomyMode = "auto";
  it(`a project rule set to ${looser} ${locked ? "is ignored under the Global lock" : "wins"}`, () => {
    const projectRule = rule(action, "project", looser);
    const decision = decide(action, fullContext(nonDefaultBranch), [projectRule]);
    if (locked) {
      expect(decision.mode).toBe(mode);
      // Below Ask, a floored action's rule is ignored for the floor before the lock counts.
      expect(decision.chain.find((row) => row.scope.level === "project")?.status).toBe(
        FLOORED.has(action) ? "ignoredFloor" : "ignoredLocked",
      );
    } else {
      expect(decision).toMatchObject({
        mode: looser,
        ruleId: projectRule["id"],
        scope: { level: "project", refId: PROJECT },
      });
    }
  });

  it(`a run rule set to off ${locked ? "is ignored under the Global lock" : "wins"}`, () => {
    const decision = decide(action, fullContext(nonDefaultBranch), [rule(action, "run", "off")]);
    expect(decision.mode).toBe(locked ? mode : "off");
  });

  it(`a Global rule you make to set auto ${FLOORED.has(action) ? "is ignored: Ask is the floor" : "applies, even over a catalog lock"}`, () => {
    const globalRule = rule(action, "global", "auto");
    const decision = decide(action, fullContext(nonDefaultBranch), [globalRule]);
    if (FLOORED.has(action)) {
      expect(decision.mode).toBe("ask");
      expect(decision.lock?.source).toBe("catalog");
      expect(decision.chain.map((row) => row.status)).toContain("ignoredFloor");
    } else {
      expect(decision).toMatchObject({ mode: "auto", ruleId: globalRule["id"], lock: null });
    }
  });

  it(`an "Always allow here" Global rule ${locked ? "can't loosen the catalog lock" : "applies"}`, () => {
    const allow = rule(action, "global", "auto", { createdBy: "approval:allowAlways" });
    const decision = decide(action, fullContext(nonDefaultBranch), [allow]);
    if (locked) {
      expect(decision.mode).toBe(mode);
      expect(decision.lock?.source).toBe("catalog");
      expect(decision.chain.map((row) => row.status)).toContain(
        FLOORED.has(action) ? "ignoredFloor" : "ignoredOwnerOnly",
      );
    } else {
      expect(decision.mode).toBe("auto");
    }
  });

  it("refuses to evaluate when a rule is broken, whatever the action", () => {
    const broken = { ...rule(action, "project", "auto"), mode: "sometimes" };
    expect(decide(action, fullContext(), [broken])).toMatchObject({
      mode: "off",
      refusal: { code: "invalid_policy" },
    });
  });
});

describe("git.merge into the default branch (docs/07 §4)", () => {
  it("is Ask, locked at Global, high risk", () => {
    expect(
      decide("git.merge", projectContext({ branch: "main", isDefaultBranch: true }), []),
    ).toMatchObject({ mode: "ask", risk: "high", lock: { source: "catalog" } });
  });

  it("uses the default-branch row when the context can't say", () => {
    expect(decide("git.merge", projectContext(), [])).toMatchObject({
      mode: "ask",
      lock: { scope: { level: "global" } },
    });
  });

  it("is Notify on another branch", () => {
    expect(decide("git.merge", projectContext(nonDefaultBranch), []).mode).toBe("notify");
  });
});

describe("scope precedence (docs/07 §2)", () => {
  const pairs = SCOPE_LEVELS.flatMap((upper, i) =>
    SCOPE_LEVELS.slice(i + 1).map((lower) => [upper, lower] as const),
  );

  it.each(pairs)(
    "%s vs %s: the more specific scope wins when nothing is locked",
    (upper, lower) => {
      const above = rule("shell.exec", upper, "off");
      const below = rule("shell.exec", lower, "auto");
      const decision = decide("shell.exec", fullContext(), [above, below]);
      expect(decision).toMatchObject({
        mode: "auto",
        ruleId: below["id"],
        scope: { level: lower },
      });
      const rows = new Map(decision.chain.map((row) => [row.scope.level, row.status]));
      expect(rows.get(upper)).toBe("overridden");
      expect(rows.get(lower)).toBe("effective");
    },
  );

  it.each(SCOPE_LEVELS)("a level missing from the context is left out (%s)", (level) => {
    if (level === "global") return;
    const decision = decide("shell.exec", { ...projectContext(), scope: {} }, [
      rule("shell.exec", level, "auto"),
    ]);
    expect(decision.mode).toBe("ask");
    expect(decision.chain.map((row) => row.scope.level)).toEqual(["global"]);
  });

  it("ignores rules of another project and of other actions", () => {
    const decision = decide("shell.exec", projectContext(), [
      rule("shell.exec", "project", "auto", { refId: OTHER_PROJECT }),
      rule("deps.add", "project", "auto"),
    ]);
    expect(decision.mode).toBe("ask");
  });

  it("shows a level with no value as none", () => {
    const decision = decide("shell.exec", projectContext(), [
      rule("shell.exec", "project", "auto"),
    ]);
    expect(decision.chain.map((row) => [row.scope.level, row.mode, row.status])).toEqual([
      ["global", "ask", "overridden"],
      ["workspace", null, "none"],
      ["project", "auto", "effective"],
    ]);
  });
});

describe("locks (docs/07 §2)", () => {
  const matrix = SCOPE_LEVELS.flatMap((lockLevel) =>
    SCOPE_LEVELS.map((otherLevel) => [lockLevel, otherLevel] as const),
  ).filter(([lockLevel, otherLevel]) => lockLevel !== otherLevel);

  it.each(matrix)("locked at %s, a rule at %s", (lockLevel, otherLevel) => {
    const locking = rule("deps.add", lockLevel, "ask", { locked: true });
    const other = rule("deps.add", otherLevel, "auto");
    const decision = decide("deps.add", fullContext(), [locking, other]);
    const lockIndex = SCOPE_LEVELS.indexOf(lockLevel);
    const otherIndex = SCOPE_LEVELS.indexOf(otherLevel);
    // Whether below or above the lock, the locked value is in force.
    expect(decision).toMatchObject({
      mode: "ask",
      ruleId: locking["id"],
      scope: { level: lockLevel },
      lock: { scope: { level: lockLevel }, source: "rule", ruleId: locking["id"] },
    });
    const status = decision.chain.find((row) => row.scope.level === otherLevel)?.status;
    expect(status).toBe(otherIndex > lockIndex ? "ignoredLocked" : "overridden");
  });

  it.each(SCOPE_LEVELS)("a stricter rule below a lock at %s can't change it either", (level) => {
    if (level === "run") return;
    const decision = decide("deps.add", fullContext(), [
      rule("deps.add", level, "auto", { locked: true }),
      rule("deps.add", "run", "off"),
    ]);
    expect(decision.mode).toBe("auto");
  });

  it("the most general lock wins over a lock below it", () => {
    const decision = decide("deps.add", fullContext(), [
      rule("deps.add", "workspace", "notify", { locked: true }),
      rule("deps.add", "project", "off", { locked: true }),
    ]);
    expect(decision).toMatchObject({ mode: "notify", lock: { scope: { level: "workspace" } } });
  });

  it("at one level, a locked rule beats a stricter unlocked one", () => {
    const decision = decide("deps.add", fullContext(), [
      rule("deps.add", "project", "notify", { locked: true }),
      rule("deps.add", "project", "off"),
    ]);
    expect(decision.mode).toBe("notify");
  });

  it("records when and in which time zone date you locked it", () => {
    const decision = decide("git.merge", projectContext({ isDefaultBranch: true }), [
      rule("git.merge", "global", "ask", { locked: true, createdAt: "2026-10-28T21:30:00Z" }),
    ]);
    expect(decision.lock).toMatchObject({
      source: "rule",
      lockedAt: "2026-10-28T21:30:00Z",
      lockedOn: "2026-10-29", // 01:30 the next day in Asia/Dubai
    });
  });

  it("a Global rule you make without a lock unlocks a catalog lock", () => {
    const decision = decide("git.force_push", projectContext(), [
      rule("git.force_push", "global", "ask"),
      rule("git.force_push", "project", "notify"),
    ]);
    expect(decision).toMatchObject({ mode: "notify", lock: null });
  });

  it("a stricter rule from an approval keeps the catalog lock", () => {
    const decision = decide("deploy.production", projectContext(), [
      rule("deploy.production", "global", "off", { createdBy: "approval:allowAlways" }),
      rule("deploy.production", "project", "auto"),
    ]);
    expect(decision).toMatchObject({ mode: "off", lock: { source: "catalog" } });
  });

  it("a floored action stays locked at Global even if the Global rule is unlocked", () => {
    const decision = decide("policy.change", projectContext(), [
      rule("policy.change", "global", "off"),
      rule("policy.change", "project", "ask"),
    ]);
    expect(decision).toMatchObject({ mode: "off", lock: { scope: { level: "global" } } });
  });
});

describe("rules at one level", () => {
  it("the strictest matching rule wins", () => {
    const decision = decide("git.pr.open", projectContext(), [
      rule("git.pr.open", "project", "auto"),
      rule("git.pr.open", "project", "ask"),
      rule("git.pr.open", "project", "notify"),
    ]);
    expect(decision.mode).toBe("ask");
  });

  it("breaks a tie by the lowest rule id, whatever the order", () => {
    const a = rule("git.pr.open", "project", "ask", {
      id: "00000000-0000-4000-8000-00000000000a",
      requireReview: ["security"],
    });
    const b = rule("git.pr.open", "project", "ask", { id: "00000000-0000-4000-8000-00000000000b" });
    expect(decide("git.pr.open", projectContext(), [b, a]).ruleId).toBe(a["id"]);
    expect(decide("git.pr.open", projectContext(), [a, b]).ruleId).toBe(a["id"]);
  });

  it("carries the winning rule's review roles and per-task limit", () => {
    const decision = decide("budget.exceed", projectContext(), [
      rule("budget.exceed", "project", "ask", { requireReview: ["security"], perTaskUsd: 5 }),
    ]);
    expect(decision).toMatchObject({ requireReview: ["security"], perTaskUsd: 5 });
  });
});

describe("conditions (docs/07 §5)", () => {
  const merge = (conditions: object, facts: object, mode: AutonomyMode = "auto"): AutonomyMode =>
    decide("git.merge", projectContext({ isDefaultBranch: false, ...facts }), [
      rule("git.merge", "project", mode, { conditions }),
    ]).mode;

  it.each([
    [{ branch: "release/*" }, { branch: "release/1.2" }, "auto"],
    [{ branch: "release/*" }, { branch: "feature/x" }, "notify"],
    [{ labels: ["docs"] }, { labels: ["docs", "ui"] }, "auto"],
    [{ labels: ["docs", "ui"] }, { labels: ["docs"] }, "notify"],
    [{ diffLines: "<50" }, { diffLines: 49 }, "auto"],
    [{ diffLines: "<50" }, { diffLines: 50 }, "notify"],
    [{ diffLines: "<=50" }, { diffLines: 50 }, "auto"],
    [{ filesChanged: ">3" }, { filesChanged: 4 }, "auto"],
    [{ filesChanged: ">=3" }, { filesChanged: 2 }, "notify"],
    [{ costUsd: "=2" }, { costUsd: 2 }, "auto"],
    [{ costUsd: "2.5" }, { costUsd: 2.5 }, "auto"],
    [{ provider: "codex" }, { provider: "codex" }, "auto"],
    [{ provider: "codex" }, { provider: "claude-code" }, "notify"],
    [{ profile: "builder" }, { profile: "builder" }, "auto"],
    [{ paths: ["docs/**"] }, { paths: ["docs/a.md", "docs/b/c.md"] }, "auto"],
    [{ paths: ["docs/**"] }, { paths: ["src/a.ts"] }, "notify"],
    [{ paths: ["docs/**"] }, { paths: [] }, "notify"],
    [{ risk: "medium" }, {}, "auto"],
    [{ risk: "high" }, { risk: "high" }, "auto"],
    [{ risk: "low" }, {}, "notify"],
    [{ labels: ["docs"], diffLines: "<50" }, { labels: ["docs"], diffLines: 10 }, "auto"],
    [{ labels: ["docs"], diffLines: "<50" }, { labels: ["docs"], diffLines: 90 }, "notify"],
  ] as const)("%j with %j → %s", (conditions, facts, expected) => {
    expect(merge(conditions, facts)).toBe(expected);
  });

  describe("time windows, read in the owner's time zone", () => {
    // 2026-11-09 is a Monday. Asia/Dubai is UTC+4.
    const at = (
      now: string,
      window:
        | Readonly<WeeklyWindow>
        | { readonly days: readonly number[]; readonly start: string; readonly end: string },
    ): AutonomyMode =>
      decide("deps.add", projectContext({ now }), [
        rule("deps.add", "project", "auto", {
          conditions: { timeWindow: { ...window, days: [...window.days] } },
        }),
      ]).mode;
    const workHours = { days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00" };
    const overnight = { days: [1], start: "22:00", end: "06:00" };

    it.each([
      ["2026-11-09T05:00:00Z", workHours, "auto"], // Mon 09:00 local
      ["2026-11-09T04:59:00Z", workHours, "ask"], // Mon 08:59 local
      ["2026-11-09T14:00:00Z", workHours, "ask"], // Mon 18:00 local, end is exclusive
      ["2026-11-08T06:00:00Z", workHours, "ask"], // Sun 10:00 local
      ["2026-11-09T19:00:00Z", overnight, "auto"], // Mon 23:00 local
      ["2026-11-10T01:00:00Z", overnight, "auto"], // Tue 05:00 local, Monday's window
      ["2026-11-10T19:00:00Z", overnight, "ask"], // Tue 23:00 local
      ["2026-11-09T02:00:00Z", { days: [1], start: "00:00", end: "00:00" }, "auto"], // all Monday
    ] as const)("%s in %j → %s", (now, window, expected) => {
      expect(at(now, window)).toBe(expected);
    });
  });

  describe("unknown facts never loosen a decision", () => {
    it("a loosening rule that needs a missing fact doesn't apply", () => {
      expect(merge({ diffLines: "<50" }, {})).toBe("notify");
    });

    it("a tightening rule that needs a missing fact applies, and says so", () => {
      const decision = decide("git.merge", projectContext({ isDefaultBranch: false }), [
        rule("git.merge", "project", "ask", { conditions: { labels: ["security"] } }),
      ]);
      expect(decision.mode).toBe("ask");
      expect(decision.chain.find((row) => row.scope.level === "project")?.assumed).toEqual([
        "labels",
      ]);
    });

    it("paths that only partly match count as unknown", () => {
      const facts = { paths: ["infra/main.tf", "src/a.ts"] };
      expect(merge({ paths: ["infra/**"] }, facts, "ask")).toBe("ask");
      expect(merge({ paths: ["src/**"] }, facts, "auto")).toBe("notify");
    });

    it("an unsure tightening rule still loses to a lock above it", () => {
      const decision = decide("deps.add", projectContext(), [
        rule("deps.add", "workspace", "notify", { locked: true }),
        rule("deps.add", "project", "off", { conditions: { costUsd: ">1" } }),
      ]);
      expect(decision.mode).toBe("notify");
    });

    it("an unsure tightening rule doesn't apply when the result is already as strict", () => {
      const decision = decide("deps.add", projectContext(), [
        rule("deps.add", "project", "ask", { conditions: { costUsd: ">1" } }),
      ]);
      expect(decision).toMatchObject({ mode: "ask", ruleId: null });
    });

    it("a fact that rules the rule out wins over a missing one", () => {
      expect(merge({ branch: "release/*", diffLines: "<50" }, { branch: "main" }, "ask")).toBe(
        "notify",
      );
    });
  });
});

describe("risk (docs/07 §7)", () => {
  it.each([
    ["git.push", "high", "high"],
    ["git.push", "medium", "medium"],
    ["secrets.read", "low", "high"],
    ["shell.exec", null, "medium"],
  ] as const)("%s with context risk %s is %s: raised, never lowered", (action, given, expected) => {
    expect(decide(action, projectContext({ risk: given }), []).risk).toBe(expected);
  });
});

describe("fails closed (docs/07 §6)", () => {
  it.each([
    ["cloud.bill.pay", "cloud.bill.pay"],
    ["", ""],
    [42, "42"],
    [null, "null"],
    [undefined, "undefined"],
    [{ id: "git.push" }, "object"],
    [["git.push"], "object"],
  ])("refuses an unknown action (%j)", (action, shown) => {
    expect(decide(action, projectContext(), [])).toEqual({
      action: shown,
      mode: "off",
      risk: "high",
      ruleId: null,
      scope: { level: "global", refId: null },
      lock: null,
      requireReview: [],
      perTaskUsd: null,
      requiresTypedConfirmation: false,
      chain: [],
      refusal: {
        code: "unknown_action",
        messageKey: "policy.refusal.unknownAction",
        params: { action: shown },
        issues: [],
      },
    });
  });

  it.each([
    [
      "no time",
      { scope: {}, timeZone: "Asia/Dubai" },
      "context.now",
      "validation.issue.invalid_type",
    ],
    [
      "an offset for a time zone",
      { ...projectContext(), timeZone: "+04:00" },
      "context.timeZone",
      "validation.timeZone",
    ],
    [
      "a skipped level",
      { ...projectContext(), scope: { projectId: PROJECT } },
      "context.scope.workspaceId",
      "validation.scopeChain",
    ],
    [
      "a misspelt fact",
      { ...projectContext(), branchName: "main" },
      "context",
      "validation.issue.unrecognized_keys",
    ],
    ["nothing", undefined, "context", "validation.issue.invalid_type"],
  ])("refuses a context with %s", (_, context, path, messageKey) => {
    const decision = decide("git.push", context, []);
    expect(decision).toMatchObject({
      action: "git.push",
      mode: "off",
      risk: "low",
      refusal: { code: "invalid_context", messageKey: "policy.refusal.invalidContext" },
    });
    expect(decision.refusal?.issues).toContainEqual({ path, messageKey });
  });

  it.each([
    ["not a list", { rules: [] }, "rules", "validation.issue.invalid_type"],
    [
      "an unknown action",
      [{ ...rule("git.push", "global", "auto"), action: "git.yolo" }],
      "rules[0].action",
      "validation.issue.invalid_value",
    ],
    [
      "a Global rule with a target",
      [{ ...rule("git.push", "global", "auto"), scope: { level: "global", refId: PROJECT } }],
      "rules[0].scope.refId",
      "validation.scopeRefId",
    ],
    [
      "two rules with one id",
      [
        rule("git.push", "global", "auto", { id: "00000000-0000-4000-8000-000000000999" }),
        rule("git.push", "project", "auto", { id: "00000000-0000-4000-8000-000000000999" }),
      ],
      "rules[1].id",
      "validation.ruleIdsUnique",
    ],
  ])("refuses a policy with %s", (_, rules, path, messageKey) => {
    const decision = decide("git.push", projectContext(), rules);
    expect(decision).toMatchObject({
      mode: "off",
      refusal: { code: "invalid_policy", messageKey: "policy.refusal.invalidPolicy" },
    });
    expect(decision.refusal?.issues).toContainEqual({ path, messageKey });
  });
});

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("purity", () => {
  const rules = () => [
    rule("git.merge", "workspace", "ask", { conditions: { labels: ["security"] } }),
    rule("git.merge", "project", "auto", { conditions: { diffLines: "<50" } }),
    rule("git.merge", "run", "notify", { locked: true }),
  ];

  it("gives the same answer for the same input, whatever the rule order", () => {
    const [a, b, c] = rules();
    const context = fullContext({ isDefaultBranch: false, diffLines: 10 });
    const first = decide("git.merge", context, [a, b, c]);
    expect(decide("git.merge", context, [c, a, b])).toEqual(first);
    expect(decide("git.merge", clone(context), [b, c, a])).toEqual(first);
  });

  it("never changes its input", () => {
    const input = rules();
    const context = fullContext({ isDefaultBranch: false });
    const frozen = clone({ input, context });
    decide("git.merge", context, input);
    expect({ input, context }).toEqual(frozen);
  });

  it("depends on the time it is given, not the clock", () => {
    const window = { days: [1], start: "09:00", end: "10:00" };
    const decideAt = (now: string) =>
      decide("deps.add", projectContext({ now }), [
        rule("deps.add", "project", "auto", {
          conditions: { timeWindow: { ...window, days: [...window.days] } },
        }),
      ]).mode;
    expect(decideAt("2026-11-09T05:30:00Z")).toBe("auto");
    expect(decideAt("2026-11-16T05:30:00Z")).toBe("auto");
    expect(decideAt("2026-11-09T07:30:00Z")).toBe("ask");
  });

  it("returns plain data", () => {
    const decision = decide("git.merge", projectContext(), rules());
    expect(JSON.parse(JSON.stringify(decision))).toEqual(decision);
  });
});

describe("scope levels", () => {
  it("are the contracts' levels, most general first", () => {
    const levels: readonly ScopeLevel[] = SCOPE_LEVELS;
    expect(levels).toEqual(["global", "workspace", "project", "agentProfile", "workItem", "run"]);
  });
});

describe("review fixes (PR #36)", () => {
  describe("R1: unknown keys make the policy unreadable, never broader", () => {
    it.each([
      ["an unknown condition", { conditions: { branches: ["feature/*"] } }],
      ["an unknown rule field", { lockd: true }],
      ["an unknown scope field", { scope: { level: "project", refId: PROJECT, extra: 1 } }],
      [
        "an unknown time-window field",
        { conditions: { timeWindow: { days: [1], start: "09:00", end: "10:00", tz: "UTC" } } },
      ],
    ])("refuses %s", (_, extra) => {
      const malformed = { ...rule("shell.exec", "project", "auto"), ...extra };
      const decision = decide("shell.exec", projectContext({ branch: "main" }), [malformed]);
      expect({ mode: decision.mode, refusal: decision.refusal?.code }).toEqual({
        mode: "off",
        refusal: "invalid_policy",
      });
    });
  });

  describe("R2: unknown facts are never looser than any value they could have", () => {
    it("an unsure Notify below can't weaken an unsure Off above", () => {
      const workspace = rule("git.push", "workspace", "off", { conditions: { branch: "main" } });
      const project = rule("git.push", "project", "notify", { conditions: { branch: "dev" } });
      expect(
        decide("git.push", projectContext({ branch: "main" }), [workspace, project]).mode,
      ).toBe("off");
      expect(decide("git.push", projectContext(), [workspace]).mode).toBe("off");
      expect(decide("git.push", projectContext(), [workspace, project]).mode).toBe("off");
    });

    // A small seeded generator, so the property test is the same on every run.
    const random = (seed: number) => () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const MODES: AutonomyMode[] = ["off", "ask", "notify", "auto"];
    const BRANCHES = ["main", "dev", "feature/*", "release/*"];
    const LABELS = ["docs", "security"];
    const VALUES = {
      branch: ["main", "dev", "feature/a", "release/1", "other"],
      labels: [[], ["docs"], ["security"], ["docs", "security"]],
    };

    // Budget: 60 seeded policies × 11 decisions = 660 calls; about 30 ms locally. Rules sit
    // on three adjacent levels with few branch patterns, so unsure rules overlap and conflict
    // often (each round is a real test, not a no-op). The failure message is built only on failure.
    const LEVELS: readonly ScopeLevel[] = ["workspace", "project", "workItem"];
    it("holds for 60 seeded random policies, omitting branch or labels", () => {
      const next = random(401);
      const choose = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
      let conflicting = 0;
      for (let round = 0; round < 60; round += 1) {
        const rules = Array.from({ length: 2 + Math.floor(next() * 5) }, () => {
          const conditions: Record<string, unknown> = {};
          if (next() < 0.8) conditions["branch"] = choose(BRANCHES);
          if (next() < 0.4) conditions["labels"] = [choose(LABELS)];
          return rule("git.push", choose(LEVELS), choose(MODES), {
            locked: next() < 0.25,
            conditions,
          });
        });
        for (const fact of ["branch", "labels"] as const) {
          const other =
            fact === "branch"
              ? { labels: choose(VALUES.labels) }
              : { branch: choose(VALUES.branch) };
          const unknown = decide("git.push", fullContext(other), rules).mode;
          const knownModes = new Set<AutonomyMode>();
          for (const value of VALUES[fact]) {
            const known = decide("git.push", fullContext({ ...other, [fact]: value }), rules).mode;
            knownModes.add(known);
            if (MODE_STRICTNESS[unknown] < MODE_STRICTNESS[known]) {
              expect.fail(
                `${fact}=${JSON.stringify(value)}: ${known}, but with ${fact} unknown: ${unknown}\n${JSON.stringify(rules)}`,
              );
            }
          }
          if (knownModes.size > 1) conflicting += 1;
        }
      }
      // The fact changes the answer in many rounds, so the property is exercised.
      expect(conflicting).toBeGreaterThan(40);
    });

    it("refuses when too many rules hang on unknown facts to check every case", () => {
      const rules = Array.from({ length: MAX_UNSURE_RULES + 1 }, (_, index) =>
        rule("shell.exec", "project", "auto", {
          conditions: { diffLines: `<${String(index + 1)}` },
        }),
      );
      expect(decide("shell.exec", projectContext(), rules)).toMatchObject({
        mode: "off",
        refusal: { code: "undecidable", messageKey: "policy.refusal.undecidable" },
      });
    });
  });
});

describe("refusals keep the effective risk (PR #36 R6)", () => {
  it("an undecidable decision keeps a risk the context raised", () => {
    const rules = Array.from({ length: MAX_UNSURE_RULES + 1 }, (_, index) =>
      rule("shell.exec", "project", "auto", { conditions: { diffLines: `<${String(index + 1)}` } }),
    );
    expect(decide("shell.exec", projectContext({ risk: "high" }), rules)).toMatchObject({
      mode: "off",
      risk: "high",
      refusal: { code: "undecidable" },
    });
  });

  it("an invalid policy keeps a risk the context raised", () => {
    const broken = { ...rule("git.push", "project", "auto"), lockd: true };
    expect(decide("git.push", projectContext({ risk: "high" }), [broken])).toMatchObject({
      mode: "off",
      risk: "high",
      refusal: { code: "invalid_policy" },
    });
  });
});

describe("an invalid context keeps a readable risk (PR #36 round 3)", () => {
  it("keeps risk high when another field is what's wrong", () => {
    expect(
      decide("git.push", projectContext({ risk: "high", paths: ["../outside"] }), []),
    ).toMatchObject({ mode: "off", risk: "high", refusal: { code: "invalid_context" } });
  });

  it("falls back to the catalog's highest risk when risk itself can't be read", () => {
    expect(decide("git.merge", projectContext({ risk: "extreme" }), [])).toMatchObject({
      mode: "off",
      risk: "high",
      refusal: { code: "invalid_context" },
    });
    expect(decide("git.push", projectContext({ risk: "extreme" }), []).risk).toBe("low");
  });
});
