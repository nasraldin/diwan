import { defineConfig } from "vitest/config";

// Smoke import of the entry module pulls contracts + i18n. Under CI load the
// default 5s per-test budget is too tight (DIW-1011; seen on PR #107).
export default defineConfig({
  test: {
    testTimeout: 30_000,
  },
});
