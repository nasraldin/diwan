import { describe, expect, it } from "vitest";

import {
  ConfigError,
  LoopbackOnlyError,
  DEFAULT_HOST,
  DEFAULT_PORT,
  REMOTE_ACCESS_NEEDS_AUTH,
  loadConfig,
} from "./config.js";

describe("loadConfig", () => {
  it("needs only DATABASE_URL and defaults to loopback", () => {
    expect(loadConfig({ DATABASE_URL: "postgres://diwan@db:5432/diwan" })).toEqual({
      databaseUrl: "postgres://diwan@db:5432/diwan",
      host: DEFAULT_HOST,
      port: DEFAULT_PORT,
      logLevel: "info",
      allowedOrigins: [],
      allowedHosts: [],
    });
    expect(DEFAULT_HOST).toBe("127.0.0.1");
  });

  it.each(["127.0.0.1", "127.0.0.2", "localhost", "::1", "[::1]"])(
    "accepts the loopback host %s",
    (host) => {
      expect(
        loadConfig({ DATABASE_URL: "postgres://localhost/diwan", DIWAN_HOST: host }).host,
      ).toBe(host);
    },
  );

  it.each(["0.0.0.0", "::", "100.64.0.7", "diwan.tail.ts.net", "192.168.1.20"])(
    "refuses the non-loopback host %s until owner auth (DIW-106)",
    (host) => {
      let caught: unknown;
      try {
        loadConfig({ DATABASE_URL: "postgres://localhost/diwan", DIWAN_HOST: host });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(LoopbackOnlyError);
      expect(caught).toBeInstanceOf(ConfigError);
      expect((caught as ConfigError).variables).toEqual(["DIWAN_HOST"]);
      expect((caught as Error).message).toBe(REMOTE_ACCESS_NEEDS_AUTH);
      expect((caught as Error).message).toMatch(/remote access needs owner auth \(DIW-106\)/);
    },
  );

  it("reads host, port and log level", () => {
    expect(
      loadConfig({
        DATABASE_URL: "postgresql://localhost/diwan",
        DIWAN_HOST: "::1",
        DIWAN_PORT: "8080",
        DIWAN_LOG_LEVEL: "debug",
      }),
    ).toMatchObject({ host: "::1", port: 8080, logLevel: "debug" });
  });

  it("names the bad variables without echoing their values", () => {
    const secret = "mysql://root:hunter2@db/diwan";
    let caught: unknown;
    try {
      loadConfig({ DATABASE_URL: secret, DIWAN_PORT: "70000" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    expect((caught as ConfigError).variables).toEqual(["DATABASE_URL", "DIWAN_PORT"]);
    expect((caught as Error).message).not.toContain("hunter2");
  });

  it("reads allowed web origins as a comma list and refuses non-URLs", () => {
    expect(
      loadConfig({
        DATABASE_URL: "postgres://localhost/diwan",
        DIWAN_ALLOWED_ORIGINS: "https://diwan.tail.ts.net, app://diwan",
      }),
    ).toMatchObject({ allowedOrigins: ["https://diwan.tail.ts.net", "app://diwan"] });
    expect(() =>
      loadConfig({ DATABASE_URL: "postgres://localhost/diwan", DIWAN_ALLOWED_ORIGINS: "*" }),
    ).toThrow(/DIWAN_ALLOWED_ORIGINS/);
  });

  it("reads allowed host names as a comma list", () => {
    expect(
      loadConfig({
        DATABASE_URL: "postgres://localhost/diwan",
        DIWAN_ALLOWED_HOSTS: "100.64.0.7, diwan.tail.ts.net",
      }),
    ).toMatchObject({ allowedHosts: ["100.64.0.7", "diwan.tail.ts.net"] });
    expect(() =>
      loadConfig({ DATABASE_URL: "postgres://localhost/diwan", DIWAN_ALLOWED_HOSTS: "a b" }),
    ).toThrow(/DIWAN_ALLOWED_HOSTS/);
  });

  it("treats empty values as unset, as in a copied .env.example", () => {
    expect(
      loadConfig({
        DATABASE_URL: "postgres://localhost/diwan",
        DIWAN_HOST: "",
        DIWAN_PORT: "",
        DIWAN_LOG_LEVEL: "",
      }),
    ).toMatchObject({ host: DEFAULT_HOST, port: DEFAULT_PORT, logLevel: "info" });
    expect(() => loadConfig({ DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
  });

  it("refuses a missing DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });
});
