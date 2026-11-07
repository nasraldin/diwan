import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { buildOpenApiDocument, serialiseOpenApiDocument } from "./document.js";

// Runs from dist/openapi/emit.js; the package root is two levels up.
const packageRoot = new URL("../../", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("package.json", packageRoot), "utf8")) as {
  version: string;
};
const target = fileURLToPath(new URL("openapi/openapi.json", packageRoot));

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, serialiseOpenApiDocument(buildOpenApiDocument(manifest.version)));
process.stdout.write(`Wrote ${target}\n`);
