import { Writable } from "node:stream";

import { sql } from "drizzle-orm";
import Fastify, { type FastifyBaseLogger } from "fastify";
import pg from "pg";
import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../test/database.js";
import { createDatabase } from "./db/client.js";
import { registerErrorHandling } from "./http/errors.js";
import { createLogger, withoutQuery } from "./logger.js";

function capture() {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString("utf8"));
      done();
    },
  });
  return { lines, logger: createLogger("info", sink) };
}

describe("logger", () => {
  it("cuts the query string off logged URLs", () => {
    expect(withoutQuery("/v1/events/stream?cursor=12&token=abc")).toBe("/v1/events/stream");
    expect(withoutQuery("/v1/health#x")).toBe("/v1/health");
    expect(withoutQuery("/v1/health")).toBe("/v1/health");
  });

  it("logs requests through Fastify with method and path but no query string", async () => {
    const { lines, logger } = capture();
    const app = Fastify({ loggerInstance: logger });
    app.get("/v1/ping", () => ({ ok: true }));
    await app.inject({ method: "GET", url: "/v1/ping?refreshToken=secret-value" });
    await app.close();

    const incoming = lines
      .map((line) => JSON.parse(line) as { msg: string; req?: Record<string, unknown> })
      .find((entry) => entry.msg === "incoming request");
    expect(incoming?.req).toMatchObject({ method: "GET", url: "/v1/ping" });
    expect(lines.join("")).not.toContain("secret-value");
  });

  it.each(["accessToken", "refreshToken", "deviceKey", "recoveryCode", "twoStepCode", "setupCode"])(
    "redacts %s fields",
    (field) => {
      const { lines, logger } = capture();
      logger.info({ body: { [field]: "credential-value" } }, "request body");
      expect(lines.join("")).not.toContain("credential-value");
      expect(lines.join("")).toContain("[redacted]");
    },
  );

  it("redacts a top-level secretKey", () => {
    const { lines, logger } = capture();
    logger.info({ secretKey: "key-value" }, "options");
    expect(lines.join("")).not.toContain("key-value");
  });

  it("logs a failed query's SQL and cause code, never its parameters", async () => {
    const database = await createTestDatabase();
    const pool = new pg.Pool({ connectionString: database.url });
    const secret = "argon2id-secret-looking-param";
    let failure: unknown;
    try {
      const db = createDatabase(pool);
      await db.execute(sql`CREATE TABLE t (v text UNIQUE)`);
      await db.execute(sql`INSERT INTO t (v) VALUES (${secret})`);
      // A unique violation: Postgres puts the value in its detail, drizzle in message and params.
      await db.execute(sql`INSERT INTO t (v) VALUES (${secret})`).catch((error: unknown) => {
        failure = error;
      });
    } finally {
      await pool.end();
      await database.drop();
    }
    expect((failure as Error).constructor.name).toBe("DrizzleQueryError");

    const { lines, logger } = capture();
    logger.error({ err: failure }, "request failed");
    logger.warn({ err: new Error("wrapped", { cause: failure }) }, "wrapped");
    logger.error(failure as Error);
    const log = lines.join("");
    expect(log).not.toContain(secret);
    const [entry] = lines.map(
      (line) =>
        JSON.parse(line) as { err: { type: string; query: string; cause: { code: string } } },
    );
    expect(entry?.err.type).toBe("DrizzleQueryError");
    expect(entry?.err.query).toBe("INSERT INTO t (v) VALUES ($1)");
    expect(entry?.err.cause.code).toBe("23505");
    expect(entry?.err.cause).toMatchObject({ constraint: "t_v_key", table: "t" });

    // Through Fastify's request logger and the server's error handler ("request failed").
    const served = capture();
    const loggerInstance: FastifyBaseLogger = served.logger;
    const app = Fastify({ loggerInstance });
    registerErrorHandling(app);
    app.get("/v1/fail", () => Promise.reject(failure as Error));
    expect((await app.inject({ url: "/v1/fail" })).statusCode).toBe(500);
    await app.close();
    const failed = served.lines.find((line) => line.includes("request failed"));
    expect(failed).toContain("INSERT INTO t (v) VALUES ($1)");
    expect(served.lines.join("")).not.toContain(secret);
  });

  it("serialises other errors as before, causes included", () => {
    const { lines, logger } = capture();
    const cause = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    logger.warn({ err: new Error("database unavailable", { cause }) }, "x");
    const [entry] = lines.map(
      (line) => JSON.parse(line) as { err: { type: string; message: string; stack: string } },
    );
    expect(entry?.err.type).toBe("Error");
    expect(entry?.err.message).toContain("database unavailable");
    expect(JSON.stringify(entry?.err)).toContain("ECONNREFUSED");
    expect(entry?.err.stack).toContain("logger.test");
  });
});
