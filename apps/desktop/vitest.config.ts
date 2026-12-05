import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Creates one folder for this run's test data and stops only processes the run registered.
    globalSetup: ["./test/global-setup.ts"],
    // The Electron e2e is not here: it runs in a VM (`pnpm e2e`) or in CI (vitest.e2e.config.ts).
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 180_000,
    // Real processes and ports: one file at a time keeps the machine calm and the timings honest.
    fileParallelism: false,
  },
});
