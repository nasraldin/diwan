import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ActionId,
  SettingDefinitionError,
  actionCatalog,
  catalogEntry,
  defaultForAction,
  defineSetting,
  settingsCatalog,
} from "./index.js";

describe("action catalog (docs/07 §4)", () => {
  it("has one entry per action id, in catalog order", () => {
    expect(actionCatalog.map((entry) => entry.id)).toEqual(ActionId.options);
  });

  // docs/07 §4, every row. git.merge here is the non-default-branch row.
  it.each([
    ["agent.run.start", "auto", false],
    ["agent.run.resume_after_limit", "notify", false],
    ["provider.fallback", "notify", false],
    ["provider.use_paid_api", "ask", false],
    ["budget.exceed", "ask", false],
    ["plan.apply", "ask", false],
    ["shell.exec", "ask", false],
    ["shell.network", "ask", false],
    ["deps.add", "ask", false],
    ["files.write.sensitive", "ask", false],
    ["files.delete", "notify", false],
    ["git.push", "auto", false],
    ["ci.run", "auto", false],
    ["git.force_push", "off", true],
    ["git.pr.open", "notify", false],
    ["git.merge", "notify", false],
    ["deploy.staging", "notify", false],
    ["deploy.production", "ask", true],
    ["secrets.read", "off", true],
    ["policy.change", "ask", true],
    ["task.create", "notify", false],
    ["project.create", "ask", false],
    ["repo.create", "ask", false],
    ["repo.protect", "auto", false],
    ["repo.settings.change", "ask", false],
    ["repo.delete", "ask", true],
    ["assistant.act", "ask", false],
    ["assistant.run_command", "ask", false],
    ["language.change", "ask", true],
  ] as const)("%s defaults to %s (locked at Global: %s)", (id, mode, lockedAtGlobal) => {
    expect(defaultForAction(id, { onDefaultBranch: false })).toEqual({ mode, lockedAtGlobal });
  });

  it("asks and locks merges into the default branch", () => {
    expect(defaultForAction("git.merge", { onDefaultBranch: true })).toEqual({
      mode: "ask",
      lockedAtGlobal: true,
    });
    expect(defaultForAction("git.push", { onDefaultBranch: true })).toEqual({
      mode: "auto",
      lockedAtGlobal: false,
    });
  });

  it("refuses an action that is not in the catalog (Off, never guessed)", () => {
    expect(defaultForAction("cloud.bill.pay")).toEqual({ mode: "off", lockedAtGlobal: false });
  });

  it("requires typed confirmation only to delete a repository", () => {
    const typed = actionCatalog
      .filter((entry) => entry.requiresTypedConfirmation === true)
      .map((entry) => entry.id);
    expect(typed).toEqual(["repo.delete"]);
  });

  it("puts a floor of Ask, locked at Global, on production, policy and text changes", () => {
    const floored = actionCatalog.filter((entry) => entry.minimumMode !== undefined);
    expect(floored.map((entry) => [entry.id, entry.minimumMode, entry.lockedAtGlobal])).toEqual([
      ["deploy.production", "ask", true],
      ["policy.change", "ask", true],
      ["language.change", "ask", true],
    ]);
  });

  it("rates every locked action high risk", () => {
    for (const entry of actionCatalog) {
      if (entry.lockedAtGlobal) expect(entry.risk, entry.id).toBe("high");
    }
    expect(catalogEntry("git.merge")?.onDefaultBranch?.risk).toBe("high");
  });

  it("gives every action the baseline risk of docs/07 §4", () => {
    const low = new Set([
      "agent.run.start",
      "agent.run.resume_after_limit",
      "provider.fallback",
      "git.push",
      "ci.run",
      "git.pr.open",
      "task.create",
      "repo.protect",
      "assistant.act",
    ]);
    for (const entry of actionCatalog) {
      const expected =
        entry.lockedAtGlobal || entry.id === "files.write.sensitive"
          ? "high"
          : low.has(entry.id)
            ? "low"
            : "medium";
      expect(entry.risk, entry.id).toBe(expected);
    }
  });

  it("finds an entry by id, and nothing for an unknown id", () => {
    expect(catalogEntry("repo.delete")?.requiresTypedConfirmation).toBe(true);
    expect(catalogEntry("cloud.bill.pay")).toBeUndefined();
  });

  it("is frozen", () => {
    expect(Object.isFrozen(actionCatalog)).toBe(true);
  });
});

describe("settings", () => {
  it("registers the documented keys with their documented defaults", () => {
    expect(
      Object.fromEntries(
        [...settingsCatalog].map(([key, definition]) => [key, definition.default]),
      ),
    ).toEqual({
      "notifications.quietHours": { start: "23:00", end: "07:00" },
      "approvals.timeout": "12h",
      "approvals.onTimeout": "deny",
      "approvals.remoteChannels.maxRisk": "medium",
      "agents.stallTimeout": "10m",
    });
  });

  it("derives i18n keys instead of holding text", () => {
    const quietHours = settingsCatalog.get("notifications.quietHours");
    expect(quietHours?.labelKey).toBe("settings.notifications.quietHours.label");
    expect(quietHours?.descriptionKey).toBe("settings.notifications.quietHours.description");
  });

  it("starts every setting's scopes at global", () => {
    for (const definition of settingsCatalog.values()) {
      expect(definition.scopes[0], definition.key).toBe("global");
    }
  });

  it("validates values with the setting's own type", () => {
    const quietHours = settingsCatalog.get("notifications.quietHours");
    expect(quietHours?.type.safeParse({ start: "22:00", end: "07:00" }).success).toBe(true);
    expect(quietHours?.type.safeParse(null).success).toBe(true);
    expect(quietHours?.type.safeParse({ start: "25:00", end: "07:00" }).success).toBe(false);
  });

  it("refuses a default that does not match the type", () => {
    expect(() =>
      defineSetting({
        key: "agents.maxRuns",
        type: z.int().positive(),
        default: 0,
        scopes: ["global"],
        risk: "low",
        surface: ["desktop"],
      }),
    ).toThrow(SettingDefinitionError);
  });

  it("refuses badly formed keys and repeated scopes", () => {
    const base = { type: z.boolean(), default: true, risk: "low", surface: ["desktop"] } as const;
    expect(() => defineSetting({ ...base, key: "Quiet hours", scopes: ["global"] })).toThrow(
      SettingDefinitionError,
    );
    expect(() => defineSetting({ ...base, key: "single", scopes: ["global"] })).toThrow(
      SettingDefinitionError,
    );
    expect(() => defineSetting({ ...base, key: "a.b", scopes: ["global", "global"] })).toThrow(
      SettingDefinitionError,
    );
  });

  it("refuses scopes out of the docs/07 §2 order", () => {
    const base = { type: z.boolean(), default: true, risk: "low", surface: ["desktop"] } as const;
    expect(() =>
      defineSetting({ ...base, key: "a.b", scopes: ["global", "project", "workspace"] }),
    ).toThrow(SettingDefinitionError);
    expect(
      defineSetting({ ...base, key: "a.b", scopes: ["global", "workspace", "run"] }).scopes,
    ).toEqual(["global", "workspace", "run"]);
  });
});
