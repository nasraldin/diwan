import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

import EmbeddedPostgres from "embedded-postgres";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    /** Superuser URL of the Postgres the tests use; each file creates its own database in it. */
    adminDatabaseUrl: string;
    /** "embedded" or "external" (DIWAN_TEST_DATABASE_URL, e.g. a Compose Postgres). */
    databaseMode: "embedded" | "external";
  }
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });

/**
 * Starts the same embedded Postgres the desktop app uses (embedded mode), unless
 * DIWAN_TEST_DATABASE_URL points at another server, such as the Compose one.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const external = process.env["DIWAN_TEST_DATABASE_URL"];
  if (external !== undefined && external !== "") {
    project.provide("adminDatabaseUrl", external);
    project.provide("databaseMode", "external");
    return () => Promise.resolve();
  }

  const databaseDir = await mkdtemp(join(tmpdir(), "diwan-server-test-pg-"));
  const port = await freePort();
  const password = randomBytes(16).toString("hex");
  const postgres = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "postgres",
    password,
    persistent: false,
    onLog: () => undefined,
  });
  await postgres.initialise();
  await postgres.start();
  project.provide(
    "adminDatabaseUrl",
    `postgres://postgres:${password}@127.0.0.1:${String(port)}/postgres`,
  );
  project.provide("databaseMode", "embedded");

  return async () => {
    await postgres.stop();
    await rm(databaseDir, { recursive: true, force: true });
  };
}
