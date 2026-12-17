import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Source tests run before dist exists. Packaged clients use the package import.
export default defineConfig({
  resolve: {
    alias: { "#brand": fileURLToPath(new URL("../../config/brand.json", import.meta.url)) },
  },
});
