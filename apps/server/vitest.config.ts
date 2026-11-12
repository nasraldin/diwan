import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // One Postgres for the run (embedded, or DIWAN_TEST_DATABASE_URL); each file gets its own database.
    globalSetup: ["./test/global-setup.ts"],
    // Quiet machine: some starts are ~10–12 s. Under turbo (desktop/runner/adapters in parallel)
    // the old 20 s default cut mid-test; 60 s matches the runner package's process-heavy budget.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
