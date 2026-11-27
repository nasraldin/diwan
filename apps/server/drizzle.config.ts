import { defineConfig } from "drizzle-kit";

// `pnpm --filter @repo/server db:generate` writes a migration for schema changes.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  strict: true,
});
