import { describe, expect, it } from "vitest";

import { decide } from "./decide.js";
import { projectContext, rule } from "./fixtures.test-helper.js";
import { compares, globToRegExp, pathMatches } from "./conditions.js";

describe("globs", () => {
  it.each([
    ["infra/**", "infra/a/b.tf", true],
    ["infra/**", "infrastructure/a", false],
    ["**/migrations/**", "migrations/001.sql", true],
    ["**/migrations/**", "apps/server/migrations/001.sql", true],
    ["*.env*", ".env", true],
    ["*.env*", "apps/server/.env.local", true],
    ["src/*.ts", "src/a/b.ts", false],
    ["src/?.ts", "src/a.ts", true],
    ["a.b", "axb", false],
    [".github/**", ".github/workflows/ci.yml", true],
  ] as const)("%s against %s → %s", (glob, path, expected) => {
    expect(pathMatches(glob, path)).toBe(expected ? "yes" : "no");
  });

  it("escapes regular-expression characters", () => {
    expect(globToRegExp("a+(b)").test("a+(b)")).toBe(true);
  });

  it("compares numbers as config writes them", () => {
    expect(compares("<50", 49)).toBe(true);
    expect(compares(">=3", 3)).toBe(true);
    expect(compares("10", 10)).toBe(true);
    expect(compares("10", 11)).toBe(false);
  });
});

describe("paths are normalised before matching (review fix)", () => {
  const sensitive = () => [
    rule("files.write.sensitive", "project", "off", { conditions: { paths: ["infra/**"] } }),
  ];
  const decideFor = (paths: string[]) =>
    decide("files.write.sensitive", projectContext({ paths }), sensitive()).mode;

  it.each([["./infra/main.tf"], ["infra//main.tf"], ["src/../infra/main.tf"], ["infra\\main.tf"]])(
    "%s can't dodge an infra/** rule",
    (path) => {
      expect(decideFor([path])).toBe("off");
    },
  );

  it("a path that differs only in case counts as unsure, so a tightening rule applies", () => {
    expect(decideFor(["INFRA/main.tf"])).toBe("off");
    expect(pathMatches("infra/**", "Infra/main.tf")).toBe("unknown");
  });

  it("a loosening rule doesn't apply to a path that differs only in case", () => {
    const decision = decide("files.delete", projectContext({ paths: ["DOCS/a.md"] }), [
      rule("files.delete", "project", "auto", { conditions: { paths: ["docs/**"] } }),
    ]);
    expect(decision.mode).toBe("notify");
  });

  it("a glob written with ./ still matches", () => {
    const decision = decide("files.write.sensitive", projectContext({ paths: ["infra/a.tf"] }), [
      rule("files.write.sensitive", "project", "off", { conditions: { paths: ["./infra/**"] } }),
    ]);
    expect(decision.mode).toBe("off");
  });

  it("refuses a path outside the repository", () => {
    expect(decide("files.delete", projectContext({ paths: ["../x"] }), [])).toMatchObject({
      mode: "off",
      refusal: { code: "invalid_context" },
    });
  });
});

describe("R3: wildcards match every character (PR #36)", () => {
  it.each(["infra/\nmain.tf", "infra/a\rb", "infra/ x"])("infra/** matches %j", (path) => {
    expect(pathMatches("infra/**", path)).toBe("yes");
    expect(pathMatches("infra/*", path)).toBe("yes");
  });

  it("refuses a context path with a control character", () => {
    const rules = [
      rule("files.delete", "project", "off", { locked: true, conditions: { paths: ["infra/**"] } }),
    ];
    expect(
      decide("files.delete", projectContext({ paths: ["infra/\nmain.tf"] }), rules),
    ).toMatchObject({
      mode: "off",
      refusal: { code: "invalid_context" },
    });
  });
});
