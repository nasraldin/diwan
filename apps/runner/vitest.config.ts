import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // One Postgres for the end-to-end tests (embedded, or DIWAN_TEST_DATABASE_URL).
    globalSetup: ["./test/global-setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
