import { Writable } from "node:stream";

import Fastify from "fastify";
import { describe, expect, it } from "vitest";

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
});
