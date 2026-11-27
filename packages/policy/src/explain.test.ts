import { ActionId } from "@repo/contracts";
import { beforeAll, describe, expect, it } from "vitest";

import { decide } from "./decide.js";
import { type Translate, explain } from "./explain.js";
import { fullContext, projectContext, rule, translator } from "./fixtures.test-helper.js";

let en: Translate;
let ar: Translate;
beforeAll(async () => {
  en = await translator("en");
  ar = await translator("ar");
});

// Unicode isolates as escapes so the source file contains no bidirectional characters (S6389).
const FSI = "\u2068";
const PDI = "\u2069";

/** The docs/07 §2 example: `diwan config explain policy:git.merge --project ajrly --branch main`. */
const docsExample = () =>
  decide("git.merge", projectContext({ branch: "main", isDefaultBranch: true }), [
    rule("git.merge", "global", "ask", { locked: true, createdAt: "2026-10-29T08:00:00Z" }),
    rule("git.merge", "project", "auto"),
  ]);

describe("explain (docs/07 §2)", () => {
  it("prints the docs/07 example exactly", () => {
    expect(explain(docsExample(), en)).toBe(
      [
        "mode: ask   (locked at Global by you on 2026-10-29)",
        "  Global      ask   🔒",
        "  Workspace   —",
        "  Project     auto  (ignored: locked above)",
      ].join("\n"),
    );
  });

  it("prints the same in Arabic", () => {
    expect(explain(docsExample(), ar)).toBe(
      [
        `الوضع «اسأل»   (مقفل في نطاق «عام»، أقفلتَه في ${FSI}2026-10-29${PDI})`,
        "  عام" + " ".repeat(11) + "اسأل" + " ".repeat(4) + "🔒",
        "  مساحة العمل" + " ".repeat(3) + "—",
        "  المشروع" + " ".repeat(7) + "تلقائي" + " ".repeat(2) + "(متجاهَل لأنه مقفل في نطاق أعلى)",
      ].join("\n"),
    );
  });

  it("shows a catalog default and where a value is set", () => {
    const decision = decide("shell.exec", projectContext(), [
      rule("shell.exec", "project", "auto"),
    ]);
    expect(explain(decision, en)).toBe(
      [
        "mode: auto   (set at Project)",
        "  Global      ask   (default)",
        "  Workspace   —",
        "  Project     auto",
      ].join("\n"),
    );
  });

  it("shows a catalog lock as the default", () => {
    expect(explain(decide("secrets.read", projectContext(), []), en)).toBe(
      [
        "mode: off   (locked at Global by default)",
        "  Global      off  🔒 (default)",
        "  Workspace   —",
        "  Project     —",
      ].join("\n"),
    );
  });

  it("names every level of a run and says which rules applied to be safe", () => {
    const decision = decide("git.pr.open", fullContext(), [
      rule("git.pr.open", "workItem", "ask", { conditions: { labels: ["security"] } }),
    ]);
    expect(explain(decision, en)).toBe(
      [
        "mode: ask   (set at Work item)",
        "  Global      notify  (default)",
        "  Workspace   —",
        "  Project     —",
        "  Agent       —",
        "  Work item   ask     (applied to be safe: unsure of labels)",
        "  Run         —",
      ].join("\n"),
    );
  });

  it("shows rules that a floor or an approval couldn't apply", () => {
    const floored = decide("policy.change", projectContext(), [
      rule("policy.change", "project", "auto"),
    ]);
    expect(explain(floored, en)).toBe(
      [
        "mode: ask   (locked at Global by default)",
        "  Global      ask   🔒 (default)",
        "  Workspace   —",
        "  Project     auto  (ignored: this action can only be Ask or Off)",
      ].join("\n"),
    );
    const fromApproval = decide("deploy.production", projectContext(), [
      rule("deploy.production", "global", "auto", { createdBy: "approval:allowAlways" }),
    ]);
    expect(explain(fromApproval, en)).toContain(
      "  Global      auto  (ignored: only you can unlock this)",
    );
  });

  it("prints a refusal with its reason and each problem", () => {
    expect(explain(decide("cloud.bill.pay", projectContext(), []), en)).toBe(
      "mode: off   (refused: Moca Studio doesn’t know the action cloud.bill.pay. Use one of the catalogued action ids.)",
    );
    expect(explain(decide("git.push", { ...projectContext(), timeZone: "+04:00" }, []), en)).toBe(
      [
        "mode: off   (refused: The details sent with this action don’t check out, so it’s refused. Fix the fields listed and try again.)",
        "  context.timeZone  Enter a time zone name, like Asia/Dubai.",
      ].join("\n"),
    );
  });

  it.each(ActionId.options)("explains %s in both languages without a missing message", (action) => {
    const decision = decide(action, fullContext({ isDefaultBranch: false }), [
      rule(action, "project", "auto"),
    ]);
    for (const t of [en, ar]) {
      const text = explain(decision, t);
      expect(text.split("\n")).toHaveLength(7);
      expect(text).not.toMatch(/policy\.|scope\.|\{/);
    }
  });
});
