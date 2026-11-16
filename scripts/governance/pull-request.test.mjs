import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  checkChangelog,
  checkGuide,
  releaseType,
  unreleasedLines,
  waiver,
} from "./pull-request.mjs";

const LINK = "([#9](https://github.com/o/r/pull/9))";
const changelog = (lines) =>
  `# Changelog\n\n## Unreleased\n\n### Added\n\n${lines.join("\n")}\n\n## [0.1.0] — 2026-11-20\n\n### Added\n\n- Old ${LINK}.\n`;

describe("releaseType", () => {
  it("maps Conventional Commit titles to the version bump they release", () => {
    assert.equal(releaseType("feat(DIW-1): x"), "minor");
    assert.equal(releaseType("fix: x"), "patch");
    assert.equal(releaseType("perf(a): x"), "patch");
    assert.equal(releaseType("refactor!: x"), "minor");
    assert.equal(releaseType("feat(DIW-1)!: x"), "minor");
    assert.equal(releaseType("docs: x"), null);
    assert.equal(releaseType("chore(release): 0.2.0"), null);
    assert.equal(releaseType("Merge branch x"), null);
  });
});

describe("unreleasedLines", () => {
  it("reads only the bullets under Unreleased, at any heading depth", () => {
    const text = changelog(["#### Desktop app", "", `- New ${LINK}.`, "  continued"]);
    assert.deepEqual(unreleasedLines(text), [`- New ${LINK}.`]);
    assert.deepEqual(unreleasedLines(""), []);
  });
});

describe("waiver", () => {
  it("returns the reason, never an empty one, and ignores code blocks", () => {
    assert.equal(
      waiver("x\nChangelog: not needed — internal only\n", "Changelog"),
      "internal only",
    );
    assert.equal(waiver("Changelog: not needed —  \n", "Changelog"), null);
    assert.equal(waiver("```\nChangelog: not needed — no\n```\n", "Changelog"), null);
    assert.equal(waiver("User guide: not affected — copy only", "User guide"), "copy only");
    assert.equal(waiver("User guide: not affected — copy only", "Changelog"), null);
    // The pull request template shows the line inside a comment, with a placeholder reason.
    assert.equal(waiver("<!--\nChangelog: not needed — <reason>\n-->", "Changelog"), null);
    assert.equal(waiver("Changelog: not needed — <reason>", "Changelog"), null);
    // A stray <!-- inside a code block does not hide the real waiver after it.
    assert.equal(
      waiver("```\n<!-- example\n```\nChangelog: not needed — tests only", "Changelog"),
      "tests only",
    );
  });
});

describe("checkChangelog", () => {
  const base = changelog([`- Before ${LINK}.`]);
  it("asks a feat, fix or perf pull request for a new line under Unreleased", () => {
    const errors = checkChangelog({
      title: "feat(DIW-1): x",
      body: "",
      baseChangelog: base,
      headChangelog: base,
    });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /CHANGELOG\.md/);
    assert.match(errors[0], /Changelog: not needed — <reason>/);
  });

  it("accepts a new line with its pull request link, or a waiver with a reason", () => {
    const head = changelog([`- Before ${LINK}.`, `- After ${LINK}.`]);
    assert.deepEqual(
      checkChangelog({ title: "fix: x", body: "", baseChangelog: base, headChangelog: head }),
      [],
    );
    assert.deepEqual(
      checkChangelog({
        title: "fix: x",
        body: "Changelog: not needed — internal only",
        baseChangelog: base,
        headChangelog: base,
      }),
      [],
    );
  });

  it("refuses an empty waiver, a waiver in a code block, and a line without a link", () => {
    for (const body of ["Changelog: not needed —", "```\nChangelog: not needed — x\n```"]) {
      assert.equal(
        checkChangelog({ title: "fix: x", body, baseChangelog: base, headChangelog: base }).length,
        1,
      );
    }
    const unlinked = changelog([`- Before ${LINK}.`, "- After."]);
    const errors = checkChangelog({
      title: "docs: x",
      body: "",
      baseChangelog: base,
      headChangelog: unlinked,
    });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /- After\./);
    // The link ends the line.
    const linkFirst = changelog([
      `- Before ${LINK}.`,
      "- [#5](https://github.com/o/r/pull/5) is the fix",
    ]);
    assert.equal(
      checkChangelog({ title: "docs: x", body: "", baseChangelog: base, headChangelog: linkFirst })
        .length,
      1,
    );
  });

  it("lets other types through without a line", () => {
    assert.deepEqual(
      checkChangelog({ title: "docs: x", body: "", baseChangelog: base, headChangelog: base }),
      [],
    );
  });

  it("accepts the first changelog, where the base has none", () => {
    assert.deepEqual(
      checkChangelog({
        title: "feat: x",
        body: "",
        baseChangelog: "",
        headChangelog: changelog([`- First ${LINK}.`]),
      }),
      [],
    );
  });
});

describe("checkGuide", () => {
  const sources = {
    "first-run.md": {
      paths: ["apps/desktop/src/renderer/first-run/**"],
      images: ["images/first-run-en.png"],
    },
  };
  const ui = "apps/desktop/src/renderer/first-run/steps/owner.tsx";

  it("names the page and its screenshots when the code it describes changes without them", () => {
    const errors = checkGuide({ body: "", changedFiles: [ui], sources });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /docs\/user-guide\/first-run\.md/);
    assert.match(errors[0], /docs\/user-guide\/images\/first-run-en\.png/);
    assert.match(errors[0], /User guide: not affected — <reason>/);
  });

  it("is satisfied by the page, one of its screenshots, or a waiver with a reason", () => {
    for (const also of [
      "docs/user-guide/first-run.md",
      "docs/user-guide/images/first-run-en.png",
    ]) {
      assert.deepEqual(checkGuide({ body: "", changedFiles: [ui, also], sources }), []);
    }
    assert.deepEqual(
      checkGuide({ body: "User guide: not affected — tests only", changedFiles: [ui], sources }),
      [],
    );
  });

  it("ignores files no page describes", () => {
    assert.deepEqual(checkGuide({ body: "", changedFiles: ["apps/server/x.ts"], sources }), []);
  });
});
