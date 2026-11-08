import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // One Postgres for the end-to-end tests (embedded, or DIWAN_TEST_DATABASE_URL).
    globalSetup: ["./test/global-setup.ts"],
    testTimeout: 30_000,
    // Conditions on real agent processes (a run's first event) can take seconds on a busy CI
    // machine; a poll still returns as soon as its condition holds.
    expect: { poll: { timeout: 15_000 } },
    // Lets the heap test force garbage collection before it measures.
    execArgv: ["--expose-gc"],
    hookTimeout: 60_000,
  },
});
