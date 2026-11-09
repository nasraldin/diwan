import type { ActionId, AutonomyMode, ScopeLevel } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { changeRefusalText, checkPolicyChange } from "./change.js";
import {
  OTHER_PROJECT,
  PROJECT,
  fullContext,
  projectContext,
  rule,
  translator,
} from "./fixtures.test-helper.js";

/** A rule as proposed: without the fields the server assigns (`createdBy`, `createdAt`, `version`). */
function draft(
  action: ActionId,
  level: ScopeLevel,
  mode: AutonomyMode,
  options: Parameters<typeof rule>[3] = {},
): Record<string, unknown> {
  const full = rule(action, level, mode, options);
  return Object.fromEntries(
    Object.entries(full).filter(([key]) => !["createdBy", "createdAt", "version"].includes(key)),
  );
}

const set = (proposedBy: string, ruleDraft: Record<string, unknown>) => ({
  kind: "set",
  proposedBy,
  rule: ruleDraft,
});

describe("your own changes", () => {
  it("apply directly, stamped by the server as yours", () => {
    const verdict = checkPolicyChange(
      set("owner", draft("shell.exec", "project", "auto")),
      projectContext(),
      [],
    );
    expect(verdict).toMatchObject({
      outcome: "apply",
      rule: { createdBy: "user", createdAt: "2026-11-09T10:00:00Z", version: 1, mode: "auto" },
    });
  });

  it("bump the version of a rule they replace", () => {
    const existing = rule("shell.exec", "project", "ask");
    const replacement = { ...draft("shell.exec", "project", "auto"), id: existing["id"] };
    expect(
      checkPolicyChange(set("owner", replacement), projectContext(), [existing]),
    ).toMatchObject({
      outcome: "apply",
      rule: { version: 2 },
    });
  });

  it("can unlock a catalog lock at Global", () => {
    expect(
      checkPolicyChange(
        set("owner", draft("git.force_push", "global", "ask")),
        projectContext(),
        [],
      ),
    ).toMatchObject({ outcome: "apply" });
  });

  it("can't change a value below a lock", () => {
    const verdict = checkPolicyChange(
      set("owner", draft("deploy.production", "project", "auto")),
      projectContext(),
      [],
    );
    expect(verdict).toMatchObject({
      outcome: "refused",
      code: "locked_above",
      scope: { level: "global", refId: null },
    });
  });

  it.each([
    ["policy.change", "notify", true],
    ["policy.change", "ask", false],
    ["language.change", "auto", true],
  ] as const)("keep the floor: %s at %s (locked %s) is refused", (action, mode, locked) => {
    expect(
      checkPolicyChange(
        set("owner", draft(action, "global", mode, { locked })),
        projectContext(),
        [],
      ),
    ).toMatchObject({ outcome: "refused", code: "floor" });
  });

  it("may set a floored action to Off, locked", () => {
    expect(
      checkPolicyChange(
        set("owner", draft("policy.change", "global", "off", { locked: true })),
        projectContext(),
        [],
      ),
    ).toMatchObject({ outcome: "apply" });
  });
});

describe("proposals from an agent or the Assistant (P4)", () => {
  it.each(["agent", "assistant"])("from %s become a policy.change decision: Ask, locked", (who) => {
    const verdict = checkPolicyChange(
      set(who, draft("shell.exec", "project", "auto")),
      projectContext(),
      [],
    );
    expect(verdict).toMatchObject({
      outcome: "decide",
      decision: { action: "policy.change", mode: "ask", lock: { scope: { level: "global" } } },
      rule: { createdBy: "approval:proposal", mode: "auto", locked: false },
    });
  });

  it("stay Ask even if a rule tries to set policy.change to Auto", () => {
    const verdict = checkPolicyChange(
      set("agent", draft("shell.exec", "project", "auto")),
      projectContext(),
      [rule("policy.change", "global", "auto"), rule("policy.change", "project", "auto")],
    );
    expect(verdict).toMatchObject({ outcome: "decide", decision: { mode: "ask" } });
  });

  it("are refused when you set policy.change to Off", () => {
    const verdict = checkPolicyChange(
      set("agent", draft("shell.exec", "project", "auto")),
      projectContext(),
      [rule("policy.change", "global", "off", { locked: true })],
    );
    expect(verdict).toMatchObject({ outcome: "decide", decision: { mode: "off" } });
  });

  it("can never loosen a catalog lock, even at Global", () => {
    expect(
      checkPolicyChange(
        set("agent", draft("secrets.read", "global", "auto")),
        projectContext(),
        [],
      ),
    ).toMatchObject({ outcome: "refused", code: "owner_only" });
  });

  it("can never remove or unlock a rule you locked", () => {
    const locked = rule("deps.add", "project", "ask", { locked: true });
    expect(
      checkPolicyChange(
        { kind: "remove", proposedBy: "agent", ruleId: locked["id"] },
        projectContext(),
        [locked],
      ),
    ).toMatchObject({ outcome: "refused", code: "owner_only" });
    const unlocked = { ...draft("deps.add", "project", "ask"), id: locked["id"] };
    expect(checkPolicyChange(set("assistant", unlocked), projectContext(), [locked])).toMatchObject(
      {
        outcome: "refused",
        code: "owner_only",
      },
    );
  });

  describe("review fix: judged for every context the rule could match, not just this one", () => {
    it("a merge rule for other branches can't loosen the default-branch lock", () => {
      // Under this context (not the default branch) nothing is locked, but the same rule
      // would also match main, where the catalog locks git.merge at Ask.
      const verdict = checkPolicyChange(
        set("agent", draft("git.merge", "global", "auto", { conditions: { labels: ["docs"] } })),
        projectContext({ isDefaultBranch: false, branch: "feature/x", labels: ["ui"] }),
        [],
      );
      expect(verdict).toMatchObject({ outcome: "refused", code: "owner_only" });
    });

    it("a lock whose conditions don't match this context still counts", () => {
      const lock = rule("deps.add", "workspace", "ask", {
        locked: true,
        conditions: { labels: ["security"] },
      });
      const verdict = checkPolicyChange(
        set("agent", draft("deps.add", "workspace", "auto")),
        projectContext({ labels: ["docs"] }),
        [lock],
      );
      expect(verdict).toMatchObject({ outcome: "refused", code: "owner_only" });
    });

    it("a lock in another project's chain doesn't count", () => {
      const elsewhere = rule("deps.add", "project", "ask", { locked: true, refId: OTHER_PROJECT });
      expect(
        checkPolicyChange(set("agent", draft("deps.add", "project", "auto")), projectContext(), [
          elsewhere,
        ]),
      ).toMatchObject({ outcome: "decide" });
    });
  });

  describe("review fix: provenance and locks are the server's to set", () => {
    it.each([
      ["createdBy", { createdBy: "user" }],
      ["createdAt", { createdAt: "2020-01-01T00:00:00Z" }],
      ["version", { version: 9 }],
    ])("a proposal that sets %s is refused as unreadable", (_, extra) => {
      const verdict = checkPolicyChange(
        set("agent", { ...draft("shell.exec", "project", "auto"), ...extra }),
        projectContext(),
        [],
      );
      expect(verdict).toMatchObject({ outcome: "refused", code: "invalid" });
    });

    it("an agent can't lock a rule", () => {
      const verdict = checkPolicyChange(
        set("agent", draft("shell.exec", "project", "ask", { locked: true })),
        projectContext(),
        [],
      );
      expect(verdict).toMatchObject({ outcome: "refused", code: "owner_only" });
    });

    it("a rule made from an agent's proposal can never loosen a catalog lock later", async () => {
      const { decide } = await import("./decide.js");
      const verdict = checkPolicyChange(
        set("agent", draft("git.push", "global", "notify")),
        projectContext(),
        [],
      );
      expect(verdict.outcome).toBe("decide");
      if (verdict.outcome !== "decide" || verdict.rule === null) return;
      const stored = { ...verdict.rule, action: "deploy.production", mode: "auto" };
      expect(decide("deploy.production", projectContext(), [stored]).mode).toBe("ask");
    });
  });
});

describe("refusals", () => {
  it("refuses a rule outside the context's chain", () => {
    expect(
      checkPolicyChange(
        set("owner", draft("shell.exec", "project", "auto", { refId: OTHER_PROJECT })),
        projectContext(),
        [],
      ),
    ).toMatchObject({ outcome: "refused", code: "scope_mismatch" });
  });

  it("refuses a replacement that moves a rule to another action", () => {
    const existing = rule("shell.exec", "project", "ask");
    const moved = { ...draft("deps.add", "project", "ask"), id: existing["id"] };
    expect(checkPolicyChange(set("owner", moved), projectContext(), [existing])).toMatchObject({
      outcome: "refused",
      code: "scope_mismatch",
    });
  });

  it("refuses removing a rule that isn't there", () => {
    expect(
      checkPolicyChange(
        { kind: "remove", proposedBy: "owner", ruleId: PROJECT },
        projectContext(),
        [],
      ),
    ).toMatchObject({ outcome: "refused", code: "unknown_rule" });
  });

  it("lets you remove a rule, and stores nothing", () => {
    const existing = rule("shell.exec", "run", "auto");
    expect(
      checkPolicyChange(
        { kind: "remove", proposedBy: "owner", ruleId: existing["id"] },
        fullContext(),
        [existing],
      ),
    ).toEqual({ outcome: "apply", rule: null });
  });

  it("lists every unreadable part of the input", () => {
    const verdict = checkPolicyChange({ kind: "set", proposedBy: "owner" }, { scope: {} }, "nope");
    expect(verdict.outcome).toBe("refused");
    if (verdict.outcome !== "refused") return;
    expect(verdict.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(["change.rule", "context.now", "rules"]),
    );
  });

  it("names the locked scope in each language", async () => {
    const verdict = checkPolicyChange(
      set("owner", draft("deploy.production", "project", "auto")),
      projectContext(),
      [],
    );
    if (verdict.outcome !== "refused") throw new Error("expected a refusal");
    expect(changeRefusalText(verdict, await translator("en"))).toBe(
      "This is locked at Global, so a narrower scope can’t change it.",
    );
    expect(changeRefusalText(verdict, await translator("ar"))).toBe(
      "هذا مقفل في نطاق «عام»، فلا يغيّره نطاق أضيق منه.",
    );
  });
});

describe("an undecidable check never counts as unlocked (PR #36 R5)", () => {
  const lockedOnMain = rule("shell.exec", "workspace", "off", {
    locked: true,
    conditions: { branch: "main" },
  });
  const unsure = Array.from({ length: 12 }, (_, index) =>
    rule("shell.exec", "workspace", "auto", { conditions: { branch: `branch-${String(index)}` } }),
  );
  const change = set("owner", draft("shell.exec", "project", "auto"));

  it("refuses your narrower change under a conditional lock", () => {
    expect(checkPolicyChange(change, projectContext(), [lockedOnMain])).toMatchObject({
      outcome: "refused",
      code: "locked_above",
    });
  });

  it("still refuses it when too many rules hang on unknown facts to decide", () => {
    expect(checkPolicyChange(change, projectContext(), [lockedOnMain, ...unsure])).toMatchObject({
      outcome: "refused",
      code: "undecidable",
      messageKey: "policy.refusal.undecidable",
    });
  });
});
