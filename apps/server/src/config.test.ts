import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { ConfigError, DEFAULT_HOST, DEFAULT_PORT, loadConfig, loadSecretKey } from "./config.js";

const KEY_FILE = "/run/secrets/diwan-secret-key";
/** The variables every configuration needs. */
const base = { DATABASE_URL: "postgres://localhost/diwan", DIWAN_SECRET_KEY_FILE: KEY_FILE };

function thrown(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("loadConfig", () => {
  it("needs only DATABASE_URL and DIWAN_SECRET_KEY_FILE and defaults to loopback", () => {
    expect(
      loadConfig({
        DATABASE_URL: "postgres://diwan@db:5432/diwan",
        DIWAN_SECRET_KEY_FILE: KEY_FILE,
      }),
    ).toEqual({
      databaseUrl: "postgres://diwan@db:5432/diwan",
      host: DEFAULT_HOST,
      port: DEFAULT_PORT,
      logLevel: "info",
      allowedOrigins: [],
      allowedHosts: [],
      secretKeyFile: KEY_FILE,
      rpId: "localhost",
      rpOrigins: [],
    });
    expect(DEFAULT_HOST).toBe("127.0.0.1");
  });

  it.each(["127.0.0.1", "localhost", "::1", "[::1]"])("accepts the loopback host %s", (host) => {
    expect(loadConfig({ ...base, DIWAN_HOST: host }).host).toBe(host);
  });

  it.each(["0.0.0.0", "::", "diwan.tail.ts.net", "100.64.0.7"])(
    "accepts 0.0.0.0, :: and a tailnet name as DIWAN_HOST (%s)",
    (host) => {
      expect(loadConfig({ ...base, DIWAN_HOST: host }).host).toBe(host);
    },
  );

  it("requires DIWAN_SECRET_KEY_FILE", () => {
    const error = thrown(() => loadConfig({ DATABASE_URL: "postgres://localhost/diwan" }));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["DIWAN_SECRET_KEY_FILE"]);
  });

  it("reads the WebAuthn rpID and origins", () => {
    expect(
      loadConfig({
        ...base,
        DIWAN_RP_ID: "diwan.tail.ts.net",
        DIWAN_RP_ORIGINS: "https://diwan.tail.ts.net, https://web.diwan.tail.ts.net:8443",
      }),
    ).toMatchObject({
      rpId: "diwan.tail.ts.net",
      rpOrigins: ["https://diwan.tail.ts.net", "https://web.diwan.tail.ts.net:8443"],
    });
  });

  it("defaults the RP origins to the allowed origins that fit the rpID", () => {
    expect(
      loadConfig({
        ...base,
        DIWAN_RP_ID: "diwan.tail.ts.net",
        DIWAN_ALLOWED_ORIGINS: "https://diwan.tail.ts.net, app://diwan",
      }).rpOrigins,
    ).toEqual(["https://diwan.tail.ts.net"]);
  });

  it.each([
    "https://evil.example",
    "https://diwan.tail.ts.net.evil.example",
    "https://xdiwan.tail.ts.net",
  ])("refuses an RP origin outside the rpID (%s)", (origin) => {
    const error = thrown(() =>
      loadConfig({ ...base, DIWAN_RP_ID: "diwan.tail.ts.net", DIWAN_RP_ORIGINS: origin }),
    );
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["DIWAN_RP_ORIGINS"]);
  });

  it("reads host, port and log level", () => {
    expect(
      loadConfig({
        ...base,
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
      loadConfig({ ...base, DATABASE_URL: secret, DIWAN_PORT: "70000" });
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
        ...base,
        DIWAN_ALLOWED_ORIGINS: "https://diwan.tail.ts.net, app://diwan",
      }),
    ).toMatchObject({ allowedOrigins: ["https://diwan.tail.ts.net", "app://diwan"] });
    expect(() => loadConfig({ ...base, DIWAN_ALLOWED_ORIGINS: "*" })).toThrow(
      /DIWAN_ALLOWED_ORIGINS/,
    );
  });

  it("reads allowed host names as a comma list", () => {
    expect(
      loadConfig({
        ...base,
        DIWAN_ALLOWED_HOSTS: "100.64.0.7, diwan.tail.ts.net",
      }),
    ).toMatchObject({ allowedHosts: ["100.64.0.7", "diwan.tail.ts.net"] });
    expect(() => loadConfig({ ...base, DIWAN_ALLOWED_HOSTS: "a b" })).toThrow(
      /DIWAN_ALLOWED_HOSTS/,
    );
  });

  it("treats empty values as unset, as in a copied .env.example", () => {
    expect(
      loadConfig({
        ...base,
        DIWAN_HOST: "",
        DIWAN_PORT: "",
        DIWAN_LOG_LEVEL: "",
      }),
    ).toMatchObject({ host: DEFAULT_HOST, port: DEFAULT_PORT, logLevel: "info" });
    expect(() => loadConfig({ ...base, DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
  });

  it("refuses a missing DATABASE_URL", () => {
    expect(() => loadConfig({ DIWAN_SECRET_KEY_FILE: KEY_FILE })).toThrow(/DATABASE_URL/);
  });
});

describe("loadSecretKey", () => {
  const dir = mkdtempSync(join(tmpdir(), "diwan-key-"));
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const write = (name: string, content: string) => {
    const path = join(dir, name);
    writeFileSync(path, content);
    return path;
  };

  it("reads base64 of 32 bytes, with or without a trailing newline", () => {
    const key = randomBytes(32);
    expect(loadSecretKey(write("ok", `${key.toString("base64")}\n`))).toEqual(key);
  });

  it.each([
    ["16 bytes", randomBytes(16).toString("base64")],
    ["33 bytes", randomBytes(33).toString("base64")],
    ["not base64", "this is not a base64 key at all, it is a sentence!!"],
    ["empty", ""],
  ])("refuses a key file that is not 32 bytes, naming the variable only (%s)", (name, content) => {
    const error = thrown(() => loadSecretKey(write(name.replace(/ /g, "-"), content)));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["DIWAN_SECRET_KEY_FILE"]);
    if (content !== "") expect((error as Error).message).not.toContain(content);
    expect((error as Error).message).not.toContain(dir);
  });

  it("refuses a missing key file", () => {
    const error = thrown(() => loadSecretKey(join(dir, "missing")));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["DIWAN_SECRET_KEY_FILE"]);
  });
});
