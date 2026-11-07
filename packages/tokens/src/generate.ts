import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { buildOutputs, SOURCE_PATH } from "./outputs.js";

// Runs from dist/generator/generate.js (tsconfig.generate.json); the package root is two levels up.
// It compiles without index.ts and src/generated/, so it can regenerate a broken output.
const packageRoot = new URL("../../", import.meta.url);

const source: unknown = JSON.parse(readFileSync(new URL(SOURCE_PATH, packageRoot), "utf8"));
for (const [path, content] of Object.entries(buildOutputs(source))) {
  const target = fileURLToPath(new URL(path, packageRoot));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  process.stdout.write(`Wrote ${target}\n`);
}
