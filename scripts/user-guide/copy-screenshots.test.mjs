import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { SCREENSHOTS } from "./copy-screenshots.mjs";

const guide = new URL("../../docs/user-guide/", import.meta.url);
const sources = JSON.parse(readFileSync(new URL("sources.json", guide), "utf8"));

describe("user guide (DIW-928)", () => {
  it("maps every page that exists, and every page's screenshots exist", () => {
    for (const [page, { paths, images }] of Object.entries(sources)) {
      assert.ok(existsSync(new URL(page, guide)), page);
      assert.ok(paths.length > 0, `${page} names the code it describes`);
      for (const image of images) assert.ok(existsSync(new URL(image, guide)), image);
    }
  });

  it("copies only e2e screenshots that exist, and the guide uses each one", () => {
    const e2e = new URL("../../apps/desktop/e2e/screenshots/", import.meta.url);
    const used = Object.values(sources).flatMap(({ images }) => images);
    for (const [name, source] of Object.entries(SCREENSHOTS)) {
      assert.ok(existsSync(new URL(source, e2e)), source);
      assert.ok(used.includes(`images/${name}`), `${name} is on a page's list`);
    }
  });
});
