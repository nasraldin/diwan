#!/usr/bin/env node
/**
 * Parse every fenced Mermaid diagram with a pinned `mermaid` (DIW-754).
 * Needs `pnpm install` (unlike check.mjs, which stays dependency-free).
 *
 *   node scripts/governance/check-mermaid.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import module from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { GIT } from "./git-path.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const stub = new URL("./dompurify-stub.mjs", import.meta.url).href;

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "dompurify") {
      return { shortCircuit: true, url: stub };
    }
    return nextResolve(specifier, context);
  },
});

const mermaid = (await import("mermaid")).default;
mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });

const files = execFileSync(GIT, ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter((path) => path.length > 0 && existsSync(join(root, path)))
  .filter((path) => path.endsWith(".md") || path.endsWith(".mdc"));

const problems = [];
const toParse = [];

for (const path of files) {
  const text = readFileSync(join(root, path), "utf8");
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    if (!/^\s*```mermaid\s*$/.test(lines[index])) continue;
    const end = lines.findIndex((candidate, at) => at > index && /^\s*```\s*$/.test(candidate));
    if (end === -1) {
      problems.push(`${path}:${index + 1}: Mermaid block is not closed`);
      continue;
    }
    const body = lines
      .slice(index + 1, end)
      .join("\n")
      .trim();
    if (body.length === 0) {
      problems.push(`${path}:${index + 1}: Mermaid block is empty`);
      continue;
    }
    toParse.push({ path, index, body });
  }
}

const blocks = toParse.length;
await Promise.all(
  toParse.map(async ({ path, index, body }) => {
    try {
      await mermaid.parse(body);
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
      problems.push(`${path}:${index + 1}: ${message}`);
    }
  }),
);

if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(`Mermaid parse: ${problems.length} problem(s) in ${blocks} diagram(s)`);
  process.exit(1);
}

console.log(`Mermaid parse: ${blocks} diagram(s) ok`);
