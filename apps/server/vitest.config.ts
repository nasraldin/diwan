import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // One Postgres for the run (embedded, or DIWAN_TEST_DATABASE_URL); each file gets its own database.
    globalSetup: ["./test/global-setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
