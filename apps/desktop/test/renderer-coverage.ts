import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Page } from "playwright-core";

const renderer = fileURLToPath(new URL("../dist/renderer/", import.meta.url));

export interface RendererCoverage {
  capture: () => Promise<void>;
  stop: () => Promise<void>;
}

/** Optimized renderer functions can lose block-level counters during long coverage runs. */
export function rendererCoverageArgs(): string[] {
  return process.env["NODE_V8_COVERAGE"] === undefined ? [] : ["--js-flags=--no-opt --no-maglev"];
}

// Use the V8 subprocess coverage directory that Vitest allocates for a coverage run.
export async function collectRendererCoverage(window: Page): Promise<RendererCoverage | undefined> {
  const coverageDir = process.env["NODE_V8_COVERAGE"];
  if (coverageDir === undefined) return undefined;
  const session = await window.context().newCDPSession(window);
  try {
    await session.send("Profiler.enable");
    await session.send("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  } catch (error) {
    await session.detach();
    throw error;
  }
  let saved = false;

  const capture = async (): Promise<void> => {
    // V8 can release a document's scripts on navigation. Save their counters while they exist.
    const snapshot = await session.send("Profiler.takePreciseCoverage");
    const result = snapshot.result.flatMap((entry) => {
      const url = URL.parse(entry.url);
      if (
        url?.origin !== "https://app.diwan.localhost" ||
        !/^\/assets\/[\w.-]+\.js$/.test(url.pathname)
      ) {
        return [];
      }
      // Vitest resolves Vite's source maps from the local bundle.
      const file = pathToFileURL(join(renderer, url.pathname)).href;
      return [{ ...entry, url: file }];
    });
    if (result.length === 0) return;
    await mkdir(coverageDir, { recursive: true });
    await writeFile(
      join(coverageDir, "renderer-" + randomUUID() + ".json"),
      JSON.stringify({ result }),
    );
    saved = true;
  };

  return {
    capture,
    async stop() {
      try {
        await capture();
        if (!saved) throw new Error("Chromium did not report Diwan renderer coverage");
        await session.send("Profiler.stopPreciseCoverage");
      } finally {
        await session.detach();
      }
    },
  };
}
