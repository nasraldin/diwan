import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Fake-CLI and real process starts routinely need several seconds when turbo runs many
    // packages at once; the contract suite already uses 30 s per describe. Match that here so
    // unit tests do not flake on Vitest's 5 s default.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: { autoAttachSubprocess: true },
  },
});
