import { readFileSync } from "node:fs";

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
  DIWAN_HOST: z.string().trim().min(1).default(DEFAULT_HOST),
  DIWAN_PORT: z.coerce.number().int().min(0).max(65_535).default(DEFAULT_PORT),
  DIWAN_LOG_LEVEL: LogLevel.default("info"),
  DIWAN_ALLOWED_ORIGINS: commaList.pipe(z.array(z.url({ protocol: /^(https?|app)$/ }))),
  DIWAN_ALLOWED_HOSTS: commaList.pipe(z.array(z.string().regex(/^[A-Za-z0-9.:[\]-]+$/))),
  DIWAN_SECRET_KEY_FILE: z.string().trim().min(1),
  DIWAN_RP_ID: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/)
    .default(DEFAULT_RP_ID),
  DIWAN_RP_ORIGINS: z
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
  /** File holding the base64 of the 32-byte server secret key; read it with {@link loadSecretKey}. */
  secretKeyFile: string;
  /** WebAuthn relying party ID: the host name passkeys are bound to. */
  rpId: string;
  /** Web origins WebAuthn ceremonies may come from; each host is the rpID or under it. */
  rpOrigins: string[];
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
      ["DIWAN_SECRET_KEY_FILE"],
      "DIWAN_SECRET_KEY_FILE cannot be read (see .env.example)",
    );
  }
  const key = Buffer.from(text, "base64");
  // Buffer.from skips characters that are not base64; re-encoding catches them.
  if (key.length !== SECRET_KEY_BYTES || key.toString("base64") !== text) {
    throw new ConfigError(
      ["DIWAN_SECRET_KEY_FILE"],
      `DIWAN_SECRET_KEY_FILE must hold base64 of exactly ${String(SECRET_KEY_BYTES)} bytes (openssl rand -base64 32)`,
    );
  }
  return key;
}

/** Reads the server configuration from environment variables (`.env.example` lists them). */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): ServerConfig {
  // An empty value (`DIWAN_PORT=` copied from .env.example) means "not set": use the default.
  const set = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const parsed = Environment.safeParse(set);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new ConfigError(names.sort());
  }
  const {
    DATABASE_URL,
    DIWAN_HOST,
    DIWAN_PORT,
    DIWAN_LOG_LEVEL,
    DIWAN_ALLOWED_ORIGINS,
    DIWAN_ALLOWED_HOSTS,
    DIWAN_SECRET_KEY_FILE,
    DIWAN_RP_ID,
    DIWAN_RP_ORIGINS,
  } = parsed.data;
  // An explicit list must fit the rpID; the default keeps the allowed origins that do.
  if (DIWAN_RP_ORIGINS?.some((origin) => !originFitsRpId(origin, DIWAN_RP_ID)) === true) {
    throw new ConfigError(
      ["DIWAN_RP_ORIGINS"],
      "DIWAN_RP_ORIGINS: each origin's host must be DIWAN_RP_ID or a name under it (see .env.example)",
    );
  }
  const rpOrigins =
    DIWAN_RP_ORIGINS ??
    DIWAN_ALLOWED_ORIGINS.filter(
      (origin) => /^https?:/.test(origin) && originFitsRpId(origin, DIWAN_RP_ID),
    );
  return {
    databaseUrl: DATABASE_URL,
    host: DIWAN_HOST,
    port: DIWAN_PORT,
    logLevel: DIWAN_LOG_LEVEL,
    allowedOrigins: DIWAN_ALLOWED_ORIGINS,
    allowedHosts: DIWAN_ALLOWED_HOSTS,
    secretKeyFile: DIWAN_SECRET_KEY_FILE,
    rpId: DIWAN_RP_ID,
    rpOrigins,
  };
}
