import { describe, expect, it } from "vitest";
import { z } from "zod";

import { type MessageKey, catalogs, isMessageKey } from "./catalogs.js";
import { catalogContext } from "./context.js";
import { parseMessage } from "./icu.js";

const keys = Object.keys(catalogs.en) as MessageKey[];

const entry = z.strictObject({
  where: z.array(z.string().min(1)).min(1).optional(),
  note: z.string().min(1).optional(),
  maxLength: z.int().positive().optional(),
  protected: z.literal(true).optional(),
  group: z
    .string()
    .regex(/^[a-z][a-zA-Z]*$/)
    .optional(),
  args: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  unrelatedTerms: z.array(z.string().startsWith("glossary.")).min(1).optional(),
  forms: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
});

describe("context.json (docs/21 §3)", () => {
  it("has a well-formed entry for catalog keys only", () => {
    for (const [key, value] of Object.entries(catalogContext)) {
      expect(isMessageKey(key), `${key} is not a catalog key`).toBe(true);
      expect(entry.safeParse(value).error?.issues, key).toBeUndefined();
    }
  });

  it("lists keys in catalog order, so diffs stay readable", () => {
    const order = Object.keys(catalogContext);
    expect(order).toEqual(keys.filter((key) => order.includes(key)));
  });

  it("gives every protected key a group, and only protected keys one", () => {
    for (const [key, value] of Object.entries(catalogContext)) {
      expect(value.group !== undefined, key).toBe(value.protected === true);
    }
  });

  it("protects the 26 safety labels of docs/21 §9, grouped by namespace", () => {
    const protectedKeys = Object.entries(catalogContext)
      .filter(([, value]) => value.protected === true)
      .map(([key, value]) => `${value.group ?? ""}:${key}`);
    const expected = keys
      .filter((key) => /^(approval|mode|risk|status|severity|severityGroup)\./.test(key))
      .map((key) => `${key.split(".")[0] ?? ""}:${key}`);
    expect(protectedKeys.sort()).toEqual([...expected, "pauseAll:glossary.pauseAll"].sort());
    expect(protectedKeys).toHaveLength(26);
  });

  it("gives samples only for arguments the message has", () => {
    for (const [key, value] of Object.entries(catalogContext)) {
      if (value.args === undefined) continue;
      const args = parseMessage(catalogs.en[key as MessageKey]).arguments;
      expect(Object.keys(value.args).sort(), key).toEqual(
        [...args].filter((argument) => argument !== "brand").sort(),
      );
    }
  });

  it("uses glossary keys for unrelatedTerms and term forms", () => {
    for (const [key, value] of Object.entries(catalogContext)) {
      for (const term of value.unrelatedTerms ?? [])
        expect(isMessageKey(term), `${key}: ${term}`).toBe(true);
      if (value.forms !== undefined) expect(key.startsWith("glossary."), key).toBe(true);
    }
  });
});
