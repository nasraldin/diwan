import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import {
  ConfigError,
  DEFAULT_HOST,
  DEFAULT_PORT,
  configWarnings,
  loadConfig,
  loadSecretKey,
} from "./config.js";

const KEY_FILE = "/run/secrets/moca-secret-key";
/** The variables every configuration needs. */
const base = { DATABASE_URL: "postgres://localhost/moca", APP_SECRET_KEY_FILE: KEY_FILE };

function thrown(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("loadConfig", () => {
  it("reports legacy environment variable names without including their values", () => {
    const error = thrown(() => loadConfig({ ...base, DIWAN_PORT: "4321" }));
    expect(error).toBeInstanceOf(ConfigError);
    expect(error).toMatchObject({ variables: ["DIWAN_PORT"] });
    expect(String(error)).not.toContain("4321");
  });

  it("needs only DATABASE_URL and APP_SECRET_KEY_FILE and defaults to loopback", () => {
    expect(
      loadConfig({
        DATABASE_URL: "postgres://moca@db:5432/moca",
        APP_SECRET_KEY_FILE: KEY_FILE,
      }),
    ).toEqual({
      databaseUrl: "postgres://moca@db:5432/moca",
      host: DEFAULT_HOST,
      port: DEFAULT_PORT,
      logLevel: "info",
      allowedOrigins: [],
      allowedHosts: [],
      secretKeyFile: KEY_FILE,
      rpId: "localhost",
      rpOrigins: [],
      droppedRpOrigins: [],
    });
    expect(DEFAULT_HOST).toBe("127.0.0.1");
  });

  it.each(["127.0.0.1", "localhost", "::1", "[::1]"])("accepts the loopback host %s", (host) => {
    expect(loadConfig({ ...base, APP_HOST: host }).host).toBe(host);
  });

  it.each(["0.0.0.0", "::", "moca.tail.ts.net", "100.64.0.7"])(
    "accepts 0.0.0.0, :: and a tailnet name as APP_HOST (%s)",
    (host) => {
      expect(loadConfig({ ...base, APP_HOST: host }).host).toBe(host);
    },
  );

  it("leaves APP_SECRET_KEY_FILE optional here: only serve needs it (main checks)", () => {
    expect(loadConfig({ DATABASE_URL: "postgres://localhost/moca" }).secretKeyFile).toBeNull();
    expect(loadConfig({ ...base, APP_SECRET_KEY_FILE: "" }).secretKeyFile).toBeNull();
  });

  it("reads the WebAuthn rpID and origins", () => {
    expect(
      loadConfig({
        ...base,
        APP_RP_ID: "moca.tail.ts.net",
        APP_RP_ORIGINS: "https://moca.tail.ts.net, https://web.moca.tail.ts.net:8443",
      }),
    ).toMatchObject({
      rpId: "moca.tail.ts.net",
      rpOrigins: ["https://moca.tail.ts.net", "https://web.moca.tail.ts.net:8443"],
    });
  });

  it("defaults the RP origins to the allowed origins that fit the rpID", () => {
    expect(
      loadConfig({
        ...base,
        APP_RP_ID: "moca.tail.ts.net",
        APP_ALLOWED_ORIGINS: "https://moca.tail.ts.net, app://moca",
      }).rpOrigins,
    ).toEqual(["https://moca.tail.ts.net"]);
  });

  it.each([
    "https://evil.example",
    "https://moca.tail.ts.net.evil.example",
    "https://xmoca.tail.ts.net",
  ])("refuses an RP origin outside the rpID (%s)", (origin) => {
    const error = thrown(() =>
      loadConfig({ ...base, APP_RP_ID: "moca.tail.ts.net", APP_RP_ORIGINS: origin }),
    );
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["APP_RP_ORIGINS"]);
  });

  it("normalises each RP origin to its origin", () => {
    expect(
      loadConfig({
        ...base,
        APP_RP_ID: "moca.tail.ts.net",
        APP_RP_ORIGINS: "HTTPS://Moca.Tail.ts.net/, https://moca.tail.ts.net:443",
      }).rpOrigins,
    ).toEqual(["https://moca.tail.ts.net", "https://moca.tail.ts.net"]);
  });

  it.each([
    "https://moca.tail.ts.net/app",
    "https://moca.tail.ts.net/?x=1",
    "https://moca.tail.ts.net?",
    "https://moca.tail.ts.net/#top",
    "https://user:pass@moca.tail.ts.net",
    "http://moca.tail.ts.net",
  ])("refuses an RP origin with a path, query, hash, credentials or plain http (%s)", (origin) => {
    const error = thrown(() =>
      loadConfig({ ...base, APP_RP_ID: "moca.tail.ts.net", APP_RP_ORIGINS: origin }),
    );
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["APP_RP_ORIGINS"]);
  });

  it("allows plain http only for localhost and names under it", () => {
    expect(
      loadConfig({ ...base, APP_RP_ORIGINS: "http://localhost:5173, http://app.localhost" })
        .rpOrigins,
    ).toEqual(["http://localhost:5173", "http://app.localhost"]);
  });

  it.each(["100.64.0.7", "127.0.0.1"])("refuses an IPv4 address as APP_RP_ID (%s)", (rpId) => {
    const error = thrown(() => loadConfig({ ...base, APP_RP_ID: rpId }));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["APP_RP_ID"]);
  });

  it("reports allowed origins left out of the default RP origins", () => {
    const config = loadConfig({
      ...base,
      APP_RP_ID: "moca.tail.ts.net",
      APP_ALLOWED_ORIGINS:
        "https://moca.tail.ts.net, https://other.example, http://web.moca.tail.ts.net, app://moca",
    });
    expect(config.rpOrigins).toEqual(["https://moca.tail.ts.net"]);
    expect(config.droppedRpOrigins).toEqual([
      "https://other.example",
      "http://web.moca.tail.ts.net",
    ]);
    expect(configWarnings(config)).toEqual([
      {
        origins: ["https://other.example", "http://web.moca.tail.ts.net"],
        message: expect.stringContaining("APP_RP_ID") as unknown,
      },
    ]);
  });

  it("never reports the credentials of a dropped origin", () => {
    const config = loadConfig({
      ...base,
      APP_RP_ID: "moca.tail.ts.net",
      APP_ALLOWED_ORIGINS: "https://layla:hunter2@other.example, https://moca.tail.ts.net",
    });
    expect(config.droppedRpOrigins).toEqual(["https://other.example"]);
    const logged = JSON.stringify(configWarnings(config));
    expect(logged).toContain("https://other.example");
    expect(logged).not.toContain("hunter2");
    expect(logged).not.toContain("layla");
  });

  it("warns when there are no RP origins at all", () => {
    const config = loadConfig(base);
    expect(configWarnings(config)).toEqual([
      { message: expect.stringContaining("APP_RP_ORIGINS") as unknown },
    ]);
    expect(configWarnings(loadConfig({ ...base, APP_RP_ORIGINS: "https://localhost" }))).toEqual(
      [],
    );
  });

  it("reads host, port and log level", () => {
    expect(
      loadConfig({
        ...base,
        DATABASE_URL: "postgresql://localhost/moca",
        APP_HOST: "::1",
        APP_PORT: "8080",
        APP_LOG_LEVEL: "debug",
      }),
    ).toMatchObject({ host: "::1", port: 8080, logLevel: "debug" });
  });

  it("names the bad variables without echoing their values", () => {
    const secret = "mysql://root:hunter2@db/moca";
    let caught: unknown;
    try {
      loadConfig({ ...base, DATABASE_URL: secret, APP_PORT: "70000" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    expect((caught as ConfigError).variables).toEqual(["APP_PORT", "DATABASE_URL"]);
    expect((caught as Error).message).not.toContain("hunter2");
  });

  it("reads allowed web origins as a comma list and refuses non-URLs", () => {
    expect(
      loadConfig({
        ...base,
        APP_ALLOWED_ORIGINS: "https://moca.tail.ts.net, app://moca",
      }),
    ).toMatchObject({ allowedOrigins: ["https://moca.tail.ts.net", "app://moca"] });
    expect(() => loadConfig({ ...base, APP_ALLOWED_ORIGINS: "*" })).toThrow(/APP_ALLOWED_ORIGINS/);
  });

  it("reads allowed host names as a comma list", () => {
    expect(
      loadConfig({
        ...base,
        APP_ALLOWED_HOSTS: "100.64.0.7, moca.tail.ts.net",
      }),
    ).toMatchObject({ allowedHosts: ["100.64.0.7", "moca.tail.ts.net"] });
    expect(() => loadConfig({ ...base, APP_ALLOWED_HOSTS: "a b" })).toThrow(/APP_ALLOWED_HOSTS/);
  });

  it("treats empty values as unset, as in a copied .env.example", () => {
    expect(
      loadConfig({
        ...base,
        APP_HOST: "",
        APP_PORT: "",
        APP_LOG_LEVEL: "",
      }),
    ).toMatchObject({ host: DEFAULT_HOST, port: DEFAULT_PORT, logLevel: "info" });
    expect(() => loadConfig({ ...base, DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
  });

  it("refuses a missing DATABASE_URL", () => {
    expect(() => loadConfig({ APP_SECRET_KEY_FILE: KEY_FILE })).toThrow(/DATABASE_URL/);
  });
});

describe("loadSecretKey", () => {
  const dir = mkdtempSync(join(tmpdir(), "moca-key-"));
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
    expect((error as ConfigError).variables).toEqual(["APP_SECRET_KEY_FILE"]);
    if (content !== "") expect((error as Error).message).not.toContain(content);
    expect((error as Error).message).not.toContain(dir);
  });

  it("refuses a missing key file", () => {
    const error = thrown(() => loadSecretKey(join(dir, "missing")));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variables).toEqual(["APP_SECRET_KEY_FILE"]);
  });
});
