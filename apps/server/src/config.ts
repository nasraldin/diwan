import { readFileSync } from "node:fs";
import { isIP, isIPv4 } from "node:net";

import { z } from "zod";

export const LogLevel = z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]);
export type LogLevel = z.infer<typeof LogLevel>;

/** Default API port. */
export const DEFAULT_PORT = 4310;
export const DEFAULT_HOST = "127.0.0.1";
/** Default WebAuthn relying party ID. */
export const DEFAULT_RP_ID = "localhost";
/** Length of the server secret key (AES-256). */
export const SECRET_KEY_BYTES = 32;

/** A comma-separated list; blanks dropped. */
const commaList = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item !== ""),
  );

const Environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  APP_HOST: z.string().trim().min(1).default(DEFAULT_HOST),
  APP_PORT: z.coerce.number().int().min(0).max(65_535).default(DEFAULT_PORT),
  APP_LOG_LEVEL: LogLevel.default("info"),
  APP_ALLOWED_ORIGINS: commaList.pipe(z.array(z.url({ protocol: /^(https?|app)$/ }))),
  APP_ALLOWED_HOSTS: commaList.pipe(z.array(z.string().regex(/^[A-Za-z0-9.:[\]-]+$/))),
  APP_TRUSTED_PROXY_ADDRESSES: commaList.pipe(z.array(z.string().refine((ip) => isIP(ip) !== 0))),
  // Only `serve` needs it (main checks); `migrate` runs without.
  APP_SECRET_KEY_FILE: z.string().trim().min(1).optional(),
  APP_RP_ID: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/)
    // WebAuthn needs a domain: an IP address cannot be an rpID.
    .refine((value) => !isIPv4(value))
    .default(DEFAULT_RP_ID),
  APP_RP_ORIGINS: z
    .string()
    .optional()
    .transform((value) => (value === undefined ? undefined : commaList.parse(value)))
    .pipe(z.array(z.url({ protocol: /^https?$/ })).optional()),
});

export interface ServerConfig {
  databaseUrl: string;
  host: string;
  port: number;
  logLevel: LogLevel;
  allowedOrigins: string[];
  allowedHosts: string[];
  trustedProxyAddresses: string[];
  /**
   * File holding the base64 of the 32-byte server secret key; read it with {@link loadSecretKey}.
   * Null when unset: `migrate` does not need it, `serve` refuses to start without it.
   */
  secretKeyFile: string | null;
  /** WebAuthn relying party ID: the host name passkeys are bound to. */
  rpId: string;
  /** Web origins WebAuthn ceremonies may come from; each host is the rpID or under it. */
  rpOrigins: string[];
  /**
   * Allowed http(s) origins left out of the default `rpOrigins`: their host is not the rpID or
   * under it, or they are plain http away from localhost. Empty when APP_RP_ORIGINS is set.
   */
  droppedRpOrigins: string[];
}

/** Something in the configuration that works but is probably not what the operator meant. */
export interface ConfigWarning {
  message: string;
  /** The origins concerned; origins are not secret. */
  origins?: string[];
}

/** A required environment variable is missing or invalid. Names only: values may hold passwords. */
export class ConfigError extends Error {
  readonly variables: readonly string[];

  constructor(variables: readonly string[], message?: string) {
    super(
      message ??
        `Invalid or missing environment variables: ${variables.join(", ")} (see .env.example)`,
    );
    this.name = "ConfigError";
    this.variables = variables;
  }
}

/** An origin's host is the rpID or a name under it (WebAuthn's registrable-suffix rule). */
export function originFitsRpId(origin: string, rpId: string): boolean {
  const host = new URL(origin).hostname.toLowerCase();
  return host === rpId || host.endsWith(`.${rpId}`);
}

const isLocalhost = (host: string): boolean => host === "localhost" || host.endsWith(".localhost");

/** WebAuthn runs only in a secure context: https, or http on localhost. */
function isSecureOrigin(url: URL): boolean {
  return url.protocol === "https:" || isLocalhost(url.hostname.toLowerCase());
}

/**
 * An RP origin as WebAuthn compares it (`URL.origin`), or null when the entry is more than an
 * origin (a path, query, hash or credentials) or is plain http away from localhost.
 */
function rpOrigin(entry: string): string | null {
  const url = new URL(entry);
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "" || /[?#]/.test(entry)) {
    return null;
  }
  if (url.username !== "" || url.password !== "") return null;
  return isSecureOrigin(url) ? url.origin : null;
}

/** Warnings to log at start (names and origins only, never values that could be secret). */
export function configWarnings(config: ServerConfig): ConfigWarning[] {
  const warnings: ConfigWarning[] = [];
  if (config.droppedRpOrigins.length > 0) {
    warnings.push({
      message:
        "Allowed origins left out of the WebAuthn origins: their host is not APP_RP_ID or under it, or they are plain http away from localhost. Set APP_RP_ORIGINS to choose them yourself",
      origins: config.droppedRpOrigins,
    });
  }
  if (config.rpOrigins.length === 0) {
    warnings.push({
      message:
        "No WebAuthn origins: passkeys will not work from a web client. Set APP_RP_ORIGINS (see .env.example)",
    });
  }
  return warnings;
}

/**
 * Reads the server secret key: a file holding base64 of exactly 32 bytes
 * (`openssl rand -base64 32`). Errors name the variable only, never the path's content.
 */
export function loadSecretKey(path: string): Buffer {
  let text: string;
  try {
    text = readFileSync(path, "utf8").trim();
  } catch {
    throw new ConfigError(
      ["APP_SECRET_KEY_FILE"],
      "APP_SECRET_KEY_FILE cannot be read (see .env.example)",
    );
  }
  const key = Buffer.from(text, "base64");
  // Buffer.from skips characters that are not base64; re-encoding catches them.
  if (key.length !== SECRET_KEY_BYTES || key.toString("base64") !== text) {
    throw new ConfigError(
      ["APP_SECRET_KEY_FILE"],
      `APP_SECRET_KEY_FILE must hold base64 of exactly ${String(SECRET_KEY_BYTES)} bytes (openssl rand -base64 32)`,
    );
  }
  return key;
}

/** Code-unit order: the same on every machine, whatever its locale. */
const byCodeUnit = (left: string, right: string): number => {
  if (left < right) return -1;
  return left > right ? 1 : 0;
};

/** Reads the server configuration from environment variables (`.env.example` lists them). */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): ServerConfig {
  const legacy = Object.keys(env)
    .filter((name) => name.startsWith("DIWAN_") && env[name] !== undefined)
    .toSorted(byCodeUnit);
  if (legacy.length > 0) {
    throw new ConfigError(
      legacy,
      "Rename the old DIWAN_ environment variables to APP_ (see .env.example)",
    );
  }
  // An empty value (`APP_PORT=` copied from .env.example) means "not set": use the default.
  const set = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const parsed = Environment.safeParse(set);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new ConfigError(names.toSorted(byCodeUnit));
  }
  const {
    DATABASE_URL,
    APP_HOST,
    APP_PORT,
    APP_LOG_LEVEL,
    APP_ALLOWED_ORIGINS,
    APP_ALLOWED_HOSTS,
    APP_TRUSTED_PROXY_ADDRESSES,
    APP_SECRET_KEY_FILE,
    APP_RP_ID,
    APP_RP_ORIGINS,
  } = parsed.data;
  // An explicit list must be bare origins that fit the rpID; the default keeps the allowed
  // origins that qualify and reports the rest.
  let rpOrigins: string[];
  let droppedRpOrigins: string[] = [];
  if (APP_RP_ORIGINS !== undefined) {
    rpOrigins = APP_RP_ORIGINS.map((entry) => {
      const origin = rpOrigin(entry);
      if (origin === null) {
        throw new ConfigError(
          ["APP_RP_ORIGINS"],
          "APP_RP_ORIGINS: each entry must be a bare origin (no path, query or hash), https unless the host is localhost (see .env.example)",
        );
      }
      if (!originFitsRpId(origin, APP_RP_ID)) {
        throw new ConfigError(
          ["APP_RP_ORIGINS"],
          "APP_RP_ORIGINS: each origin's host must be APP_RP_ID or a name under it (see .env.example)",
        );
      }
      return origin;
    });
  } else {
    const web = APP_ALLOWED_ORIGINS.filter((origin) => /^https?:/i.test(origin));
    const kept = web.flatMap((entry) => {
      const origin = rpOrigin(entry);
      return origin !== null && originFitsRpId(origin, APP_RP_ID) ? [entry] : [];
    });
    rpOrigins = kept.map((entry) => new URL(entry).origin);
    // Reported as bare origins: an entry's userinfo could hold a password.
    droppedRpOrigins = web
      .filter((entry) => !kept.includes(entry))
      .map((entry) => new URL(entry).origin);
  }
  return {
    databaseUrl: DATABASE_URL,
    host: APP_HOST,
    port: APP_PORT,
    logLevel: APP_LOG_LEVEL,
    allowedOrigins: APP_ALLOWED_ORIGINS,
    allowedHosts: APP_ALLOWED_HOSTS,
    trustedProxyAddresses: APP_TRUSTED_PROXY_ADDRESSES,
    secretKeyFile: APP_SECRET_KEY_FILE ?? null,
    rpId: APP_RP_ID,
    rpOrigins,
    droppedRpOrigins,
  };
}
