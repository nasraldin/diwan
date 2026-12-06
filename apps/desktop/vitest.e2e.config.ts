import { defineConfig } from "vitest/config";

// The Electron end-to-end tests (e2e/), apart from `pnpm test` so they never open windows on a
// developer's machine by accident: `pnpm e2e` runs them in a VM, CI on the macOS runner
// (docs/16 §8). `pnpm --filter @diwan/desktop run test:e2e` is what both run inside.
export default defineConfig({
  test: {
    globalSetup: ["./test/global-setup.ts"],
    include: ["e2e/**/*.test.ts"],
    testTimeout: 900_000,
    hookTimeout: 900_000,
    fileParallelism: false,
    coverage: {
      provider: "v8",
      autoAttachSubprocess: true,
      // Match the loaded bundle before Vitest remaps its source map to renderer source.
      include: ["src/**/*.{ts,tsx}", "dist/renderer/assets/*.js"],
      excludeAfterRemap: true,
      reportsDirectory: "./coverage/e2e",
      reporter: ["lcov"],
    },
  },
});
