import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Page } from "playwright-core";

const renderer = fileURLToPath(new URL("../dist/renderer/", import.meta.url));

// Use the V8 subprocess coverage directory that Vitest allocates for a coverage run.
export async function collectRendererCoverage(
  window: Page,
): Promise<(() => Promise<void>) | undefined> {
  const coverageDir = process.env["NODE_V8_COVERAGE"];
  if (coverageDir === undefined) return undefined;
  await window.coverage.startJSCoverage({ resetOnNavigation: false });
  return async () => {
    const entries = await window.coverage.stopJSCoverage();
    const result = entries.flatMap((entry) => {
      const url = URL.parse(entry.url);
      if (
        url === null ||
        url.origin !== "https://app.diwan.localhost" ||
        !/^\/assets\/[\w.-]+\.js$/.test(url.pathname)
      ) {
        return [];
      }
      // Vitest resolves Vite's source maps from the local bundle.
      const file = pathToFileURL(join(renderer, url.pathname)).href;
      return [{ ...entry, url: file }];
    });
    if (result.length === 0) throw new Error("Chromium did not report Diwan renderer coverage");
    await mkdir(coverageDir, { recursive: true });
    await writeFile(
      join(coverageDir, "renderer-" + randomUUID() + ".json"),
      JSON.stringify({ result }),
    );
  };
}
