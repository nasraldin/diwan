import { build, createLogger } from "vite";
import { afterEach, expect, test, vi } from "vitest";

import config from "../vite.config.js";

afterEach(() => vi.unstubAllEnvs());

test("builds the production renderer without warnings and caps each JavaScript chunk at 500 kB", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const warnings: string[] = [];
  const warn = (message: string) => {
    warnings.push(message);
  };
  const result = await build({
    ...config,
    configFile: false,
    customLogger: { ...createLogger("silent"), warn, warnOnce: warn },
    build: { ...config.build, write: false },
  });

  expect(warnings).toEqual([]);
  if (!("output" in result)) throw new Error("Expected a single renderer build output");
  const entry = result.output.find((file) => file.fileName === "index.html");
  expect(entry?.type === "asset" ? entry.source : undefined).toContain("<title>Diwan</title>");
  const chunks = result.output.filter((file) => file.type === "chunk");
  expect(chunks.length).toBeGreaterThan(0);
  const designSystem = chunks.find(({ fileName }) => fileName.startsWith("assets/design-system-"));
  expect(designSystem?.map?.sources).toEqual(
    expect.arrayContaining([expect.stringMatching(/packages\/ui\/src\/appearance\.tsx$/)]),
  );
  for (const { code, fileName } of chunks) {
    expect(Buffer.byteLength(code), fileName).toBeLessThanOrEqual(500_000);
  }
});
